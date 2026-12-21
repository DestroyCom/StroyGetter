import { getInnertube } from "@/lib/innertube";
import { selectYtDlpPath } from "@/lib/serverUtils";
import { getBgutilOpt } from "@/lib/ytdlp-bgutil";
import { getCookiesOpt } from "@/lib/ytdlp-cookies";

/**
 * Short-lived, in-memory cache for YouTube metadata.
 *
 * A single user flow hits YouTube several times for the same video: the /fetch
 * page loads info + formats, then the download route needs them again. Each
 * `yt-dlp -J` is a full extraction (several seconds + requests from the server
 * IP), so we keep the results for a few minutes and dedupe concurrent calls.
 *
 * Signed stream URLs inside the yt-dlp JSON stay valid for hours, so a 10 min
 * TTL is safe.
 */

const TTL_MS = 10 * 60 * 1000;
/** yt-dlp JSON can weigh several hundred KB (captions URLs) — keep the cache bounded. */
const MAX_ENTRIES = 50;

type Entry<T> = { expiresAt: number; value: Promise<T> };

export class TtlCache<T> {
  private readonly store = new Map<string, Entry<T>>();

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number,
    private readonly now: () => number = Date.now
  ) {}

  /**
   * Returns the cached promise for `key`, or calls `load` once and shares its
   * promise with concurrent callers. Rejected loads are evicted so the next
   * call retries.
   */
  get(key: string, load: () => Promise<T>): Promise<T> {
    const t = this.now();
    const hit = this.store.get(key);
    if (hit && hit.expiresAt > t) return hit.value;
    if (hit) this.store.delete(key);

    const value = load();
    this.store.set(key, { expiresAt: t + this.ttlMs, value });
    value.catch(() => {
      if (this.store.get(key)?.value === value) this.store.delete(key);
    });

    // Map keeps insertion order: drop expired entries, then the oldest ones.
    for (const [k, e] of this.store) {
      if (this.store.size <= this.maxEntries && e.expiresAt > t) break;
      if (e.expiresAt <= t || this.store.size > this.maxEntries) this.store.delete(k);
    }
    return value;
  }

  get size(): number {
    return this.store.size;
  }
}

export function canonicalYoutubeUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`;
}

/** Raw `yt-dlp -J` output — callers pick the fields they need. */
export type YtDlpInfoJson = Record<string, unknown>;

const ytDlpInfoCache = new TtlCache<YtDlpInfoJson>(TTL_MS, MAX_ENTRIES);

/** One `yt-dlp -J` per video per TTL, shared by the fetch page and every route. */
export function getYtDlpInfo(videoId: string): Promise<YtDlpInfoJson> {
  return ytDlpInfoCache.get(videoId, async () => {
    const ytdl = selectYtDlpPath();
    const info = await ytdl(canonicalYoutubeUrl(videoId), {
      dumpJson: true,
      noWarnings: true,
      noCheckCertificates: true,
      noPlaylist: true,
      format: "bestvideo*+bestaudio*/best*",
      addHeader: ["referer:youtube.com", "user-agent:googlebot"],
      ...getCookiesOpt(),
      ...getBgutilOpt(),
    });
    return info as unknown as YtDlpInfoJson;
  });
}

type BasicInfo = Awaited<ReturnType<Awaited<ReturnType<typeof getInnertube>>["getBasicInfo"]>>;

const basicInfoCache = new TtlCache<BasicInfo>(TTL_MS, MAX_ENTRIES);

export function getBasicInfo(videoId: string): Promise<BasicInfo> {
  return basicInfoCache.get(videoId, async () => (await getInnertube()).getBasicInfo(videoId));
}
