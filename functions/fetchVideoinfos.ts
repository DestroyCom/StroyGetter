"use server";

import { extractVideoId } from "@/lib/innertube";
import { logger } from "@/lib/logger";
import {
  detectSource,
  instagram_is_story,
  instagram_is_unsupported,
  twitch_is_vod,
} from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import { isTwitterHost } from "@/lib/twitter";
import type { VideoData } from "@/lib/types";
import { isYoutubeBlockedError } from "@/lib/youtube-blocked";
import { bestThumbnail, getVideoSummary, type YoutubeVideoSummary } from "@/lib/youtube-video-info";
import { getInstagramInfos } from "./fetchInstagramInfos";
import { getSoundcloudInfos } from "./fetchSoundcloudInfos";
import { getTikTokInfos } from "./fetchTiktokInfos";
import { getTwitchInfos } from "./fetchTwitchInfos";
import { getTwitterInfos } from "./fetchTwitterInfos";

const log = logger.child({ module: "fetch-video-infos" });

const SOURCE_ENABLED: Record<string, boolean> = {
  youtube: siteConfig.enableYoutube,
  tiktok: siteConfig.enableTiktok,
  twitch: siteConfig.enableTwitch,
  instagram: siteConfig.enableInstagram,
  soundcloud: siteConfig.enableSoundcloud,
  twitter: siteConfig.enableTwitter,
};

export const getVideoInfos = async (url: string) => {
  const source = detectSource(url);

  // The search box refuses these links already, but /fetch?videoUrl=… can be opened directly
  if (source && SOURCE_ENABLED[source] === false) {
    log.warn({ url, source }, "Source disabled");
    return { error: "SOURCE_DISABLED" };
  }

  if (source === "tiktok") {
    return getTikTokInfos(url);
  }

  if (source === "twitch") {
    return getTwitchInfos(url);
  }

  if (source === "instagram") {
    return getInstagramInfos(url);
  }

  if (source === "soundcloud") {
    return getSoundcloudInfos(url);
  }

  // Also takes unsupported X links, to answer with a specific error
  if (source === "twitter" || isTwitterHost(url)) {
    return getTwitterInfos(url);
  }

  if (source !== "youtube") {
    if (instagram_is_story(url)) {
      return { error: "INSTAGRAM_STORY" };
    }
    if (instagram_is_unsupported(url)) {
      return { error: "INSTAGRAM_UNSUPPORTED" };
    }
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

  // memory → DB (24 h) → YouTube; the DB row is keyed by the canonical URL,
  // so youtu.be / shorts / watch?v=…&t= links share one entry (and one file cache)
  let info: YoutubeVideoSummary;
  try {
    info = await getVideoSummary(videoId);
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
    if (isYoutubeBlockedError(err)) {
      return { error: "YOUTUBE_BLOCKED" };
    }
    return { error: finalError };
  }

  const videoData: VideoData = {
    video_details: {
      title: info.title,
      description: info.description,
      duration: String(info.duration),
      thumbnail: bestThumbnail(info.thumbnails)?.url ?? "",
      author: info.author,
    },
    format: info.formats,
  };

  log.info(
    {
      videoId,
      title: info.title,
      durationSec: info.duration,
      formatsCount: info.formats.length,
      durationMs: Date.now() - startTime,
    },
    "Video info fetched successfully"
  );

  return JSON.parse(JSON.stringify(videoData));
};
