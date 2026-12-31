"use server";

import { getInnertube } from "@/lib/innertube";
import { detectSource, instagram_is_unsupported, twitch_is_vod } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import { isSoundcloudUrl, normalizeSoundcloudTrackUrl } from "@/lib/soundcloud-url";
import { canonicalTwitterUrl, isTwitterHost } from "@/lib/twitter";

export type ResolveErrorCode =
  | "EMPTY_QUERY"
  | "NOT_FOUND"
  | "YOUTUBE_DISABLED"
  | "TIKTOK_DISABLED"
  | "TWITCH_DISABLED"
  | "TWITCH_VOD_DISABLED"
  | "INSTAGRAM_DISABLED"
  | "SOUNDCLOUD_DISABLED"
  | "SOUNDCLOUD_NOT_TRACK"
  | "TWITTER_DISABLED"
  | "TWITTER_UNSUPPORTED_URL";

type ResolveResult = { url: string } | { error: ResolveErrorCode };

/**
 * Resolves a raw user input to a canonical video URL.
 * - Valid YouTube URL → returned as-is
 * - Valid TikTok / Twitch / Instagram URL → returned as-is
 * - X (Twitter) post   → canonical x.com URL, without tracking params
 * - SoundCloud track  → canonical track URL (playlists and profiles are refused)
 * - Anything else    → treated as a YouTube search query via innertube
 *
 * Expected failures are returned, not thrown: in production, Next.js replaces the message
 * of errors thrown by server actions, so the client could not tell them apart.
 */
export const resolveVideoUrl = async (query: string): Promise<ResolveResult> => {
  const trimmed = query.trim();
  if (!trimmed) return { error: "EMPTY_QUERY" };

  const source = detectSource(trimmed);
  if (source === "youtube") {
    if (!siteConfig.enableYoutube) return { error: "YOUTUBE_DISABLED" };
    return { url: trimmed };
  }
  if (source === "tiktok") {
    if (!siteConfig.enableTiktok) return { error: "TIKTOK_DISABLED" };
    return { url: trimmed };
  }
  if (source === "twitch") {
    if (!siteConfig.enableTwitch) return { error: "TWITCH_DISABLED" };
    return { url: trimmed };
  }

  if (source === "instagram") {
    if (!siteConfig.enableInstagram) return { error: "INSTAGRAM_DISABLED" };
    return { url: trimmed };
  }
  // Profiles, stories…: /fetch explains why, instead of a YouTube search for the URL
  if (instagram_is_unsupported(trimmed)) return { url: trimmed };

  if (isSoundcloudUrl(trimmed)) {
    if (!siteConfig.enableSoundcloud) return { error: "SOUNDCLOUD_DISABLED" };
    const trackUrl = normalizeSoundcloudTrackUrl(trimmed);
    if (!trackUrl) return { error: "SOUNDCLOUD_NOT_TRACK" };
    return { url: trackUrl };
  }

  if (isTwitterHost(trimmed)) {
    if (!siteConfig.enableTwitter) return { error: "TWITTER_DISABLED" };
    // A profile, a Space…: searching YouTube for that link would return an unrelated video
    const postUrl = canonicalTwitterUrl(trimmed);
    if (!postUrl) return { error: "TWITTER_UNSUPPORTED_URL" };
    return { url: postUrl };
  }

  if (twitch_is_vod(trimmed)) return { error: "TWITCH_VOD_DISABLED" };

  // Fall back to YouTube search
  if (!siteConfig.enableYoutube) return { error: "YOUTUBE_DISABLED" };

  const innertube = await getInnertube();
  const results = await innertube.search(trimmed, { type: "video" });

  const firstVideo = results.results?.find((r) => r.type === "Video") as { id: string } | undefined;

  if (!firstVideo?.id) {
    return { error: "NOT_FOUND" };
  }

  return { url: `https://www.youtube.com/watch?v=${firstVideo.id}` };
};
