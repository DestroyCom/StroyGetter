import { beforeEach, describe, expect, it, vi } from "vitest";

const { siteConfig } = vi.hoisted(() => ({
  siteConfig: {
    enableYoutube: true,
    enableTiktok: true,
    enableTwitch: true,
    enableInstagram: true,
    enableSoundcloud: true,
    enableTwitter: true,
  },
}));
vi.mock("@/lib/site-config", () => ({ siteConfig }));

const search = vi.fn();
vi.mock("@/lib/innertube", () => ({ getInnertube: async () => ({ search }) }));

import { resolveVideoUrl } from "@/functions/resolveVideoUrl";

describe("resolveVideoUrl", () => {
  beforeEach(() => search.mockReset());

  it.each(["", "   ", "\n\t"])("rejects an empty query (%j) without searching", async (query) => {
    await expect(resolveVideoUrl(query)).resolves.toEqual({ error: "EMPTY_QUERY" });
    expect(search).not.toHaveBeenCalled();
  });

  it("returns the canonical URL of an X post", async () => {
    await expect(resolveVideoUrl("https://twitter.com/user/status/123?s=20&t=a")).resolves.toEqual({
      url: "https://x.com/i/status/123",
    });
  });

  it("does not search YouTube for an X link that is not a post", async () => {
    await expect(resolveVideoUrl("https://x.com/user")).resolves.toEqual({
      error: "TWITTER_UNSUPPORTED_URL",
    });
    expect(search).not.toHaveBeenCalled();
  });

  it("searches YouTube with the trimmed text", async () => {
    search.mockResolvedValue({ results: [{ type: "Video", id: "Ub9q-lvoZHs" }] });
    await expect(resolveVideoUrl("  some song ")).resolves.toEqual({
      url: "https://www.youtube.com/watch?v=Ub9q-lvoZHs",
    });
    expect(search).toHaveBeenCalledWith("some song", { type: "video" });
  });

  it("returns the canonical SoundCloud track URL, without tracking params", async () => {
    await expect(resolveVideoUrl("https://soundcloud.com/a/b?si=1&utm_source=x")).resolves.toEqual({
      url: "https://soundcloud.com/a/b",
    });
  });

  it("refuses a SoundCloud playlist instead of searching it on YouTube", async () => {
    await expect(resolveVideoUrl("https://soundcloud.com/a/sets/b")).resolves.toEqual({
      error: "SOUNDCLOUD_NOT_TRACK",
    });
    expect(search).not.toHaveBeenCalled();
  });

  // Returned, not thrown: Next.js hides thrown messages in production
  it.each([
    ["enableYoutube", "https://youtu.be/dQw4w9WgXcQ", "YOUTUBE_DISABLED"],
    ["enableYoutube", "some song", "YOUTUBE_DISABLED"],
    ["enableTiktok", "https://www.tiktok.com/@user/video/123", "TIKTOK_DISABLED"],
    ["enableTwitch", "https://clips.twitch.tv/Slug", "TWITCH_DISABLED"],
    ["enableInstagram", "https://www.instagram.com/p/Chbr6XRJPHH/", "INSTAGRAM_DISABLED"],
    ["enableSoundcloud", "https://soundcloud.com/a/b", "SOUNDCLOUD_DISABLED"],
    ["enableTwitter", "https://x.com/a/status/1", "TWITTER_DISABLED"],
  ] as const)("%s=false: %s returns %s", async (flag, query, error) => {
    siteConfig[flag] = false;
    try {
      await expect(resolveVideoUrl(query)).resolves.toEqual({ error });
    } finally {
      siteConfig[flag] = true;
    }
  });

  it("returns TWITCH_VOD_DISABLED for a VOD, and NOT_FOUND for an empty search", async () => {
    await expect(resolveVideoUrl("https://www.twitch.tv/videos/123")).resolves.toEqual({
      error: "TWITCH_VOD_DISABLED",
    });
    search.mockResolvedValue({ results: [] });
    await expect(resolveVideoUrl("zzz")).resolves.toEqual({ error: "NOT_FOUND" });
  });
});
