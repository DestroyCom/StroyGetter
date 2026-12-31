import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { DownloadBusyError, type QuotaDenied, quotaResponse } from "@/lib/download-gate";
import { respondWithFile } from "@/lib/file-response";
import { downloadInstagramVideo, type InstagramFormat } from "@/lib/instagram-client";
import { InstagramError } from "@/lib/instagram-post";
import { getMediaGate } from "@/lib/media-limits";
import { prisma } from "@/lib/prisma";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import {
  canonicalInstagramUrl,
  instagram_validate,
  sanitizeDownloadTitle,
  sanitizeFilename,
} from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";

const CONTENT_TYPES: Record<InstagramFormat, string> = { mp4: "video/mp4", mp3: "audio/mpeg" };

type FileResult =
  { kind: "file"; filePath: string; cacheHit: boolean } | ({ kind: "quota" } & QuotaDenied);

const inFlight = new Map<string, Promise<FileResult>>();

type FileRequest = {
  url: string;
  item: number;
  format: InstagramFormat;
  title: string;
  ffmpegPath: string;
  /** Hashed IP of the caller: the one charged if this request starts the download. */
  ipHash: string;
};

/** Requests for the same file share one download, and only the one that started it is charged. */
async function getFile(req: FileRequest): Promise<FileResult> {
  const key = `${req.url}:${req.format}:${req.item}`;
  const joinOrStart = () => {
    const existing = inFlight.get(key);
    if (existing) return { pending: existing, joined: true };
    const pending = resolveFile(req).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
    return { pending, joined: false };
  };

  const { pending, joined } = joinOrStart();
  const result = await pending;
  // A quota refusal belongs to the request that started the download, not to those that joined
  if (joined && result.kind === "quota" && result.reason !== "busy") return joinOrStart().pending;
  return result;
}

/** Runs `download` within the Instagram limits, or says why they refuse it. */
async function withinLimits(
  ipHash: string,
  download: () => Promise<string>
): Promise<string | QuotaDenied> {
  const gate = getMediaGate("instagram");
  const quota = gate.consume(ipHash);
  if (!quota.ok) return { reason: quota.reason, retryAfterSec: quota.retryAfterSec };
  try {
    return await gate.withSlot(download);
  } catch (err) {
    if (err instanceof DownloadBusyError) {
      quota.release();
      return { reason: "busy", retryAfterSec: 60 };
    }
    quota.refund();
    throw err;
  }
}

/** Cached file for this post/item/format, or a fresh download added to the cache. */
async function resolveFile(req: FileRequest): Promise<FileResult> {
  const { url, item, format, title, ffmpegPath, ipHash } = req;
  const log = getLog("instagram");
  const quality = `${format}-${item}`;

  const cached = await prisma.file.findFirst({ where: { video: { url }, quality } });
  if (cached) {
    if (fs.existsSync(cached.path)) return { kind: "file", filePath: cached.path, cacheHit: true };
    await prisma.file.delete({ where: { id: cached.id } }).catch((err) => {
      log.warn({ err, fileId: cached.id }, "Failed to delete stale file entry — continuing");
    });
  }

  // "%" would be read as a yt-dlp output template
  const base = `instagram_${sanitizeFilename(url).replaceAll("%", "_").slice(0, 150)}_${quality}`;
  const downloaded = await withinLimits(ipHash, () =>
    downloadInstagramVideo({
      url,
      item,
      format,
      ffmpegPath,
      workDir: path.join(TEMP_DIR, "source"),
      name: `${base}_${Date.now()}`,
    })
  );
  if (typeof downloaded !== "string") return { kind: "quota", ...downloaded };
  const outputPath = path.join(TEMP_DIR, "cached", `${base}.${format}`);
  await fs.promises.rename(downloaded, outputPath);

  try {
    await prisma.file.create({
      data: {
        path: outputPath,
        quality,
        video: { connectOrCreate: { where: { url }, create: { title, url } } },
      },
    });
  } catch (err) {
    log.warn({ err, outputPath }, "Failed to save file record to DB");
  }
  return { kind: "file", filePath: outputPath, cacheHit: false };
}

/** GET ?url=<post>&item=<1-based position>&format=mp4|mp3&title=<post title>&name=<file name> */
export async function GET(request: Request) {
  const ipHash = hashIp(getClientIp(request));
  return runWithRequestContext(generateReqId(), ipHash, async () => {
    const log = getLog("instagram");
    const startedAt = Date.now();

    const guard = guardApiRequest(request);
    if (guard) return guard;
    if (!siteConfig.enableInstagram) return new Response("Gone", { status: 410 });

    const params = new URL(request.url).searchParams;
    const rawUrl = params.get("url");
    const format = params.get("format") ?? "mp4";
    const item = Number(params.get("item") ?? "1");
    if (!rawUrl || !instagram_validate(rawUrl)) {
      return new Response("Invalid Instagram URL", { status: 400 });
    }
    if (format !== "mp4" && format !== "mp3") {
      return new Response("Invalid format", { status: 400 });
    }
    if (!Number.isInteger(item) || item < 1 || item > 100) {
      return new Response("Invalid item", { status: 400 });
    }

    const url = canonicalInstagramUrl(rawUrl);
    const title = params.get("title") || "Instagram";

    try {
      const { ffmpegPath } = await getServerConf();

      const result = await getFile({ url, item, format, title, ffmpegPath, ipHash });
      if (result.kind === "quota") {
        log.warn({ url, reason: result.reason }, "Download limit reached");
        void trackServer("download_limit_reached", {
          source: "instagram",
          reason: result.reason,
          route: "instagram",
        });
        return quotaResponse("DOWNLOAD_QUOTA", result);
      }
      const { filePath, cacheHit } = result;

      const fileSizeBytes = fs.statSync(filePath).size;
      const totalMs = Date.now() - startedAt;
      log.info({ url, item, format, cacheHit, fileSizeBytes, totalMs }, "Sending Instagram file");
      void trackServer(
        "download_completed",
        {
          source: "instagram",
          format: format === "mp3" ? "instagram-audio" : "instagram-video",
          title,
          cache_hit: cacheHit,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: "/api/download/instagram",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      return respondWithFile(request, {
        path: filePath,
        title: params.get("name")?.slice(0, 200) || sanitizeDownloadTitle(title) || "Instagram",
        ext: format,
        contentType: CONTENT_TYPES[format],
        deleteAfter: false,
      });
    } catch (err) {
      log.error({ err, url, item, format }, "Instagram download failed");
      if (err instanceof InstagramError) {
        return Response.json(
          { error: err.code },
          { status: err.code === "INSTAGRAM_UNAVAILABLE" ? 404 : 503 }
        );
      }
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}
