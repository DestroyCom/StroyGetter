"use server";

import { extractVideoId } from "@/lib/innertube";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { detectSource, twitch_is_vod } from "@/lib/serverUtils";
import type { FormatData, VideoData } from "@/lib/types";
import { canonicalYoutubeUrl, getBasicInfo } from "@/lib/youtube-info-cache";
import { getVideoFormats } from "@/lib/ytdlp-info";
import { getTikTokInfos } from "./fetchTiktokInfos";
import { getTwitchInfos } from "./fetchTwitchInfos";

const log = logger.child({ module: "fetch-video-infos" });

export const getVideoInfos = async (url: string) => {
  const source = detectSource(url);

  if (source === "tiktok") {
    return getTikTokInfos(url);
  }

  if (source === "twitch") {
    return getTwitchInfos(url);
  }

  if (source !== "youtube") {
    if (twitch_is_vod(url)) {
      log.warn({ url }, "Twitch VOD requested — VOD support temporarily disabled");
      return { error: "TWITCH_VOD_DISABLED" };
    }
    log.warn({ url }, "URL validation failed — not a valid YouTube video URL");
    return { error: "Invalid URL" };
  }

  const videoId = extractVideoId(url);
  if (!videoId) {
    log.warn({ url }, "Could not extract video ID from URL");
    return { error: "Invalid URL" };
  }

  log.info({ videoId, url }, "Fetching video info");
  const startTime = Date.now();

  let basicInfo: Awaited<ReturnType<typeof getBasicInfo>>;
  let formats: Awaited<ReturnType<typeof getVideoFormats>>;

  try {
    [basicInfo, formats] = await Promise.all([getBasicInfo(videoId), getVideoFormats(videoId)]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch video info";
    const ytErr = msg.match(/ERROR: \[youtube\] [^:]+: (.+)/)?.[1];
    const finalError = ytErr ?? msg;
    log.error(
      { videoId, url, err, durationMs: Date.now() - startTime },
      `Video info fetch failed: ${finalError}`
    );
    if (/sign in to confirm your age/i.test(finalError)) {
      return { error: "AGE_RESTRICTED" };
    }
    return { error: finalError };
  }

  const details = basicInfo.basic_info;
  const thumbnails = details.thumbnail ?? [];
  const bestThumbnail = thumbnails.reduce(
    (best, t) =>
      (t.width ?? 0) * (t.height ?? 0) > (best.width ?? 0) * (best.height ?? 0) ? t : best,
    thumbnails[0] ?? { url: "" }
  );

  const videoData: VideoData = {
    video_details: {
      title: details.title ?? "",
      description: details.short_description ?? "",
      duration: String(details.duration ?? 0),
      thumbnail: bestThumbnail.url ?? "",
      author: details.author ?? "",
    },
    format: formats as FormatData[],
  };

  log.info(
    {
      videoId,
      title: details.title,
      durationSec: details.duration,
      formatsCount: formats.length,
      durationMs: Date.now() - startTime,
    },
    "Video info fetched successfully"
  );

  // Upsert video in DB for tracking (non-fatal if it fails)
  try {
    // Canonical URL so youtu.be / shorts / watch?v=…&t= links share one row (and one file cache)
    const canonicalUrl = canonicalYoutubeUrl(videoId);
    const dbVideo = await prisma.video.findUnique({ where: { url: canonicalUrl } });
    if (!dbVideo) {
      await prisma.video.create({
        data: { title: details.title ?? "Unknown", url: canonicalUrl },
      });
      log.debug({ videoId, title: details.title }, "Video record created in DB");
    } else {
      log.debug({ videoId }, "Video already exists in DB — skipping create");
    }
  } catch (dbErr) {
    log.warn({ videoId, err: dbErr }, "Failed to upsert video in DB — non-fatal");
  }

  return JSON.parse(JSON.stringify(videoData));
};
