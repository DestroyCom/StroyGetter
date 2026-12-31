"use server";

import { logger } from "@/lib/logger";
import { MediaError } from "@/lib/media-errors";
import { getMediaInfo } from "@/lib/media-info";
import { resolveTiktokRef } from "@/lib/media-ref";
import type { FormatData, TikTokPhotoData, VideoData } from "@/lib/types";
import { TIKTOK_ITAG } from "@/lib/types";
import { getTikTokPhotoInfos } from "./fetchTiktokPhotoInfos";

const log = logger.child({ module: "fetch-tiktok-infos" });

const TIKTOK_FORMATS: FormatData[] = [
  { itag: TIKTOK_ITAG.WATERMARK, qualityLabel: "Video (with watermark)" },
  { itag: TIKTOK_ITAG.NO_WATERMARK, qualityLabel: "Video (no watermark)" },
  { itag: TIKTOK_ITAG.AUDIO, qualityLabel: "Audio only (MP3)" },
];

export const getTikTokInfos = async (
  url: string
): Promise<VideoData | TikTokPhotoData | { error: string }> => {
  const startTime = Date.now();
  try {
    const ref = await resolveTiktokRef(url);
    if (!ref) {
      log.warn({ url }, "URL validation failed — not a valid TikTok URL");
      return { error: "Invalid URL" };
    }
    if (ref.kind === "photo") return await getTikTokPhotoInfos(ref.url);

    const info = await getMediaInfo(ref);
    log.info({ key: ref.key, durationMs: Date.now() - startTime }, "TikTok info ready");
    return {
      video_details: {
        title: info.title,
        description: "",
        duration: String(info.duration),
        thumbnail: info.thumbnail,
        author: info.author,
      },
      format: TIKTOK_FORMATS,
    };
  } catch (err) {
    log.error({ url, err, durationMs: Date.now() - startTime }, "TikTok info fetch failed");
    return { error: err instanceof MediaError ? err.code : "FETCH_FAILED" };
  }
};
