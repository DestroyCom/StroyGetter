import { beforeEach, describe, expect, it, vi } from "vitest";

const fetchers = vi.hoisted(() => ({
  youtube: vi.fn(),
  tiktok: vi.fn(),
  twitch: vi.fn(),
  soundcloud: vi.fn(),
  twitter: vi.fn(),
}));

vi.mock("@/lib/site-config", () => ({
  siteConfig: {
    enableYoutube: false,
    enableTiktok: false,
    enableTwitch: true,
    enableSoundcloud: false,
    enableInstagram: false,
    enableTwitter: false,
  },
}));
vi.mock("@/lib/youtube-video-info", () => ({
  getVideoSummary: fetchers.youtube,
  bestThumbnail: vi.fn(),
}));
vi.mock("@/functions/fetchTiktokInfos", () => ({ getTikTokInfos: fetchers.tiktok }));
vi.mock("@/functions/fetchTwitchInfos", () => ({ getTwitchInfos: fetchers.twitch }));
vi.mock("@/functions/fetchSoundcloudInfos", () => ({ getSoundcloudInfos: fetchers.soundcloud }));
vi.mock("@/functions/fetchTwitterInfos", () => ({ getTwitterInfos: fetchers.twitter }));

import { getVideoInfos } from "@/functions/fetchVideoinfos";

beforeEach(() => vi.clearAllMocks());

describe("getVideoInfos with sources turned off", () => {
  it.each([
    ["youtube", "https://www.youtube.com/watch?v=dQw4w9WgXcQ"],
    ["tiktok", "https://www.tiktok.com/@user/video/123"],
    ["soundcloud", "https://soundcloud.com/a/b"],
    ["twitter", "https://x.com/i/status/1577719286659006464"],
  ] as const)("refuses %s without contacting it", async (source, url) => {
    expect(await getVideoInfos(url)).toEqual({ error: "SOURCE_DISABLED" });
    expect(fetchers[source]).not.toHaveBeenCalled();
  });

  it("still serves the sources that are on", async () => {
    fetchers.twitch.mockResolvedValue({ ok: true });
    expect(await getVideoInfos("https://clips.twitch.tv/Some-Clip")).toEqual({ ok: true });
  });
});
