import { MediaError } from "@/lib/media-errors";
import { tiktok_validate, twitch_validate } from "@/lib/serverUtils";
import { canonicalTwitterUrl } from "@/lib/twitter";
import { TtlCache } from "@/lib/youtube-info-cache";

/** Sources that go through the shared pipeline (YouTube has its own). */
export type MediaSource = "tiktok" | "twitch" | "twitter";

/**
 * One post, whatever link the user pasted. The same TikTok or clip is shared under many
 * URLs (tracking params, short links, channel or clips.twitch.tv form): caches are keyed
 * by `key`, so they all hit the same entry.
 */
export type MediaRef = {
  source: MediaSource;
  /** Safe in a file name. */
  id: string;
  /** Stable URL built from the ID only: `Video.url` in the DB, and every cache key. */
  key: string;
  /** URL given to yt-dlp / gallery-dl. */
  url: string;
  kind: "video" | "photo";
  /** "@user" when the link carries it (TikTok). */
  handle: string | null;
};

const TIKTOK_POST = /^https:\/\/(?:www\.|m\.)?tiktok\.com\/@([\w.-]*)\/(video|photo)\/(\d+)/;

function parseTiktokPostUrl(url: string): MediaRef | null {
  const m = TIKTOK_POST.exec(url.trim());
  if (!m) return null;
  const [, user, kind, id] = m;
  return {
    source: "tiktok",
    id,
    key: `https://www.tiktok.com/@_/${kind}/${id}`,
    url: `https://www.tiktok.com/@${user || "_"}/${kind}/${id}`,
    kind: kind as "video" | "photo",
    handle: user && user !== "_" ? `@${user}` : null,
  };
}

const MAX_REDIRECTS = 5;
const REDIRECT_TIMEOUT_MS = 5000;

/** Follows a short link hop by hop, without leaving tiktok.com, until it names a post. */
async function followShortLink(shortUrl: string): Promise<MediaRef> {
  const signal = AbortSignal.timeout(REDIRECT_TIMEOUT_MS);
  let current = shortUrl;
  for (let hop = 0; hop < MAX_REDIRECTS; hop++) {
    const res = await fetch(current, { method: "HEAD", redirect: "manual", signal });
    const location = res.headers.get("location");
    if (!location) break;
    const next = new URL(location, current);
    if (next.protocol !== "https:" || !/(^|\.)tiktok\.com$/.test(next.hostname)) break;
    const ref = parseTiktokPostUrl(next.href);
    if (ref) return ref;
    // TikTok sends dead share links to its home page
    if (next.pathname === "/") throw new MediaError("MEDIA_UNAVAILABLE");
    current = next.href;
  }
  throw new Error("Short link does not lead to a TikTok post");
}

// A short link always leads to the same post. Failures are not cached.
const shortLinks = new TtlCache<MediaRef>(24 * 60 * 60 * 1000, 500);

/**
 * Null when `url` is not a TikTok post or share link. Throws `MediaError` for a share link
 * that no longer leads to a post.
 */
export async function resolveTiktokRef(url: string): Promise<MediaRef | null> {
  const trimmed = url.trim();
  if (!tiktok_validate(trimmed)) return null;
  const direct = parseTiktokPostUrl(trimmed);
  if (direct) return direct;

  const key = trimmed.replace(/\/+$/, "");
  try {
    return await shortLinks.get(key, () => followShortLink(trimmed));
  } catch (err) {
    if (err instanceof MediaError) throw err;
    // yt-dlp follows short links itself: carry on as a video, keyed by the short link
    return {
      source: "tiktok",
      id: `short_${key.slice(key.lastIndexOf("/") + 1)}`,
      key,
      url: trimmed,
      kind: "video",
      handle: null,
    };
  }
}

/** Null when `url` is not a Twitch clip. */
export function resolveTwitchRef(url: string): MediaRef | null {
  const trimmed = url.trim();
  if (!twitch_validate(trimmed)) return null;
  const { pathname, searchParams } = new URL(trimmed);
  const parts = pathname.split("/").filter(Boolean);
  // twitch.tv/<channel>/clip/<slug>, clips.twitch.tv/<slug> or clips.twitch.tv/embed?clip=<slug>
  const slug =
    parts[0] === "embed" ? searchParams.get("clip") : parts[1] === "clip" ? parts[2] : parts[0];
  if (!slug || !/^[\w-]{1,150}$/.test(slug)) return null;
  const clipUrl = `https://clips.twitch.tv/${slug}`;
  return { source: "twitch", id: slug, key: clipUrl, url: clipUrl, kind: "video", handle: null };
}

/** Null when `url` is not a post on X (Twitter). */
export function resolveTwitterRef(url: string): MediaRef | null {
  const postUrl = canonicalTwitterUrl(url);
  if (!postUrl) return null;
  // ".../status/<id>" or ".../status/<id>/video/<n>": each video of a post is its own entry
  const id = postUrl.split("/status/")[1].replace("/video/", "_");
  return { source: "twitter", id, key: postUrl, url: postUrl, kind: "video", handle: null };
}
