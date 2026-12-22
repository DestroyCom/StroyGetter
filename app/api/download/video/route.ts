import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { respondWithFile } from "@/lib/file-response";
import { extractVideoId } from "@/lib/innertube";
import { prisma } from "@/lib/prisma";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import { sanitizeFilename } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import type { FormatData } from "@/lib/types";
import { downloadAndMergeToFile } from "@/lib/video-download";
import {
  isYoutubeBlockedError,
  YoutubeBlockedError,
  youtubeBlockedResponse,
} from "@/lib/youtube-blocked";
import { canonicalYoutubeUrl } from "@/lib/youtube-info-cache";
import {
  consumeYoutubeQuota,
  quotaDeniedResponse,
  withYoutubeSlot,
  YoutubeBusyError,
} from "@/lib/youtube-quota";
import { getVideoSummary, type YoutubeVideoSummary } from "@/lib/youtube-video-info";

const _inFlight = new Map<string, Promise<ResolveResult>>();

async function saveFileRecord(
  filePath: string,
  data: { title: string; url: string; quality: string }
): Promise<void> {
  const log = getLog("video");
  try {
    // A legacy record (keyed by a raw URL) may already own this path
    await prisma.file.deleteMany({ where: { path: filePath } });
    await prisma.file.create({
      data: {
        path: filePath,
        quality: data.quality,
        video: {
          connectOrCreate: {
            where: { url: data.url },
            create: { title: data.title, url: data.url },
          },
        },
      },
    });
    log.debug({ filePath, quality: data.quality }, "File record saved to DB");
  } catch (dbErr) {
    // Non-fatal — file still exists, just not cached in DB
    log.warn({ err: dbErr, filePath }, "Failed to save file record to DB");
  }
}

export async function GET(request: Request) {
  const reqId = generateReqId();
  const ip = getClientIp(request);
  const ipHash = hashIp(ip);

  return runWithRequestContext(reqId, ipHash, async () => {
    const log = getLog("video");
    const requestStart = Date.now();

    const params = new URL(request.url).searchParams;
    const url = params.get("url");
    const quality = params.get("quality");

    log.info({ url, quality }, "Video download request received");

    const guard = guardApiRequest(request);
    if (guard) return guard;

    if (!siteConfig.enableYoutube) return new Response("Gone", { status: 410 });

    if (!url) {
      log.warn("Missing url parameter");
      return new Response("Missing url parameter", { status: 400 });
    }
    if (!quality) {
      log.warn({ url }, "Missing quality parameter");
      return new Response("Missing quality parameter", { status: 400 });
    }

    let ffmpegPath: string;
    try {
      ({ ffmpegPath } = await getServerConf());
    } catch (err) {
      log.error({ err }, "Server configuration unavailable");
      return new Response("Server configuration error", { status: 500 });
    }
    if (!ffmpegPath) return new Response("Server configuration error", { status: 500 });

    const videoId = extractVideoId(url);
    if (!videoId) {
      log.warn({ url }, "Invalid YouTube URL — could not extract video ID");
      return new Response("Invalid YouTube URL", { status: 400 });
    }

    const canonicalUrl = canonicalYoutubeUrl(videoId);
    const cacheKey = `${videoId}:${quality}`;

    // One shared resolver per video+quality, registered *before* any await, so a request
    // can never miss the cache while another one is finishing the same download.
    const joinOrStart = (): { pending: Promise<ResolveResult>; joined: boolean } => {
      const existing = _inFlight.get(cacheKey);
      if (existing) {
        log.info({ cacheKey }, "Joining existing in-flight request");
        return { pending: existing, joined: true };
      }
      const started = resolveVideoFile({
        videoId,
        quality,
        canonicalUrl,
        cacheKey,
        ffmpegPath,
        ipHash,
      }).finally(() => _inFlight.delete(cacheKey));
      _inFlight.set(cacheKey, started);
      return { pending: started, joined: false };
    };

    try {
      let { pending, joined } = joinOrStart();
      let result = await pending;
      // A quota refusal belongs to the request that started the resolver: a joiner
      // gets its own decision instead of inheriting someone else's 429.
      if (joined && result.kind === "quota" && result.reason !== "busy") {
        ({ pending, joined } = joinOrStart());
        result = await pending;
      }
      if (result.kind === "error") {
        return new Response(result.body, { status: result.status });
      }
      if (result.kind === "quota") return quotaDeniedResponse(result);
      return sendVideoFile(request, result.path, result.title, {
        videoId,
        quality,
        cacheHit: result.cacheHit,
        requestStart,
      });
    } catch (err) {
      const totalMs = Date.now() - requestStart;
      if (isYoutubeBlockedError(err)) {
        log.warn({ url, quality, videoId, totalMs }, "YouTube is blocking the server (bot check)");
        return youtubeBlockedResponse();
      }
      log.error({ err, url, quality, videoId, totalMs }, "Video download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}

type ResolveResult =
  | { kind: "file"; path: string; title: string; cacheHit: boolean }
  | { kind: "error"; status: number; body: string }
  | { kind: "quota"; reason: "global" | "personal" | "busy"; retryAfterSec: number };

/** File cache first (no YouTube call), then video info (memory/DB/YouTube), then download. */
async function resolveVideoFile(opts: {
  videoId: string;
  quality: string;
  canonicalUrl: string;
  cacheKey: string;
  ffmpegPath: string;
  /** Hashed IP of the request that started the resolver: the one charged for the quota. */
  ipHash: string;
}): Promise<ResolveResult> {
  const { videoId, quality, canonicalUrl, cacheKey, ffmpegPath, ipHash } = opts;
  const log = getLog("video");

  // ── Fast path: file already merged — serve it without calling YouTube ──
  const cached = await prisma.file.findFirst({
    where: { quality, video: { url: canonicalUrl } },
    include: { video: { select: { title: true } } },
    orderBy: { createdAt: "desc" },
  });
  if (cached && fs.existsSync(cached.path)) {
    log.info({ cacheKey, filePath: cached.path }, "Cache hit — serving existing file");
    return { kind: "file", path: cached.path, title: cached.video.title, cacheHit: true };
  }
  if (cached) {
    log.warn(
      { cacheKey, filePath: cached.path },
      "Stale DB cache entry — file missing on disk, re-downloading"
    );
    await prisma.file.delete({ where: { id: cached.id } }).catch(() => {});
  }

  log.debug({ videoId }, "Cache miss — resolving info + formats");
  let info: YoutubeVideoSummary;
  try {
    info = await getVideoSummary(videoId);
  } catch (err) {
    if (isYoutubeBlockedError(err)) throw new YoutubeBlockedError();
    log.error({ err, videoId }, "Failed to fetch video info");
    return { kind: "error", status: 500, body: "An error occurred while processing" };
  }

  const title = info.title || "Unknown title";
  const formatMap = new Map<string, FormatData>();
  for (const f of info.formats) {
    if (!formatMap.has(f.qualityLabel)) formatMap.set(f.qualityLabel, f);
    formatMap.set(String(f.itag), f);
  }

  const selectedFormat = formatMap.get(quality);
  if (!selectedFormat) {
    const available = Array.from(formatMap.keys()).join(", ");
    log.warn({ quality, available, videoId }, "Requested quality not found in available formats");
    return { kind: "error", status: 400, body: `Format not found. Available: ${available}` };
  }

  const mergedPath = path.join(
    TEMP_DIR,
    "cached",
    `${videoId}_${quality}_${sanitizeFilename(title || "video")}.mp4`
  );

  // Only an actual download counts against the quota (video info is cached and shared
  // with the page that listed the formats).
  const quota = consumeYoutubeQuota(ipHash);
  if (!quota.ok) {
    log.warn({ videoId, reason: quota.reason }, "YouTube quota reached — request refused");
    void trackServer("youtube_quota_reached", { reason: quota.reason, route: "video" });
    return { kind: "quota", reason: quota.reason, retryAfterSec: quota.retryAfterSec };
  }

  log.debug(
    { videoId, title, quality, itag: selectedFormat.itag, formatsCount: info.formats.length },
    "Cache miss — starting download + merge"
  );

  try {
    await withYoutubeSlot(() =>
      downloadAndMergeToFile(
        canonicalUrl,
        mergedPath,
        String(selectedFormat.itag),
        ffmpegPath,
        path.join(TEMP_DIR, "source"),
        selectedFormat.height
      )
    );
  } catch (err) {
    if (err instanceof YoutubeBusyError) {
      // Never started: nothing reached YouTube, give both slots back
      quota.release();
      log.warn({ videoId, quality }, "YouTube download queue busy — request refused");
      return { kind: "quota", reason: "busy", retryAfterSec: 60 };
    }
    quota.refund();
    throw err;
  }
  await saveFileRecord(mergedPath, { title, url: canonicalUrl, quality });
  return { kind: "file", path: mergedPath, title, cacheHit: false };
}

function sendVideoFile(
  request: Request,
  filePath: string,
  title: string,
  ctx: { videoId: string; quality: string; cacheHit: boolean; requestStart: number }
): Response {
  const log = getLog("video");
  const fileSizeBytes = fs.statSync(filePath).size;
  const totalMs = Date.now() - ctx.requestStart;

  log.info(
    { filePath, fileSizeBytes, totalMs, title, cacheHit: ctx.cacheHit },
    "Sending video response"
  );

  void trackServer(
    "download_completed",
    {
      source: "youtube",
      format: "mp4",
      title,
      video_id: ctx.videoId,
      quality: ctx.quality,
      cache_hit: ctx.cacheHit,
      file_size_bytes: fileSizeBytes,
      total_ms: totalMs,
    },
    {
      url: "/api/download/video",
      userAgent: request.headers.get("user-agent") ?? undefined,
      language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
    }
  );

  return respondWithFile(request, {
    path: filePath,
    title: title,
    ext: "mp4",
    contentType: "video/mp4",
    deleteAfter: false,
  });
}
