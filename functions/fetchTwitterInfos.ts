"use server";

import { logger } from "@/lib/logger";
import { MediaError } from "@/lib/media-errors";
import { getMediaInfo } from "@/lib/media-info";
import { resolveTwitterRef } from "@/lib/media-ref";
import { getTwitterPost } from "@/lib/twitter-media";
import type { TwitterPostData, VideoData } from "@/lib/types";

const log = logger.child({ module: "fetch-twitter-infos" });

export const getTwitterInfos = async (
  url: string
): Promise<VideoData | TwitterPostData | { error: string }> => {
  const ref = resolveTwitterRef(url);
  if (!ref) {
    log.warn({ url }, "URL validation failed — not an X post");
    return { error: "TWITTER_UNSUPPORTED_URL" };
  }

  const startTime = Date.now();
  try {
    const post = await getTwitterPost(url);
    if (post) {
      log.info(
        { key: ref.key, items: post.items.length, durationMs: Date.now() - startTime },
        "X post with photos ready"
      );
      return post;
    }
  } catch (err) {
    // Videos don't depend on this lookup
    log.warn({ key: ref.key, err }, "X photo lookup failed — trying yt-dlp");
  }

  try {
    const info = await getMediaInfo(ref);
    log.info({ key: ref.key, durationMs: Date.now() - startTime }, "X post info ready");
    return {
      video_details: {
        title: info.title,
        description: "",
        // GIFs have no duration
        duration: info.duration ? String(info.duration) : "",
        thumbnail: info.thumbnail,
        author: info.author,
      },
      format: info.formats,
      hasAudio: info.hasAudio,
    };
  } catch (err) {
    log.error({ url, err, durationMs: Date.now() - startTime }, "X post info fetch failed");
    return { error: err instanceof MediaError ? err.code : "FETCH_FAILED" };
  }
};
