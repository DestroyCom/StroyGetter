import { canonicalTwitterUrl } from "@/lib/twitter";
import type { PostItem, TwitterPostData } from "@/lib/types";
import { TtlCache } from "@/lib/youtube-info-cache";

/**
 * Photos of X posts. yt-dlp only knows about videos, so the media list comes from the
 * public endpoint behind X's embedded posts. It needs no account, and like the rest of X
 * it hides protected and age-restricted posts.
 */

const ENDPOINT = "https://cdn.syndication.twimg.com/tweet-result";
const TIMEOUT_MS = 10_000;

type SyndicationMedia = {
  type?: string;
  media_url_https?: string;
  video_info?: { variants?: { url?: string }[] };
};

/** The parts of the endpoint's answer we rely on. */
export type SyndicationPost = {
  text?: string;
  user?: { name?: string };
  mediaDetails?: SyndicationMedia[];
};

/** Same formula as X's embed script. */
export function syndicationToken(id: string): string {
  return ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
}

// ── Files on X's CDN ──────────────────────────────────────────────────────────

const PHOTO_URL = /^https:\/\/pbs\.twimg\.com\/media\/([\w-]+)\.(jpg|png|webp)$/;
const GIF_URL = /^https:\/\/video\.twimg\.com\/tweet_video\/[\w-]+\.mp4$/;

export type TwitterFile = {
  /** Addresses of the same file, best first. */
  urls: string[];
  ext: string;
  contentType: string;
};

/** Null for anything but a photo or a GIF of a post: the download route is not an open proxy. */
export function parseTwitterFile(url: string): TwitterFile | null {
  const photo = PHOTO_URL.exec(url);
  if (photo) {
    const [, id, ext] = photo;
    const sized = (name: string) => `https://pbs.twimg.com/media/${id}?format=${ext}&name=${name}`;
    return {
      // "orig" is the uploaded size. X does not have it for every photo.
      urls: [sized("orig"), sized("large")],
      ext,
      contentType: `image/${ext === "jpg" ? "jpeg" : ext}`,
    };
  }
  return GIF_URL.test(url) ? { urls: [url], ext: "mp4", contentType: "video/mp4" } : null;
}

const fileRoute = (url: string, index: number) =>
  `/api/download/twitter-media?${new URLSearchParams({ url, index: String(index) })}`;

// ── Post → items ──────────────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">" };

/** Post text without the t.co links X appends for its media. */
function cleanText(text = ""): string {
  return text
    .replace(/https:\/\/t\.co\/\w+/g, "")
    .replace(/&(?:amp|lt|gt);/g, (entity) => ENTITIES[entity])
    .replace(/\s+/g, " ")
    .trim();
}

function toItem(
  media: SyndicationMedia,
  index: number,
  postUrl: string,
  title: string
): PostItem | null {
  const cover = media.media_url_https ?? "";
  if (media.type === "photo") {
    if (!parseTwitterFile(cover)) return null;
    return {
      kind: "photo",
      previewUrl: cover.replace(/\.(\w+)$/, "?format=$1&name=medium"),
      downloadUrl: fileRoute(cover, index),
    };
  }
  if (media.type === "animated_gif") {
    // yt-dlp refuses `/video/N` links on GIFs, and the file needs no processing anyway
    const file = media.video_info?.variants?.find((v) => v.url && parseTwitterFile(v.url))?.url;
    if (!file) return null;
    return { kind: "video", previewUrl: cover, downloadUrl: `${fileRoute(file, index)}&prepare=1` };
  }
  if (media.type === "video") {
    const params = new URLSearchParams({
      url: `${postUrl}/video/${index}`,
      quality: "best",
      title,
      prepare: "1",
    });
    return {
      kind: "video",
      previewUrl: cover,
      downloadUrl: `/api/download/twitter-video?${params}`,
    };
  }
  return null;
}

/** Null when the post has no photo: videos alone get the quality and MP3 picker. */
export function parseTwitterPost(post: SyndicationPost, postUrl: string): TwitterPostData | null {
  const text = cleanText(post.text);
  const author = post.user?.name ?? "";
  const items = (post.mediaDetails ?? [])
    .map((media, i) => toItem(media, i + 1, postUrl, text || author))
    .filter((item): item is PostItem => item !== null);
  if (!items.some((item) => item.kind === "photo")) return null;

  return {
    type: "twitter-post",
    items,
    video_details: { title: text, author, thumbnail: items[0].previewUrl },
  };
}

const cache = new TtlCache<TwitterPostData | null>(10 * 60 * 1000, 200);

/**
 * The photos of a post, with its videos if it mixes both. Null when it has no photo, or
 * when the link points at one of its videos. Throws when X does not answer.
 */
export async function getTwitterPost(url: string): Promise<TwitterPostData | null> {
  const postUrl = canonicalTwitterUrl(url);
  if (!postUrl || postUrl.includes("/video/")) return null;

  return cache.get(postUrl, async () => {
    const id = postUrl.slice(postUrl.lastIndexOf("/") + 1);
    const params = new URLSearchParams({ id, token: syndicationToken(id) });
    const res = await fetch(`${ENDPOINT}?${params}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`X embed endpoint answered ${res.status}`);
    return parseTwitterPost((await res.json()) as SyndicationPost, postUrl);
  });
}
