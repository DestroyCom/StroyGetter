"use server";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { selectYtDlpPath } from "@/lib/serverUtils";
import {
  buildTwitterFormats,
  canonicalTwitterUrl,
  classifyTwitterError,
  isTwitterGif,
  TWITTER_YTDLP_OPT,
  type TwitterYtDlpFormat,
} from "@/lib/twitter";
import type { VideoData } from "@/lib/types";

const log = logger.child({ module: "fetch-twitter-infos" });

type YtDlpDump = {
  title?: string;
  uploader?: string;
  duration?: number;
  thumbnail?: string;
  formats?: TwitterYtDlpFormat[];
};

export const getTwitterInfos = async (rawUrl: string): Promise<VideoData | { error: string }> => {
  const url = canonicalTwitterUrl(rawUrl);
  if (!url) {
    log.warn({ url: rawUrl }, "URL validation failed — not an X post");
    return { error: "TWITTER_UNSUPPORTED_URL" };
  }

  log.info({ url }, "Fetching X post info");
  const startTime = Date.now();

  let dump: YtDlpDump;
  try {
    dump = (await selectYtDlpPath()(url, {
      dumpJson: true,
      noWarnings: true,
      noCheckCertificates: true,
      ...TWITTER_YTDLP_OPT,
    })) as YtDlpDump;
  } catch (err) {
    const error = classifyTwitterError(err instanceof Error ? err.message : String(err));
    log.error({ url, err, error, durationMs: Date.now() - startTime }, "X post info fetch failed");
    return { error };
  }

  const rawFormats = dump.formats ?? [];
  const formats = buildTwitterFormats(rawFormats);
  if (formats.length === 0) {
    log.warn({ url, durationMs: Date.now() - startTime }, "No video formats found for X post");
    return { error: "TWITTER_NO_VIDEO" };
  }

  const title = dump.title ?? "Unknown title";
  log.info(
    {
      url,
      title,
      durationSec: dump.duration,
      formatsCount: formats.length,
      durationMs: Date.now() - startTime,
    },
    "X post info fetched successfully"
  );

  try {
    await prisma.video.upsert({ where: { url }, create: { title, url }, update: {} });
  } catch (dbErr) {
    log.warn({ url, err: dbErr }, "Failed to upsert X post in DB — non-fatal");
  }

  return {
    video_details: {
      title,
      description: "",
      duration: String(dump.duration ?? ""),
      thumbnail: dump.thumbnail ?? "",
      author: dump.uploader ?? "",
    },
    format: formats,
    hasAudio: !isTwitterGif(rawFormats),
  };
};
