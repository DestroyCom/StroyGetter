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
import { canonicalYoutubeUrl, getBasicInfo } from "@/lib/youtube-info-cache";
import {
  busyResponse,
  consumeYoutubeQuota,
  quotaDeniedResponse,
  withYoutubeSlot,
  YoutubeBusyError,
} from "@/lib/youtube-quota";
import { getVideoFormats } from "@/lib/ytdlp-info";

const _inFlight = new Map<string, Promise<string>>();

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

    // ── Fast path: file already merged — serve it without calling YouTube ──
    const cached = await prisma.file.findFirst({
      where: { quality, video: { url: canonicalUrl } },
      include: { video: { select: { title: true } } },
      orderBy: { createdAt: "desc" },
    });
    if (cached && fs.existsSync(cached.path)) {
      log.info({ cacheKey, filePath: cached.path }, "Cache hit — serving existing file");
      return sendVideoFile(request, cached.path, cached.video.title, {
        videoId,
        quality,
        cacheHit: true,
        requestStart,
      });
    }
    if (cached) {
      log.warn(
        { cacheKey, filePath: cached.path },
        "Stale DB cache entry — file missing on disk, re-downloading"
      );
      await prisma.file.delete({ where: { id: cached.id } }).catch(() => {});
    }

    // Deduplicate concurrent requests for the same video+quality
    let pending = _inFlight.get(cacheKey);
    let title = "";
    let refundQuota = () => {};
    if (pending) {
      log.info({ cacheKey }, "Joining existing in-flight download");
    } else {
      // Only requests that really reach YouTube count against the quota
      const quota = consumeYoutubeQuota(ipHash);
      if (!quota.ok) {
        log.warn({ videoId, reason: quota.reason }, "YouTube quota reached — request refused");
        void trackServer("youtube_quota_reached", { reason: quota.reason, route: "video" });
        return quotaDeniedResponse(quota);
      }
      refundQuota = quota.refund;

      log.debug({ videoId }, "Cache miss — resolving info + formats (short-lived cache)");
      let basicInfo: Awaited<ReturnType<typeof getBasicInfo>>;
      let formats: FormatData[];
      try {
        [basicInfo, formats] = await Promise.all([getBasicInfo(videoId), getVideoFormats(videoId)]);
      } catch (err) {
        refundQuota();
        log.error({ err, videoId }, "Failed to fetch video info");
        return new Response("An error occurred while processing", { status: 500 });
      }

      title = basicInfo.basic_info.title ?? "Unknown title";

      const formatMap = new Map<string, FormatData>();
      for (const f of formats) {
        if (!formatMap.has(f.qualityLabel)) formatMap.set(f.qualityLabel, f);
        formatMap.set(String(f.itag), f);
      }

      const selectedFormat = formatMap.get(quality);
      if (!selectedFormat) {
        refundQuota();
        log.warn(
          { quality, available: Array.from(formatMap.keys()).join(", "), videoId },
          "Requested quality not found in available formats"
        );
        return new Response(
          `Format not found. Available: ${Array.from(formatMap.keys()).join(", ")}`,
          { status: 400 }
        );
      }

      const sanitizedTitle = sanitizeFilename(title || "video");
      const mergedPath = path.join(
        TEMP_DIR,
        "cached",
        `${videoId}_${quality}_${sanitizedTitle}.mp4`
      );

      log.debug(
        { videoId, title, quality, itag: selectedFormat.itag, formatsCount: formats.length },
        "Cache miss — starting download + merge"
      );

      // Another request may have started the same download while we awaited the info
      pending =
        _inFlight.get(cacheKey) ??
        (async () => {
          await withYoutubeSlot(() =>
            downloadAndMergeToFile(
              canonicalUrl,
              mergedPath,
              String(selectedFormat.itag),
              ffmpegPath,
              path.join(TEMP_DIR, "source")
            )
          );
          await saveFileRecord(mergedPath, { title, url: canonicalUrl, quality });
          return mergedPath;
        })().finally(() => _inFlight.delete(cacheKey));
      _inFlight.set(cacheKey, pending);
    }

    try {
      const filePath = await pending;
      if (!title) {
        // Joined an in-flight download: the title is in the DB record it created
        const rec = await prisma.file.findUnique({
          where: { path: filePath },
          include: { video: { select: { title: true } } },
        });
        title = rec?.video.title ?? "video";
      }
      return sendVideoFile(request, filePath, title, {
        videoId,
        quality,
        cacheHit: false,
        requestStart,
      });
    } catch (err) {
      refundQuota();
      if (err instanceof YoutubeBusyError) {
        log.warn({ videoId, quality }, "YouTube download queue busy — request refused");
        return busyResponse();
      }
      const totalMs = Date.now() - requestStart;
      log.error({ err, url, quality, videoId, totalMs }, "Video download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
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
