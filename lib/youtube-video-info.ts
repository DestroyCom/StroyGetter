import { getLog } from "@/lib/request-context";
import type { FormatData } from "@/lib/types";
import {
  canonicalYoutubeUrl,
  getBasicInfo,
  getYtDlpInfo,
  TtlCache,
  type YtDlpInfoJson,
} from "@/lib/youtube-info-cache";
import { extractVideoFormats } from "@/lib/ytdlp-info";

/**
 * Video metadata the UI and the download routes need, cached on two levels so
 * a known video costs no YouTube request at all:
 *   1. in memory (10 min) — shared by concurrent requests;
 *   2. in SQLite (`Video.infoJson`, YOUTUBE_INFO_TTL_HOURS, default 24 h) — survives restarts.
 *
 * Only stable data is stored (title, author, duration, thumbnails, format list).
 * Stream URLs expire after a few hours, so a download that is not in the file
 * cache still runs its own yt-dlp extraction.
 */

export type YoutubeThumbnail = { url: string; width?: number; height?: number };

export type YoutubeVideoSummary = {
  title: string;
  author: string;
  /** seconds */
  duration: number;
  description: string;
  thumbnails: YoutubeThumbnail[];
  /** H.264 video-only formats, best first */
  formats: FormatData[];
};

const SUMMARY_VERSION = 1;
type StoredSummary = YoutubeVideoSummary & { v: number };

const DEFAULT_TTL_HOURS = 24;

export function getInfoTtlMs(): number {
  const hours = Number(process.env.YOUTUBE_INFO_TTL_HOURS);
  return (Number.isFinite(hours) && hours >= 0 ? hours : DEFAULT_TTL_HOURS) * 3600 * 1000;
}

export function isInfoFresh(fetchedAt: Date | null | undefined, now: number, ttlMs: number) {
  return !!fetchedAt && now - fetchedAt.getTime() < ttlMs;
}

type BasicInfoLike = {
  basic_info: {
    title?: string;
    author?: string;
    duration?: number;
    short_description?: string;
    thumbnail?: Array<{ url: string; width?: number; height?: number }>;
  };
};

export function buildSummary(basic: BasicInfoLike, ytInfo: YtDlpInfoJson): YoutubeVideoSummary {
  const d = basic.basic_info;
  return {
    title: d.title ?? "",
    author: d.author ?? "",
    duration: d.duration ?? 0,
    description: d.short_description ?? "",
    thumbnails: (d.thumbnail ?? []).map(({ url, width, height }) => ({ url, width, height })),
    formats: extractVideoFormats(ytInfo),
  };
}

export function serializeSummary(summary: YoutubeVideoSummary): string {
  const stored: StoredSummary = { v: SUMMARY_VERSION, ...summary };
  return JSON.stringify(stored);
}

/** Returns null for corrupt rows or rows written by another schema version. */
export function parseSummary(json: string | null | undefined): YoutubeVideoSummary | null {
  if (!json) return null;
  try {
    const { v, ...summary } = JSON.parse(json) as StoredSummary;
    if (v !== SUMMARY_VERSION || !Array.isArray(summary.formats)) return null;
    return summary;
  } catch {
    return null;
  }
}

export function bestThumbnail(thumbnails: YoutubeThumbnail[]): YoutubeThumbnail | undefined {
  return thumbnails.reduce<YoutubeThumbnail | undefined>(
    (best, t) =>
      !best || (t.width ?? 0) * (t.height ?? 0) > (best.width ?? 0) * (best.height ?? 0) ? t : best,
    undefined
  );
}

const memory = new TtlCache<YoutubeVideoSummary>(10 * 60 * 1000, 200);

// Prisma is loaded lazily so the pure helpers above stay importable in unit tests.
async function db() {
  return (await import("@/lib/prisma")).prisma;
}

async function readStored(videoId: string): Promise<YoutubeVideoSummary | null> {
  const row = await (await db()).video.findUnique({
    where: { url: canonicalYoutubeUrl(videoId) },
    select: { infoJson: true, infoFetchedAt: true },
  });
  if (!row || !isInfoFresh(row.infoFetchedAt, Date.now(), getInfoTtlMs())) return null;
  return parseSummary(row.infoJson);
}

async function store(videoId: string, summary: YoutubeVideoSummary): Promise<void> {
  const url = canonicalYoutubeUrl(videoId);
  const data = {
    title: summary.title || "Unknown",
    infoJson: serializeSummary(summary),
    infoFetchedAt: new Date(),
  };
  await (await db()).video.upsert({ where: { url }, update: data, create: { url, ...data } });
}

/**
 * Metadata for a YouTube video: memory → SQLite → YouTube (innertube + yt-dlp -J).
 * A failing database never blocks the request: it only costs a YouTube call.
 */
export function getVideoSummary(videoId: string): Promise<YoutubeVideoSummary> {
  return memory.get(videoId, async () => {
    const log = getLog("youtube-video-info");

    const useDb = getInfoTtlMs() > 0; // YOUTUBE_INFO_TTL_HOURS=0 → memory cache only

    if (useDb) {
      try {
        const stored = await readStored(videoId);
        if (stored) {
          log.debug({ videoId }, "Video info served from DB cache");
          return stored;
        }
      } catch (err) {
        log.warn({ err, videoId }, "Video info DB read failed — asking YouTube");
      }
    }

    const [basic, ytInfo] = await Promise.all([getBasicInfo(videoId), getYtDlpInfo(videoId)]);
    const summary = buildSummary(basic as unknown as BasicInfoLike, ytInfo);

    if (useDb) {
      await store(videoId, summary).catch((err) =>
        log.warn({ err, videoId }, "Video info DB write failed — non-fatal")
      );
    }
    return summary;
  });
}

/** Clears cached metadata older than the TTL (called by the cleanup cron). */
export async function clearExpiredVideoInfo(now = Date.now()): Promise<number> {
  const { count } = await (await db()).video.updateMany({
    where: {
      // TikTok and Twitch rows have their own TTLs (lib/media-info.ts)
      url: { startsWith: "https://www.youtube.com/" },
      infoFetchedAt: { lt: new Date(now - getInfoTtlMs()) },
    },
    data: { infoJson: null, infoFetchedAt: null },
  });
  return count;
}
