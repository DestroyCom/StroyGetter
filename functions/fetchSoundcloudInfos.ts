"use server";

import { logger } from "@/lib/logger";
import { getSoundcloudTrack, SoundcloudError } from "@/lib/soundcloud-info";
import { normalizeSoundcloudTrackUrl } from "@/lib/soundcloud-url";
import type { VideoData } from "@/lib/types";

const log = logger.child({ module: "fetch-soundcloud-infos" });

export const getSoundcloudInfos = async (url: string): Promise<VideoData | { error: string }> => {
  const trackUrl = normalizeSoundcloudTrackUrl(url);
  if (!trackUrl) {
    log.warn({ url }, "Not a single SoundCloud track");
    return { error: "SOUNDCLOUD_NOT_TRACK" };
  }

  const startTime = Date.now();
  try {
    const track = await getSoundcloudTrack(trackUrl);
    log.info(
      { url: trackUrl, title: track.rawTitle, durationMs: Date.now() - startTime },
      "SoundCloud info fetched successfully"
    );
    return {
      video_details: {
        title: track.rawTitle,
        description: "",
        duration: String(Math.round(track.duration)),
        thumbnail: track.thumbnail ?? "",
        author: track.uploader,
      },
      // Audio only: the output formats are fixed, there is no quality to pick
      format: [],
    };
  } catch (err) {
    const durationMs = Date.now() - startTime;
    if (err instanceof SoundcloudError) {
      log.warn({ url: trackUrl, code: err.code, durationMs }, "SoundCloud track not downloadable");
      return { error: err.code };
    }
    log.error({ url: trackUrl, err, durationMs }, "SoundCloud info failed");
    // A raw yt-dlp error holds the whole command line, private links included: keep it in the logs
    return { error: "SOUNDCLOUD_FAILED" };
  }
};
