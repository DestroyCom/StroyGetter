"use server";

import { logger } from "@/lib/logger";
import { MediaError } from "@/lib/media-errors";
import { getMediaInfo } from "@/lib/media-info";
import { resolveTwitchRef } from "@/lib/media-ref";
import type { VideoData } from "@/lib/types";

const log = logger.child({ module: "fetch-twitch-infos" });

export const getTwitchInfos = async (url: string): Promise<VideoData | { error: string }> => {
  const ref = resolveTwitchRef(url);
  if (!ref) {
    log.warn({ url }, "URL validation failed — not a valid Twitch URL");
    return { error: "Invalid URL" };
  }

  const startTime = Date.now();
  try {
    const info = await getMediaInfo(ref);
    log.info({ key: ref.key, durationMs: Date.now() - startTime }, "Twitch info ready");
    return {
      video_details: {
        title: info.title,
        description: "",
        duration: String(info.duration),
        thumbnail: info.thumbnail,
        author: info.author,
      },
      format: info.formats,
    };
  } catch (err) {
    log.error({ url, err, durationMs: Date.now() - startTime }, "Twitch info fetch failed");
    return { error: err instanceof MediaError ? err.code : "FETCH_FAILED" };
  }
};
