import { createHmac, randomBytes } from "node:crypto";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import type { InstagramItem, InstagramPostData } from "@/lib/types";

/**
 * Pure helpers around Instagram posts: yt-dlp JSON → post data, image proxy URLs and
 * error classification. Network access lives in lib/instagram-client.ts.
 */

export type InstagramErrorCode =
  /** Instagram refuses the server (rate limit / login wall). */
  | "INSTAGRAM_BLOCKED"
  /** Our own hourly limit is reached. */
  | "INSTAGRAM_BUSY"
  /** Private, deleted, age-restricted: this post needs an account. */
  | "INSTAGRAM_UNAVAILABLE";

export class InstagramError extends Error {
  constructor(readonly code: InstagramErrorCode) {
    super(code);
    this.name = "InstagramError";
  }
}

/** Maps yt-dlp's stderr to an error code; null when the failure is not Instagram-specific. */
export function classifyInstagramError(text: string): InstagramErrorCode | null {
  if (
    /exceeded the rate-limit|redirected to the login page|HTTP Error (?:401|403|429)|LSD token/i.test(
      text
    )
  ) {
    return "INSTAGRAM_BLOCKED";
  }
  if (
    /empty media response|registered users who follow|restricted video|log ?in|HTTP Error 404/i.test(
      text
    )
  ) {
    return "INSTAGRAM_UNAVAILABLE";
  }
  return null;
}

type Thumbnail = { url?: string; width?: number; height?: number };

/** The parts of a `yt-dlp -J` entry we rely on. */
export type InstagramEntry = {
  _type?: string;
  /** Short code of the post, as in its URL. */
  id?: string;
  title?: string;
  description?: string | null;
  /** Username. */
  channel?: string;
  uploader?: string;
  duration?: number | null;
  thumbnails?: Thumbnail[];
  formats?: { acodec?: string | null; vcodec?: string | null }[];
  entries?: InstagramEntry[];
};

/** Single posts have no `entries`: treat them as a carousel of one. */
export function getInstagramEntries(dump: InstagramEntry): InstagramEntry[] {
  return dump._type === "playlist" ? (dump.entries ?? []) : [dump];
}

const PREVIEW_MIN_WIDTH = 640;

function parseItem(entry: InstagramEntry, index: number): InstagramItem | null {
  const images = (entry.thumbnails ?? [])
    .filter((t): t is Thumbnail & { url: string } => !!t.url && isInstagramCdnUrl(t.url))
    .sort((a, b) => (a.width ?? 0) - (b.width ?? 0));
  const full = images.at(-1);
  const preview = images.find((t) => (t.width ?? 0) >= PREVIEW_MIN_WIDTH) ?? full;
  const isVideo = (entry.formats?.length ?? 0) > 0;
  if (!isVideo && !full) return null;

  return {
    index,
    kind: isVideo ? "video" : "photo",
    imageUrl: full ? instagramImageProxyUrl(full.url, index) : "",
    previewUrl: preview ? instagramImageProxyUrl(preview.url, index, true) : "",
    duration: isVideo ? (entry.duration ?? 0) : 0,
    // Codecs are often unknown (undefined): only an explicit "none" means silent.
    hasAudio: isVideo && (entry.formats ?? []).some((f) => f.acodec !== "none"),
  };
}

/** First caption line, else yt-dlp's generic "Video by <user>". */
function postTitle(dump: InstagramEntry): string {
  const caption = dump.description
    ?.split("\n")
    .map((l) => l.trim())
    .find(Boolean);
  return (caption ?? dump.title ?? "Instagram").slice(0, 120);
}

/** "@handle-title-id", without the parts that are unknown. */
function postFileName(dump: InstagramEntry): string {
  const parts = [
    dump.channel && `@${dump.channel}`,
    // Without a caption, yt-dlp's title only repeats the username
    dump.description && sanitizeDownloadTitle(postTitle(dump)),
    dump.id,
  ];
  return parts.filter(Boolean).join("-") || "Instagram";
}

export function parseInstagramPost(dump: InstagramEntry): InstagramPostData {
  // `index` stays the 1-based position in the post, even if an entry is unusable.
  const items = getInstagramEntries(dump)
    .map((entry, i) => parseItem(entry, i + 1))
    .filter((item): item is InstagramItem => item !== null);
  if (items.length === 0) throw new InstagramError("INSTAGRAM_UNAVAILABLE");

  return {
    type: "instagram",
    fileName: postFileName(dump),
    items,
    video_details: {
      title: postTitle(dump),
      author: dump.channel ?? dump.uploader ?? "",
      thumbnail: items[0].previewUrl,
    },
  };
}

// ── Image proxy ───────────────────────────────────────────────────────────────

const CDN_SUFFIXES = [".cdninstagram.com", ".fbcdn.net"];

export function isInstagramCdnUrl(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === "https:" && CDN_SUFFIXES.some((s) => hostname.endsWith(s));
  } catch {
    return false;
  }
}

/**
 * Instagram's CDN sends `Cross-Origin-Resource-Policy: same-origin`, so a browser refuses
 * to show its images on our pages: they go through /api/download/instagram-image.
 * URLs are signed so the route only serves images of posts we looked up. The key lives as
 * long as the process, which is fine for links that expire on Instagram's side anyway.
 * Kept on globalThis: Next.js can load this module once per bundle (page action / route).
 */
const store = globalThis as typeof globalThis & { __instagramImageKey?: Buffer };
store.__instagramImageKey ??= randomBytes(32);
const signingKey = store.__instagramImageKey;

function sign(url: string): string {
  return createHmac("sha256", signingKey).update(url).digest("base64url");
}

export function isSignedInstagramImage(url: string, signature: string | null): boolean {
  return isInstagramCdnUrl(url) && signature === sign(url);
}

function instagramImageProxyUrl(url: string, index: number, inline = false): string {
  const params = new URLSearchParams({ url, sig: sign(url), index: String(index) });
  if (inline) params.set("inline", "1");
  return `/api/download/instagram-image?${params}`;
}
