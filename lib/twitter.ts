import type { FormatData } from "@/lib/types";
import { TWITTER_ITAG } from "@/lib/types";

/**
 * X (Twitter) helpers: URL parsing, yt-dlp format selection and error mapping.
 *
 * Everything here works without an X account. X serves public posts to logged-out
 * visitors, but hides protected accounts and most age-restricted posts from them.
 */

const HOST_PATTERN = /^https?:\/\/(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com(?:[/?#]|$)/i;
const POST_PATTERN =
  /^https:\/\/(?:(?:www|m|mobile)\.)?(?:x|twitter)\.com\/(?:i\/web|\w{1,15})\/status\/(\d{1,20})(?:\/(?:video|photo)\/(\d{1,2}))?\/?(?:[?#].*)?$/i;

/** Any link to X, including the ones we can't download (profiles, Spaces, broadcasts…). */
export function isTwitterHost(url: string): boolean {
  return HOST_PATTERN.test(url.trim());
}

/**
 * Canonical URL of a post, or null when the link isn't a post.
 *
 * One post has many URLs (twitter.com / x.com, any username, tracking params), so the
 * canonical one is what goes to yt-dlp and to the file cache.
 *
 * `/video/N` selects the Nth media of the post and is kept. `/video/1` and `/photo/1` are
 * dropped: they are the default anyway, and yt-dlp rejects them on GIF posts.
 */
export function canonicalTwitterUrl(url: string): string | null {
  const match = url.trim().match(POST_PATTERN);
  if (!match) return null;
  const [, id, index] = match;
  const base = `https://x.com/i/status/${id}`;
  return index && Number(index) > 1 ? `${base}/video/${Number(index)}` : base;
}

/**
 * Only yt-dlp's `twitter` extractor may run. Without this, a post that has no video but
 * contains a link makes yt-dlp fetch that link, so anyone could have the server request an
 * arbitrary URL (internal network included) by posting it on X.
 */
const EXTRACTOR = "twitter";

/**
 * Cookies are left out on purpose: with an operator's X session, any visitor could read
 * what that account can see (protected posts included).
 */
export const TWITTER_YTDLP_OPT = {
  useExtractors: EXTRACTOR,
  noPlaylist: true,
  // A post can hold several videos: take the first one unless the URL selects another
  playlistItems: "1",
} as const;

export const TWITTER_YTDLP_ARGS = [
  "--use-extractors",
  EXTRACTOR,
  "--no-playlist",
  "--playlist-items",
  "1",
];

export type TwitterYtDlpFormat = {
  format_id: string;
  url?: string;
  width?: number | null;
  height?: number | null;
  tbr?: number | null;
  vcodec?: string | null;
};

const isHls = (formatId: string): boolean => formatId.startsWith("hls-");

/** Portrait videos are 720x1280: the short side is what people call "720p". */
function resolutionOf(f: TwitterYtDlpFormat): number {
  if (f.width && f.height) return Math.min(f.width, f.height);
  return f.height ?? 0;
}

function isBetter(a: TwitterYtDlpFormat, b: TwitterYtDlpFormat): boolean {
  // Plain MP4 files already contain the audio; HLS needs a second stream and a merge
  if (isHls(a.format_id) !== isHls(b.format_id)) return !isHls(a.format_id);
  return (a.tbr ?? 0) > (b.tbr ?? 0);
}

/** One entry per resolution, best first. */
export function buildTwitterFormats(formats: TwitterYtDlpFormat[]): FormatData[] {
  const best = new Map<number, TwitterYtDlpFormat>();
  for (const f of formats) {
    if (f.vcodec === "none" || !isTwitterFormatId(f.format_id)) continue;
    const resolution = resolutionOf(f);
    const current = best.get(resolution);
    if (!current || isBetter(f, current)) best.set(resolution, f);
  }

  return [...best.entries()]
    .sort(([a], [b]) => b - a)
    .map(([resolution, f], i) => ({
      itag: TWITTER_ITAG.VIDEO_BASE + i,
      // GIFs come as a single file with no announced resolution
      qualityLabel: resolution > 0 ? `${resolution}p` : "Original",
      formatId: f.format_id,
    }));
}

/** X converts GIFs to silent MP4 files, served from /tweet_video/. */
export function isTwitterGif(formats: TwitterYtDlpFormat[]): boolean {
  return formats.length > 0 && formats.every((f) => f.url?.includes("/tweet_video/"));
}

/** Allowlist for a format id coming from the client, e.g. "http-2176", "hls-1523". */
export function isTwitterFormatId(formatId: string): boolean {
  return /^(?:http|hls)[A-Za-z0-9_.-]{0,60}$/.test(formatId);
}

/** yt-dlp `-f` value. HLS video streams have no sound, so the audio stream is added. */
export function twitterFormatSelector(formatId: string): string {
  return isHls(formatId) ? `${formatId}+bestaudio/${formatId}` : formatId;
}

export type TwitterErrorCode =
  "TWITTER_LOGIN_REQUIRED" | "TWITTER_NO_VIDEO" | "TWITTER_UNAVAILABLE" | "TWITTER_FETCH_FAILED";

/** Maps yt-dlp's error output to a code the UI can translate. */
export function classifyTwitterError(message: string): TwitterErrorCode {
  if (/requires authentication|not authorized|log ?in|age-restricted/i.test(message)) {
    return "TWITTER_LOGIN_REQUIRED";
  }
  if (/no video could be found|is not a video|no suitable extractor/i.test(message)) {
    return "TWITTER_NO_VIDEO";
  }
  if (
    /twitter api says|tweet is unavailable|(?:video|media) #\d+ is unavailable|suspended|empty json/i.test(
      message
    )
  ) {
    return "TWITTER_UNAVAILABLE";
  }
  return "TWITTER_FETCH_FAILED";
}
