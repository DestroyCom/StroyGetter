import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { respondWithFile } from "@/lib/file-response";
import { downloadInstagramVideo, type InstagramFormat } from "@/lib/instagram-client";
import { InstagramError } from "@/lib/instagram-post";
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

const inFlight = new Map<string, ReturnType<typeof resolveFile>>();

/** Cached file for this post/item/format, or a fresh download added to the cache. */
async function resolveFile(
  url: string,
  item: number,
  format: InstagramFormat,
  title: string,
  ffmpegPath: string
): Promise<{ filePath: string; cacheHit: boolean }> {
  const log = getLog("instagram");
  const quality = `${format}-${item}`;

  const cached = await prisma.file.findFirst({ where: { video: { url }, quality } });
  if (cached) {
    if (fs.existsSync(cached.path)) return { filePath: cached.path, cacheHit: true };
    await prisma.file.delete({ where: { id: cached.id } }).catch((err) => {
      log.warn({ err, fileId: cached.id }, "Failed to delete stale file entry — continuing");
    });
  }

  // "%" would be read as a yt-dlp output template
  const base = `instagram_${sanitizeFilename(url).replaceAll("%", "_").slice(0, 150)}_${quality}`;
  const tmpPath = await downloadInstagramVideo({
    url,
    item,
    format,
    ffmpegPath,
    workDir: path.join(TEMP_DIR, "source"),
    name: `${base}_${Date.now()}`,
  });
  const outputPath = path.join(TEMP_DIR, "cached", `${base}.${format}`);
  await fs.promises.rename(tmpPath, outputPath);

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
  return { filePath: outputPath, cacheHit: false };
}

/** GET ?url=<post>&item=<1-based position>&format=mp4|mp3&title=<file name> */
export async function GET(request: Request) {
  return runWithRequestContext(generateReqId(), hashIp(getClientIp(request)), async () => {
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
    const key = `${url}:${format}:${item}`;

    try {
      const { ffmpegPath } = await getServerConf();

      let pending = inFlight.get(key);
      if (!pending) {
        pending = resolveFile(url, item, format, title, ffmpegPath).finally(() =>
          inFlight.delete(key)
        );
        inFlight.set(key, pending);
      }
      const { filePath, cacheHit } = await pending;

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
        title: sanitizeDownloadTitle(title) || "Instagram",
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
