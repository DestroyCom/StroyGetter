/** First path segments that are SoundCloud pages, not user profiles. */
const RESERVED_ROOTS = new Set([
  "charts",
  "discover",
  "feed",
  "jobs",
  "pages",
  "player",
  "search",
  "stations",
  "stream",
  "tags",
  "upload",
  "you",
]);

/** Second path segments that list several tracks (`/user/sets/…`, `/user/likes`…). */
const PROFILE_TABS = new Set([
  "albums",
  "comments",
  "followers",
  "following",
  "likes",
  "popular-tracks",
  "reposts",
  "sets",
  "spotlight",
  "tracks",
]);

const TRACK_HOSTS = new Set(["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"]);
/** Links made by the mobile app's share sheet. yt-dlp follows their redirect. */
const SHORT_HOST = "on.soundcloud.com";

const SLUG = /^[\w-]+$/;
/** Private tracks are shared with a secret token: /user/track/s-XXXX */
const SECRET_TOKEN = /^s-[\w-]+$/;

function parseSoundcloudUrl(input: string): URL | null {
  try {
    const url = new URL(input.trim());
    if (url.protocol !== "https:") return null;
    return TRACK_HOSTS.has(url.hostname) || url.hostname === SHORT_HOST ? url : null;
  } catch {
    return null;
  }
}

/** True for any soundcloud.com page: tracks, but also playlists, profiles… */
export function isSoundcloudUrl(input: string): boolean {
  return parseSoundcloudUrl(input) !== null;
}

/**
 * Returns the canonical URL of a single track (or of a short share link), without
 * tracking params, or null when the URL is not a track (playlist, profile, search…).
 */
export function normalizeSoundcloudTrackUrl(input: string): string | null {
  const url = parseSoundcloudUrl(input);
  if (!url) return null;
  const parts = url.pathname.split("/").filter(Boolean);

  if (url.hostname === SHORT_HOST) {
    return parts.length === 1 && SLUG.test(parts[0]) ? `https://${SHORT_HOST}/${parts[0]}` : null;
  }

  const [user, track, token] = parts;
  if (parts.length < 2 || parts.length > 3) return null;
  if (!SLUG.test(user) || !SLUG.test(track)) return null;
  if (RESERVED_ROOTS.has(user) || PROFILE_TABS.has(track)) return null;
  if (token !== undefined && !SECRET_TOKEN.test(token)) return null;
  return `https://soundcloud.com/${parts.join("/")}`;
}
