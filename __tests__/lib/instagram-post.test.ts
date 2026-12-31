import { describe, expect, it } from "vitest";
import {
  classifyInstagramError,
  type InstagramEntry,
  InstagramError,
  isInstagramCdnUrl,
  isSignedInstagramImage,
  parseInstagramPost,
} from "@/lib/instagram-post";

const thumbs = (name: string) => [
  { url: `https://scontent.cdninstagram.com/${name}_s.jpg`, width: 320, height: 400 },
  { url: `https://scontent.cdninstagram.com/${name}_l.jpg`, width: 1440, height: 1800 },
  { url: `https://scontent.cdninstagram.com/${name}_m.jpg`, width: 640, height: 800 },
];
const photo = (name: string): InstagramEntry => ({ formats: [], thumbnails: thumbs(name) });
const video = (name: string): InstagramEntry => ({
  formats: [{ vcodec: undefined, acodec: undefined }],
  duration: 12.3,
  thumbnails: thumbs(name),
});
const proxied = (url: string) => new URL(url, "http://localhost").searchParams;

describe("parseInstagramPost", () => {
  it("parses a single video", () => {
    const post = parseInstagramPost({
      _type: "video",
      title: "Video by nasa",
      description: "\n  First line  \nsecond",
      channel: "nasa",
      ...video("v"),
    });
    expect(post.video_details.title).toBe("First line");
    expect(post.video_details.author).toBe("nasa");
    expect(post.items).toHaveLength(1);
    expect(post.items[0]).toMatchObject({ index: 1, kind: "video", duration: 12.3 });
    expect(post.items[0].hasAudio).toBe(true);
  });

  it("falls back to yt-dlp's title without a caption", () => {
    const post = parseInstagramPost({ title: "Video by nasa", description: null, ...photo("p") });
    expect(post.video_details.title).toBe("Video by nasa");
  });

  it("parses a mixed carousel and keeps positions when an entry is unusable", () => {
    const post = parseInstagramPost({
      _type: "playlist",
      title: "Post by nasa",
      entries: [photo("a"), { formats: [], thumbnails: [] }, video("b")],
    });
    expect(post.items.map((i) => [i.index, i.kind])).toEqual([
      [1, "photo"],
      [3, "video"],
    ]);
  });

  it("downloads the largest image and previews a smaller one", () => {
    const [item] = parseInstagramPost(photo("p")).items;
    expect(proxied(item.imageUrl).get("url")).toContain("p_l.jpg");
    expect(proxied(item.imageUrl).get("inline")).toBeNull();
    expect(proxied(item.previewUrl).get("url")).toContain("p_m.jpg");
    expect(proxied(item.previewUrl).get("inline")).toBe("1");
  });

  it("flags silent videos", () => {
    const post = parseInstagramPost({
      thumbnails: thumbs("v"),
      formats: [{ acodec: "none" }, { acodec: "none" }],
    });
    expect(post.items[0].hasAudio).toBe(false);
  });

  it("names files after the post", () => {
    const post = { id: "Chb__r-1", channel: "nasa.gov", ...photo("p") };
    const name = (entry: InstagramEntry) => parseInstagramPost(entry).fileName;
    expect(name({ ...post, description: "Hello: été 🔥\nmore" })).toBe(
      "@nasa.gov-Hello_ete-Chb__r-1"
    );
    expect(name({ ...post, title: "Photo by nasa.gov" })).toBe("@nasa.gov-Chb__r-1");
    expect(name(photo("p"))).toBe("Instagram");
  });

  it("rejects a post without any media", () => {
    expect(() => parseInstagramPost({ formats: [], thumbnails: [] })).toThrow(InstagramError);
  });
});

describe("image proxy signature", () => {
  it("accepts only the URLs it signed", () => {
    const params = proxied(parseInstagramPost(photo("p")).items[0].imageUrl);
    const url = params.get("url") ?? "";
    expect(isSignedInstagramImage(url, params.get("sig"))).toBe(true);
    expect(isSignedInstagramImage(`${url}?x`, params.get("sig"))).toBe(false);
    expect(isSignedInstagramImage(url, null)).toBe(false);
  });

  it("only trusts Instagram CDN hosts over https", () => {
    expect(isInstagramCdnUrl("https://scontent-cdg4-1.cdninstagram.com/a.jpg")).toBe(true);
    expect(isInstagramCdnUrl("https://instagram.fcdg1-1.fna.fbcdn.net/a.jpg")).toBe(true);
    expect(isInstagramCdnUrl("http://scontent.cdninstagram.com/a.jpg")).toBe(false);
    expect(isInstagramCdnUrl("https://cdninstagram.com.evil.com/a.jpg")).toBe(false);
    expect(isInstagramCdnUrl("https://evilcdninstagram.com/a.jpg")).toBe(false);
    expect(isInstagramCdnUrl("nope")).toBe(false);
  });
});

describe("classifyInstagramError", () => {
  // Messages copied from yt-dlp 2026.12.12 (yt_dlp/extractor/instagram.py)
  it.each([
    [
      "ERROR: [Instagram] X: The webpage request was redirected to the login page. You have exceeded the rate-limit for accessing posts anonymously",
      "INSTAGRAM_BLOCKED",
    ],
    ["ERROR: Unable to download webpage: HTTP Error 429: Too Many Requests", "INSTAGRAM_BLOCKED"],
    ["ERROR: [Instagram] Unable to extract LSD token", "INSTAGRAM_BLOCKED"],
    [
      "ERROR: [Instagram] X: Instagram sent an empty media response. Check if this post is accessible in your browser without being logged-in.",
      "INSTAGRAM_UNAVAILABLE",
    ],
    [
      "ERROR: [Instagram] X: This content is only available for registered users who follow this account",
      "INSTAGRAM_UNAVAILABLE",
    ],
    ["ERROR: something else", null],
  ])("%s → %s", (text, code) => {
    expect(classifyInstagramError(text)).toBe(code);
  });
});
