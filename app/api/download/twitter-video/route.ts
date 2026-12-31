import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { respondWithFile } from "@/lib/file-response";
import { prisma } from "@/lib/prisma";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { cleanFiles, TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import { sanitizeDownloadTitle, sanitizeFilename } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import { canonicalTwitterUrl, isTwitterFormatId, twitterFormatSelector } from "@/lib/twitter";
import { downloadTwitterToFile } from "@/lib/twitter-download";

type CachedFile = { filePath: string; cacheHit: boolean };

const _inFlight = new Map<string, Promise<CachedFile>>();

async function getOrDownload(
  url: string,
  quality: string,
  title: string,
  ffmpegPath: string
): Promise<CachedFile> {
  const log = getLog("twitter-video");

  const cached = await prisma.file.findFirst({ where: { video: { url }, quality } });
  if (cached) {
    if (fs.existsSync(cached.path)) return { filePath: cached.path, cacheHit: true };
    log.warn({ url, quality }, "Stale DB cache entry — file missing on disk, re-downloading");
    await prisma.file.delete({ where: { id: cached.id } }).catch((err) => {
      log.warn({ err, fileId: cached.id }, "Failed to delete stale file entry — continuing");
    });
  }

  const tempPath = path.join(TEMP_DIR, "source", `twitter_${randomUUID()}.mp4`);
  try {
    await downloadTwitterToFile(url, twitterFormatSelector(quality), tempPath, ffmpegPath);
  } catch (err) {
    cleanFiles([tempPath]);
    throw err;
  }

  const filePath = path.join(TEMP_DIR, "cached", `twitter_${sanitizeFilename(url)}_${quality}.mp4`);
  fs.renameSync(tempPath, filePath);

  try {
    await prisma.file.create({
      data: {
        path: filePath,
        quality,
        video: { connectOrCreate: { where: { url }, create: { title, url } } },
      },
    });
  } catch (dbErr) {
    log.warn({ err: dbErr, filePath }, "Failed to save file record to DB");
  }

  return { filePath, cacheHit: false };
}

export async function GET(request: Request) {
  return runWithRequestContext(generateReqId(), hashIp(getClientIp(request)), async () => {
    const log = getLog("twitter-video");
    const requestStart = Date.now();

    const guard = guardApiRequest(request);
    if (guard) return guard;

    if (!siteConfig.enableTwitter) return new Response("Gone", { status: 410 });

    const params = new URL(request.url).searchParams;
    const url = canonicalTwitterUrl(params.get("url") ?? "");
    const quality = params.get("quality") ?? "";
    if (!url) return new Response("Invalid X post URL", { status: 400 });
    if (!isTwitterFormatId(quality)) return new Response("Invalid quality value", { status: 400 });

    log.info({ url, quality }, "X video download request received");

    const title = params.get("title") || "X Video";

    try {
      const { ffmpegPath } = await getServerConf();

      // Concurrent requests for the same file share one download
      const cacheKey = `${url}:${quality}`;
      let pending = _inFlight.get(cacheKey);
      if (!pending) {
        pending = getOrDownload(url, quality, title, ffmpegPath).finally(() =>
          _inFlight.delete(cacheKey)
        );
        _inFlight.set(cacheKey, pending);
      }
      const { filePath, cacheHit } = await pending;

      const fileSizeBytes = fs.statSync(filePath).size;
      const totalMs = Date.now() - requestStart;
      log.info({ url, quality, cacheHit, fileSizeBytes, totalMs }, "Sending X video response");

      void trackServer(
        "download_completed",
        {
          source: "twitter",
          format: "twitter-video",
          title,
          quality,
          cache_hit: cacheHit,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: "/api/download/twitter-video",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      return respondWithFile(request, {
        path: filePath,
        title: sanitizeDownloadTitle(title) || "X_Video",
        ext: "mp4",
        contentType: "video/mp4",
        deleteAfter: false,
      });
    } catch (err) {
      log.error({ err, url, quality }, "X video download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}
