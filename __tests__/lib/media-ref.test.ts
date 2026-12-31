import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveTiktokRef, resolveTwitchRef, resolveTwitterRef } from "@/lib/media-ref";
import { tiktokFilename } from "@/lib/tiktok-filename";

const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);
beforeEach(() => mockFetch.mockReset());

const redirect = (location: string | null) => ({
  headers: new Headers(location ? { location } : {}),
});

describe("resolveTiktokRef", () => {
  it("gives every link to a post the same key", async () => {
    const urls = [
      "https://www.tiktok.com/@user/video/7642004084970540321",
      "https://tiktok.com/@user/video/7642004084970540321?_r=1&_t=abc",
      "https://www.tiktok.com/@renamed.user/video/7642004084970540321/",
    ];
    const keys = await Promise.all(urls.map(async (u) => (await resolveTiktokRef(u))?.key));
    expect(new Set(keys)).toEqual(new Set(["https://www.tiktok.com/@_/video/7642004084970540321"]));
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("follows a short link once, then answers from the cache", async () => {
    mockFetch
      .mockResolvedValueOnce(redirect("https://www.tiktok.com/t/hop/"))
      .mockResolvedValueOnce(redirect("https://www.tiktok.com/@user/photo/764?_r=1"));
    const first = await resolveTiktokRef("https://vm.tiktok.com/ZMcached/");
    const second = await resolveTiktokRef("https://vm.tiktok.com/ZMcached");
    expect(first).toMatchObject({ kind: "photo", id: "764", handle: "@user" });
    expect(second).toEqual(first);
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("accepts a redirect without a user name", async () => {
    mockFetch.mockResolvedValueOnce(redirect("https://www.tiktok.com/@/video/99"));
    expect(await resolveTiktokRef("https://vm.tiktok.com/ZMnouser/")).toMatchObject({
      url: "https://www.tiktok.com/@_/video/99",
      handle: null,
    });
  });

  it.each([
    ["leaves tiktok.com", () => mockFetch.mockResolvedValueOnce(redirect("https://evil.com/"))],
    [
      "looks like tiktok.com",
      () => mockFetch.mockResolvedValueOnce(redirect("https://eviltiktok.com/@u/video/1")),
    ],
    ["does not redirect", () => mockFetch.mockResolvedValueOnce(redirect(null))],
    ["fails", () => mockFetch.mockRejectedValueOnce(new Error("network"))],
  ])("falls back to the short link when it %s", async (_name, arrange) => {
    arrange();
    const url = "https://vm.tiktok.com/ZMfallback/";
    expect(await resolveTiktokRef(url)).toMatchObject({
      id: "short_ZMfallback",
      url,
      kind: "video",
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("reports a dead share link, which TikTok sends to its home page", async () => {
    mockFetch.mockResolvedValue(redirect("https://www.tiktok.com/?_r=1"));
    await expect(resolveTiktokRef("https://vm.tiktok.com/ZMdead")).rejects.toMatchObject({
      code: "MEDIA_UNAVAILABLE",
    });
  });

  it("rejects other URLs", async () => {
    expect(await resolveTiktokRef("https://www.tiktok.com/@user")).toBeNull();
    expect(await resolveTiktokRef("https://example.com/@user/video/1")).toBeNull();
  });
});

describe("resolveTwitchRef", () => {
  it.each([
    "https://www.twitch.tv/chan/clip/Some-Slug_1?filter=clips&range=7d",
    "https://twitch.tv/chan/clip/Some-Slug_1",
    "https://clips.twitch.tv/Some-Slug_1?tt_medium=redt",
    "https://clips.twitch.tv/embed?clip=Some-Slug_1&parent=x",
  ])("maps %s to one key", (url) => {
    expect(resolveTwitchRef(url)?.key).toBe("https://clips.twitch.tv/Some-Slug_1");
  });

  it("rejects VODs and embeds without a clip", () => {
    expect(resolveTwitchRef("https://www.twitch.tv/videos/123")).toBeNull();
    expect(resolveTwitchRef("https://clips.twitch.tv/embed")).toBeNull();
  });
});

describe("tiktokFilename", () => {
  it("joins the known parts", async () => {
    const ref = await resolveTiktokRef("https://www.tiktok.com/@user/video/12");
    if (!ref) throw new Error("no ref");
    expect(tiktokFilename(ref, "Hello world 🔥")).toBe("@user-Hello_world-12");
    expect(tiktokFilename(ref, "美食")).toBe("@user-12");
    expect(tiktokFilename({ ...ref, id: "short_x", handle: null }, null)).toBe("TikTok");
  });
});

describe("resolveTwitterRef", () => {
  it("gives one key per post, whatever the link", () => {
    for (const url of ["https://twitter.com/user/status/12?s=20", "https://x.com/i/status/12"]) {
      expect(resolveTwitterRef(url)).toMatchObject({ key: "https://x.com/i/status/12", id: "12" });
    }
  });

  it("keeps the videos of one post apart", () => {
    expect(resolveTwitterRef("https://x.com/user/status/12/video/2")).toMatchObject({
      key: "https://x.com/i/status/12/video/2",
      id: "12_2",
    });
  });

  it("rejects other X links", () => {
    expect(resolveTwitterRef("https://x.com/user")).toBeNull();
  });
});
