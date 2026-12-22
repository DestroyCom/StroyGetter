import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { type AudioOutputFormat, downloadAudioWithFfmpegTags } from "@/lib/audio-convert";
import { respondWithFile } from "@/lib/file-response";
import { extractVideoId } from "@/lib/innertube";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { cleanFiles, TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import { siteConfig } from "@/lib/site-config";
import { isYoutubeBlockedError, youtubeBlockedResponse } from "@/lib/youtube-blocked";
import { canonicalYoutubeUrl } from "@/lib/youtube-info-cache";
import {
  busyResponse,
  consumeYoutubeQuota,
  quotaDeniedResponse,
  withYoutubeSlot,
  YoutubeBusyError,
} from "@/lib/youtube-quota";
import { getVideoSummary, type YoutubeVideoSummary } from "@/lib/youtube-video-info";

export async function GET(request: Request) {
  const reqId = generateReqId();
  const ip = getClientIp(request);
  const ipHash = hashIp(ip);

  return runWithRequestContext(reqId, ipHash, async () => {
    const log = getLog("audio");
    const requestStart = Date.now();

    const searchParams = new URL(request.url).searchParams;
    const url = searchParams.get("url");
    const format: AudioOutputFormat = searchParams.get("format") === "wav" ? "wav" : "mp3";

    log.info({ url, format }, "Audio download request received");

    const guard = guardApiRequest(request);
    if (guard) return guard;

    if (!siteConfig.enableYoutube) return new Response("Gone", { status: 410 });

    if (!url) {
      log.warn("Missing url parameter");
      return new Response("Missing url parameter", { status: 400 });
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

    let info: YoutubeVideoSummary;
    try {
      info = await getVideoSummary(videoId);
    } catch (err) {
      if (isYoutubeBlockedError(err)) {
        log.warn({ videoId }, "YouTube is blocking the server (bot check)");
        return youtubeBlockedResponse();
      }
      log.error({ err, videoId }, "Failed to fetch video info");
      return new Response("An error occurred while processing", { status: 500 });
    }

    const title = info.title || "Unknown title";
    const artist = info.author || "Unknown artist";
    const durationSec = info.duration;

    log.debug({ videoId, title, artist, durationSec }, "Video info resolved");

    // Only an actual download counts against the quota (video info is cached and shared)
    const quota = consumeYoutubeQuota(ipHash);
    if (!quota.ok) {
      log.warn({ videoId, reason: quota.reason }, "YouTube quota reached — request refused");
      void trackServer("youtube_quota_reached", { reason: quota.reason, route: "audio" });
      return quotaDeniedResponse(quota);
    }

    // Widest thumbnail = best cover art
    const bestThumb = info.thumbnails.reduce<(typeof info.thumbnails)[number] | undefined>(
      (best, t) => (!best || (t.width ?? 0) > (best.width ?? 0) ? t : best),
      undefined
    );

    // Per-request name: the job may wait in the queue, and a concurrent request for the
    // same video must not delete this cover before our ffmpeg opens it.
    const thumbPath = path.join(TEMP_DIR, "source", `thumb_${videoId}_${randomUUID()}.jpg`);
    let hasThumb = false;
    // WAV can't carry cover art — skip the thumbnail round-trip entirely.
    if (format === "wav") {
      log.debug({ videoId }, "WAV output — skipping thumbnail");
    } else if (bestThumb?.url) {
      try {
        const res = await fetch(bestThumb.url);
        if (res.ok) {
          await fs.promises.writeFile(thumbPath, Buffer.from(await res.arrayBuffer()));
          hasThumb = true;
          log.debug({ videoId, thumbUrl: bestThumb.url }, "Thumbnail fetched");
        } else {
          log.warn(
            { videoId, thumbUrl: bestThumb.url, status: res.status },
            "Thumbnail fetch returned non-OK status — continuing without cover"
          );
        }
      } catch (err) {
        log.warn(
          { videoId, thumbUrl: bestThumb.url, err },
          "Thumbnail fetch failed — continuing without cover"
        );
      }
    } else {
      log.debug({ videoId }, "No thumbnail available");
    }

    const audioPath = path.join(TEMP_DIR, "source", `audio_${videoId}_${Date.now()}.${format}`);

    try {
      try {
        await withYoutubeSlot(() =>
          downloadAudioWithFfmpegTags(canonicalYoutubeUrl(videoId), audioPath, ffmpegPath, {
            format,
            thumbPath: hasThumb ? thumbPath : undefined,
            tags: {
              title,
              artist,
              year: new Date().getFullYear().toString(),
              genre: "Unknown",
              album: title,
            },
          })
        );
      } catch (err) {
        cleanFiles([audioPath]);
        throw err;
      } finally {
        if (hasThumb) cleanFiles([thumbPath]);
      }

      const fileSizeBytes = fs.existsSync(audioPath) ? fs.statSync(audioPath).size : 0;
      const totalMs = Date.now() - requestStart;
      log.info(
        { videoId, title, format, fileSizeBytes, totalMs, hasThumb },
        "Sending audio response"
      );

      void trackServer(
        "download_completed",
        {
          source: "youtube",
          format,
          title,
          video_id: videoId,
          duration_s: durationSec,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: "/api/download/audio",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      return respondWithFile(request, {
        path: audioPath,
        title: title,
        ext: format,
        contentType: format === "wav" ? "audio/wav" : "audio/mpeg",
        deleteAfter: true,
      });
    } catch (err) {
      if (err instanceof YoutubeBusyError) {
        // Never started: nothing reached YouTube, give both slots back
        quota.release();
        log.warn({ videoId }, "YouTube download queue busy — request refused");
        return busyResponse();
      }
      quota.refund();
      const totalMs = Date.now() - requestStart;
      if (isYoutubeBlockedError(err)) {
        log.warn({ url, videoId, totalMs }, "YouTube is blocking the server (bot check)");
        return youtubeBlockedResponse();
      }
      log.error({ err, url, videoId, totalMs }, "Audio download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}
