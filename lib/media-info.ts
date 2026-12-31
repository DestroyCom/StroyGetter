import { intEnv } from "@/lib/env";
import { classifyMediaError, MediaError } from "@/lib/media-errors";
import type { MediaRef, MediaSource } from "@/lib/media-ref";
import { getLog } from "@/lib/request-context";
import { selectYtDlpPath } from "@/lib/serverUtils";
import {
  buildTwitterFormats,
  isTwitterGif,
  TWITTER_YTDLP_OPT,
  type TwitterYtDlpFormat,
} from "@/lib/twitter";
import { type FormatData, TWITCH_ITAG } from "@/lib/types";
import { TtlCache } from "@/lib/youtube-info-cache";
import { getCookiesOpt } from "@/lib/ytdlp-cookies";

/**
 * TikTok / Twitch / X metadata, cached like YouTube's (lib/youtube-video-info.ts): in memory
 * for 10 min, then in `Video.infoJson` for `<SOURCE>_INFO_TTL_HOURS`. A known post costs
 * no request to the source. Stream URLs expire, so they are not stored.
 */
export type MediaInfo = {
  title: string;
  author: string;
  /** seconds */
  duration: number;
  thumbnail: string;
  /** Twitch and X: TikTok formats are a fixed list. */
  formats: FormatData[];
  /** X only: false for GIFs, which are silent videos. */
  hasAudio?: boolean;
};

type YtDlpFormat = TwitterYtDlpFormat & { fps?: number };

type YtDlpDump = {
  title?: string;
  uploader?: string;
  duration?: number;
  thumbnail?: string;
  formats?: YtDlpFormat[];
  webpage_url?: string;
  playlist_index?: number | null;
};

const EXTRACT_TIMEOUT_MS = 60_000;
const DEFAULT_TTL_HOURS = 24;
const INFO_VERSION = 1;

/** Found in every `MediaRef.key` of the source, unresolved short links included. */
const KEY_DOMAIN: Record<MediaSource, string> = {
  tiktok: "tiktok.com/",
  twitch: "twitch.tv/",
  twitter: "https://x.com/",
};

export function getMediaInfoTtlMs(source: MediaSource): number {
  return intEnv(`${source.toUpperCase()}_INFO_TTL_HOURS`, DEFAULT_TTL_HOURS) * 3600 * 1000;
}

/**
 * Clips can also come in a portrait version, which yt-dlp lists first at equal height.
 * Landscape goes first: the first entry is the one the UI selects.
 */
export function extractTwitchFormats(formats: YtDlpFormat[] = []): FormatData[] {
  const isPortrait = (f: YtDlpFormat) => f.format_id.startsWith("portrait");
  return formats
    .filter((f) => f.height != null && f.vcodec !== "none")
    .sort(
      (a, b) =>
        Number(isPortrait(a)) - Number(isPortrait(b)) ||
        (b.height ?? 0) - (a.height ?? 0) ||
        (b.fps ?? 0) - (a.fps ?? 0)
    )
    .map((f, i) => {
      const fps = Math.round(f.fps ?? 0);
      return {
        itag: TWITCH_ITAG.VIDEO_BASE + i,
        qualityLabel: `${f.height}p${fps > 30 ? ` ${fps}fps` : ""}${isPortrait(f) ? " (portrait)" : ""}`,
        formatId: f.format_id,
      };
    });
}

const FORMAT_LISTS: Record<MediaSource, (formats: YtDlpFormat[]) => FormatData[]> = {
  tiktok: () => [],
  twitch: extractTwitchFormats,
  twitter: buildTwitterFormats,
};

/** yt-dlp numbers the videos of an X post that holds several ("My post #2"). */
function titleOf(source: MediaSource, dump: YtDlpDump): string {
  const title = dump.title ?? "Unknown title";
  const isNumbered =
    source === "twitter" &&
    (dump.playlist_index != null || /\/video\/\d+$/.test(dump.webpage_url ?? ""));
  return isNumbered ? title.replace(/ #\d+$/, "") : title;
}

export function buildMediaInfo(source: MediaSource, dump: YtDlpDump): MediaInfo {
  return {
    title: titleOf(source, dump),
    author: dump.uploader ?? "",
    duration: Math.round(dump.duration ?? 0),
    thumbnail: dump.thumbnail ?? "",
    formats: FORMAT_LISTS[source](dump.formats ?? []),
    ...(source === "twitter" && { hasAudio: !isTwitterGif(dump.formats ?? []) }),
  };
}

/** TikTok signs its thumbnails: `x-expires` is a Unix time in seconds. */
export function thumbnailExpiresAt(thumbnail: string): number {
  const expires = /[?&]x-expires=(\d+)/.exec(thumbnail)?.[1];
  return expires ? Number(expires) * 1000 : Infinity;
}

export function serializeMediaInfo(info: MediaInfo): string {
  return JSON.stringify({ v: INFO_VERSION, ...info });
}

/** Null for a corrupt row, another schema version, or a thumbnail that no longer loads. */
export function parseMediaInfo(json: string | null, now = Date.now()): MediaInfo | null {
  if (!json) return null;
  try {
    const { v, ...info } = JSON.parse(json) as MediaInfo & { v: number };
    if (v !== INFO_VERSION || !Array.isArray(info.formats)) return null;
    return thumbnailExpiresAt(info.thumbnail) <= now ? null : info;
  } catch {
    return null;
  }
}

// Loaded lazily so the pure helpers above stay importable in unit tests.
async function db() {
  return (await import("@/lib/prisma")).prisma;
}

async function readStored(ref: MediaRef): Promise<MediaInfo | null> {
  const row = await (await db()).video.findUnique({
    where: { url: ref.key },
    select: { infoJson: true, infoFetchedAt: true },
  });
  const age = row?.infoFetchedAt ? Date.now() - row.infoFetchedAt.getTime() : Infinity;
  return row && age < getMediaInfoTtlMs(ref.source) ? parseMediaInfo(row.infoJson) : null;
}

async function store(ref: MediaRef, info: MediaInfo): Promise<void> {
  const data = {
    title: info.title,
    infoJson: serializeMediaInfo(info),
    infoFetchedAt: new Date(),
  };
  await (await db()).video.upsert({
    where: { url: ref.key },
    update: data,
    create: { url: ref.key, ...data },
  });
}

async function extract(ref: MediaRef): Promise<MediaInfo> {
  try {
    const dump = await selectYtDlpPath()(
      ref.url,
      {
        dumpJson: true,
        noCheckCertificates: true,
        noPlaylist: true,
        // No cookies on X, see TWITTER_YTDLP_OPT
        ...(ref.source === "twitter" ? TWITTER_YTDLP_OPT : getCookiesOpt()),
      },
      { timeout: EXTRACT_TIMEOUT_MS, killSignal: "SIGKILL" }
    );
    const info = buildMediaInfo(ref.source, dump as YtDlpDump);
    // Thrown rather than returned, so an empty list is never cached
    if (ref.source !== "tiktok" && !info.formats.length) throw new Error("No video formats found");
    return info;
  } catch (err) {
    const stderr = (err as { stderr?: unknown }).stderr;
    const code = typeof stderr === "string" ? classifyMediaError(stderr) : null;
    throw code ? new MediaError(code) : err;
  }
}

const memory = new TtlCache<MediaInfo>(10 * 60 * 1000, 200, Date.now, (info) =>
  thumbnailExpiresAt(info.thumbnail)
);

/** Memory → SQLite → yt-dlp. A failing database only costs a request to the source. */
export function getMediaInfo(ref: MediaRef): Promise<MediaInfo> {
  return memory.get(ref.key, async () => {
    const log = getLog("media-info");
    const useDb = getMediaInfoTtlMs(ref.source) > 0; // 0 = memory cache only

    if (useDb) {
      try {
        const stored = await readStored(ref);
        if (stored) {
          log.debug({ key: ref.key }, "Media info served from DB cache");
          return stored;
        }
      } catch (err) {
        log.warn({ err, key: ref.key }, "Media info DB read failed — asking the source");
      }
    }

    const info = await extract(ref);
    if (useDb) {
      await store(ref, info).catch((err) =>
        log.warn({ err, key: ref.key }, "Media info DB write failed — non-fatal")
      );
    }
    return info;
  });
}

/** Clears metadata older than each source's TTL (called by the cleanup cron). */
export async function clearExpiredMediaInfo(now = Date.now()): Promise<number> {
  const prisma = await db();
  let cleared = 0;
  for (const source of Object.keys(KEY_DOMAIN) as MediaSource[]) {
    const { count } = await prisma.video.updateMany({
      where: {
        url: { contains: KEY_DOMAIN[source] },
        infoFetchedAt: { lt: new Date(now - getMediaInfoTtlMs(source)) },
      },
      data: { infoJson: null, infoFetchedAt: null },
    });
    cleared += count;
  }
  return cleared;
}
