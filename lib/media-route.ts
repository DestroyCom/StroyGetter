import * as fs from "node:fs";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { quotaResponse } from "@/lib/download-gate";
import { respondWithFile } from "@/lib/file-response";
import { getMediaFile, type MediaRequest } from "@/lib/media-download";
import { MediaError, mediaErrorResponse } from "@/lib/media-errors";
import type { MediaRef } from "@/lib/media-ref";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { getServerConf } from "@/lib/server-conf";

type DownloadOptions = {
  /** yt-dlp format selector. */
  format: string;
  /** `format` in analytics events. */
  trackAs: string;
} & ({ output: "video"; quality: string } | { output: "audio" });

type MediaRouteOptions = {
  /** Last segment of the route, also used in logs. */
  name: string;
  enabled: boolean;
  resolveRef: (url: string) => MediaRef | null | Promise<MediaRef | null>;
  /** What to download, or a Response to refuse the request. */
  options: (params: URLSearchParams) => DownloadOptions | Response;
  /** Name of the saved file, without extension. */
  filename: (ref: MediaRef, title: string | null) => string;
};

/** GET handler shared by the TikTok, Twitch and X download routes. */
export function handleMediaDownload(request: Request, route: MediaRouteOptions): Promise<Response> {
  const ipHash = hashIp(getClientIp(request));

  return runWithRequestContext(generateReqId(), ipHash, async () => {
    const log = getLog(route.name);
    const requestStart = Date.now();
    const params = new URL(request.url).searchParams;
    const url = params.get("url");
    log.info({ url, quality: params.get("quality") }, "Download request received");

    const guard = guardApiRequest(request);
    if (guard) return guard;
    if (!route.enabled) return new Response("Gone", { status: 410 });
    if (!url) return new Response("Missing url parameter", { status: 400 });

    const options = route.options(params);
    if (options instanceof Response) return options;

    let ref: MediaRef | null;
    try {
      ref = await route.resolveRef(url);
    } catch (err) {
      if (!(err instanceof MediaError)) throw err;
      log.warn({ url, code: err.code }, "Link leads to no post");
      return mediaErrorResponse(err);
    }
    if (!ref) {
      log.warn({ url }, "Invalid URL");
      return new Response("Invalid URL", { status: 400 });
    }

    let ffmpegPath: string;
    try {
      // Also creates the temp directories and starts the cleanup cron
      ({ ffmpegPath } = await getServerConf());
    } catch (err) {
      log.error({ err }, "Server configuration unavailable");
      return new Response("Server configuration error", { status: 500 });
    }

    const titleParam = params.get("title");
    const filename = route.filename(ref, titleParam);
    const base = { ref, format: options.format, title: titleParam ?? filename, ipHash };
    const mediaRequest: MediaRequest =
      options.output === "audio"
        ? { ...base, output: "audio", ffmpegPath }
        : { ...base, output: "video", quality: options.quality, ffmpegPath };

    try {
      const result = await getMediaFile(mediaRequest);
      if (result.kind === "quota") {
        void trackServer("download_limit_reached", {
          source: ref.source,
          reason: result.reason,
          route: route.name,
        });
        return quotaResponse("DOWNLOAD_QUOTA", result);
      }

      const fileSizeBytes = fs.statSync(result.path).size;
      const totalMs = Date.now() - requestStart;
      log.info({ key: ref.key, cacheHit: result.cacheHit, fileSizeBytes, totalMs }, "Sending file");

      void trackServer(
        "download_completed",
        {
          source: ref.source,
          format: options.trackAs,
          title: base.title,
          ...(options.output === "video" && { quality: options.quality }),
          cache_hit: result.cacheHit,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: `/api/download/${route.name}`,
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      const audio = options.output === "audio";
      return respondWithFile(request, {
        path: result.path,
        title: filename,
        ext: audio ? "mp3" : "mp4",
        contentType: audio ? "audio/mpeg" : "video/mp4",
        deleteAfter: false,
      });
    } catch (err) {
      const totalMs = Date.now() - requestStart;
      if (err instanceof MediaError) {
        log.warn({ url, code: err.code, totalMs }, "Source refused the download");
        return mediaErrorResponse(err);
      }
      log.error({ err, url, totalMs }, "Download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}
