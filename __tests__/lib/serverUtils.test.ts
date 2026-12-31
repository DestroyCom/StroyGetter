import { describe, expect, it } from "vitest";
import {
  canonicalInstagramUrl,
  detectSource,
  instagram_is_story,
  instagram_is_unsupported,
  instagram_validate,
  sanitizeDownloadTitle,
  sanitizeFilename,
  tiktok_validate,
  twitch_validate,
  yt_validate,
} from "@/lib/serverUtils";

describe("yt_validate", () => {
  it("returns 'video' for a standard watch URL", () => {
    expect(yt_validate("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("video");
  });
  it("returns 'video' for a youtu.be short URL", () => {
    expect(yt_validate("https://youtu.be/dQw4w9WgXcQ")).toBe("video");
  });
  it("returns 'video' for a Shorts URL", () => {
    expect(yt_validate("https://www.youtube.com/shorts/dQw4w9WgXcQ")).toBe("video");
  });
  it("returns 'video' for an embed URL", () => {
    expect(yt_validate("https://www.youtube.com/embed/dQw4w9WgXcQ")).toBe("video");
  });
  it("returns 'video' for a watch URL with playlist + index (Liked Videos)", () => {
    expect(yt_validate("https://www.youtube.com/watch?v=9ydC2pUQpNQ&list=LL&index=21")).toBe(
      "video"
    );
  });
  it("returns 'video' for a YouTube Mix / Radio URL", () => {
    expect(
      yt_validate("https://www.youtube.com/watch?v=luotSpkyCVU&list=RDluotSpkyCVU&start_radio=1")
    ).toBe("video");
  });
  it("returns 'video' for a youtu.be URL with si= tracking param", () => {
    expect(yt_validate("https://youtu.be/V4xJnVfhxC0?si=xgDAcG4wCcZFYHpZ")).toBe("video");
  });
  it("returns 'video' for a watch URL with pp= recommendation param", () => {
    expect(
      yt_validate("https://www.youtube.com/watch?v=JYo_KgYXhMQ&pp=ygUVeWFtYW1vdG8ncyByYWdlIHRoZW1l")
    ).toBe("video");
  });
  it("returns false for a playlist-only URL (no video ID)", () => {
    expect(yt_validate("https://www.youtube.com/playlist?list=PLxyz123")).toBe(false);
  });
  it("returns false for a non-YouTube URL", () => {
    expect(yt_validate("https://example.com/video")).toBe(false);
  });
  it("returns false for a plain search query", () => {
    expect(yt_validate("rick roll")).toBe(false);
  });
});

describe("sanitizeFilename", () => {
  it("replaces spaces with underscores", () => {
    expect(sanitizeFilename("hello world")).toBe("hello_world");
  });
  it("strips accents/diacritics", () => {
    expect(sanitizeFilename("naïve café résumé")).toBe("naive_cafe_resume");
  });
  it("replaces forbidden characters with underscores", () => {
    const result = sanitizeFilename('title: "video"');
    expect(result).not.toContain(":");
    expect(result).not.toContain('"');
  });
  it("truncates filenames longer than 255 characters", () => {
    expect(sanitizeFilename("a".repeat(300)).length).toBeLessThanOrEqual(255);
  });
});

describe("tiktok_validate", () => {
  it("returns 'video' for a standard tiktok.com URL", () => {
    expect(tiktok_validate("https://www.tiktok.com/@honor_france/video/7568900679792708896")).toBe(
      "video"
    );
  });
  it("returns 'video' without www", () => {
    expect(tiktok_validate("https://tiktok.com/@user/video/1234567890123456789")).toBe("video");
  });
  it("returns 'video' for a vm.tiktok.com short URL", () => {
    expect(tiktok_validate("https://vm.tiktok.com/ZMkABCDEF/")).toBe("video");
  });
  it("returns 'video' for a vm.tiktok.com short URL with hyphens", () => {
    expect(tiktok_validate("https://vm.tiktok.com/ZN92BN73vPy4j-1KTiG/")).toBe("video");
  });
  it("returns 'video' for a /photo/ story URL", () => {
    expect(tiktok_validate("https://www.tiktok.com/@moiramans/photo/7646118320072330518")).toBe(
      "video"
    );
  });
  it("returns false for a YouTube URL", () => {
    expect(tiktok_validate("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(false);
  });
  it("returns false for a plain search query", () => {
    expect(tiktok_validate("tiktok dance")).toBe(false);
  });
  it("returns false for http (not https)", () => {
    expect(tiktok_validate("http://www.tiktok.com/@user/video/123")).toBe(false);
  });
});

describe("twitch_validate", () => {
  it("returns false for a VOD URL (VODs disabled)", () => {
    expect(twitch_validate("https://www.twitch.tv/videos/1234567890")).toBe(false);
  });
  it("returns false for a VOD URL without www (VODs disabled)", () => {
    expect(twitch_validate("https://twitch.tv/videos/1234567890")).toBe(false);
  });
  it("returns 'video' for a channel clip URL", () => {
    expect(
      twitch_validate("https://www.twitch.tv/clip5k/clip/SullenDeliciousLorisWow-u-SUuTpMLb1b8IZe")
    ).toBe("video");
  });
  it("returns 'video' for a clips.twitch.tv URL", () => {
    expect(twitch_validate("https://clips.twitch.tv/SomeCoolSlugHere")).toBe("video");
  });
  it("returns false for a YouTube URL", () => {
    expect(twitch_validate("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(false);
  });
  it("returns false for a TikTok URL", () => {
    expect(twitch_validate("https://www.tiktok.com/@user/video/123456789")).toBe(false);
  });
  it("returns false for http clip URL (not https)", () => {
    expect(twitch_validate("http://clips.twitch.tv/SomeClipSlug")).toBe(false);
  });
  it("returns false for twitch channel root URL", () => {
    expect(twitch_validate("https://www.twitch.tv/shroud")).toBe(false);
  });
});

describe("detectSource", () => {
  it("returns 'youtube' for a YouTube URL", () => {
    expect(detectSource("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe("youtube");
  });
  it("returns 'youtube' for a youtu.be URL", () => {
    expect(detectSource("https://youtu.be/dQw4w9WgXcQ")).toBe("youtube");
  });
  it("returns 'tiktok' for a tiktok.com URL", () => {
    expect(detectSource("https://www.tiktok.com/@user/video/123456789")).toBe("tiktok");
  });
  it("returns 'tiktok' for a vm.tiktok.com URL", () => {
    expect(detectSource("https://vm.tiktok.com/ZMkABCDEF/")).toBe("tiktok");
  });
  it("returns null for an unknown URL", () => {
    expect(detectSource("https://example.com/video")).toBeNull();
  });
  it("returns null for plain text", () => {
    expect(detectSource("rick roll")).toBeNull();
  });
  it("returns null for a Twitch VOD URL (VODs disabled)", () => {
    expect(detectSource("https://www.twitch.tv/videos/1234567890")).toBeNull();
  });
  it("returns 'twitter' for an X post, null for other X links", () => {
    expect(detectSource("https://x.com/user/status/123456789")).toBe("twitter");
    expect(detectSource("https://twitter.com/user/status/123456789")).toBe("twitter");
    expect(detectSource("https://x.com/user")).toBeNull();
  });
  it("returns 'twitch' for a Twitch clip URL", () => {
    expect(detectSource("https://clips.twitch.tv/SomeCoolSlugHere")).toBe("twitch");
  });
});

describe("sanitizeDownloadTitle", () => {
  it("replaces spaces with underscores", () => {
    expect(sanitizeDownloadTitle("hello world")).toBe("hello_world");
  });
  it("strips emojis", () => {
    expect(sanitizeDownloadTitle("fire 🔥 test")).toBe("fire_test");
  });
  it("strips hashtags", () => {
    expect(sanitizeDownloadTitle("#photo #dump")).toBe("photo_dump");
  });
  it("strips CJK characters", () => {
    expect(sanitizeDownloadTitle("美食 hello")).toBe("hello");
  });
  it("strips Arabic characters", () => {
    expect(sanitizeDownloadTitle("مرحبا hello")).toBe("hello");
  });
  it("converts diacritics to ASCII before stripping", () => {
    expect(sanitizeDownloadTitle("café résumé")).toBe("cafe_resume");
  });
  it("collapses consecutive underscores", () => {
    expect(sanitizeDownloadTitle("a  ##  b")).toBe("a_b");
  });
  it("trims leading and trailing underscores", () => {
    expect(sanitizeDownloadTitle("  hello  ")).toBe("hello");
  });
  it("returns empty string for fully non-ASCII input", () => {
    expect(sanitizeDownloadTitle("美食分享🔥")).toBe("");
  });
  it("caps output at 80 characters", () => {
    expect(sanitizeDownloadTitle("a".repeat(100))).toHaveLength(80);
  });
});

describe("instagram URLs", () => {
  it.each([
    "https://www.instagram.com/p/Chunk8-jurw/",
    "https://instagram.com/reel/Chunk8-jurw",
    "https://www.instagram.com/reels/Chunk8-jurw/?igsh=abc",
    "https://www.instagram.com/tv/BkfuX9UB-eK/",
    "https://www.instagram.com/some.user_1/reel/CWqAgUZgCku/",
    "https://www.instagram.com/share/reel/BAabc_123",
  ])("accepts %s", (url) => {
    expect(instagram_validate(url)).toBe("post");
    expect(detectSource(url)).toBe("instagram");
    expect(instagram_is_unsupported(url)).toBe(false);
  });

  it.each([
    "https://www.instagram.com/nasa/",
    "https://www.instagram.com/stories/nasa/123456/",
    "https://www.instagram.com/reels/audio/1234567/",
  ])("flags %s as unsupported", (url) => {
    expect(instagram_validate(url)).toBe(false);
    expect(instagram_is_unsupported(url)).toBe(true);
    expect(detectSource(url)).toBeNull();
  });

  it.each([
    ["https://www.instagram.com/stories/nasa/123456/?igsh=x", true],
    ["https://instagram.com/stories/some.user_1", true],
    ["https://www.instagram.com/stories/highlights/123456/", false],
    ["https://www.instagram.com/stories/", false],
    ["https://www.instagram.com/nasa/", false],
    ["https://evil.com/stories/nasa/", false],
  ])("instagram_is_story(%s) is %s", (url, expected) => {
    expect(instagram_is_story(url)).toBe(expected);
  });

  it("rejects look-alike hosts", () => {
    for (const url of [
      "https://instagram.com.evil.com/p/abc/",
      "https://evil.com/instagram.com/p/abc/",
      "http://www.instagram.com/p/abc/",
    ]) {
      expect(instagram_validate(url)).toBe(false);
      expect(instagram_is_unsupported(url)).toBe(false);
    }
  });

  it("gives one canonical URL per post", () => {
    const expected = "https://www.instagram.com/p/Chunk8-jurw/";
    expect(canonicalInstagramUrl("https://instagram.com/nasa/reel/Chunk8-jurw?igsh=x")).toBe(
      expected
    );
    expect(canonicalInstagramUrl("https://www.instagram.com/p/Chunk8-jurw/#a")).toBe(expected);
    expect(canonicalInstagramUrl("https://www.instagram.com/share/reel/BAabc?x=1")).toBe(
      "https://www.instagram.com/share/reel/BAabc"
    );
  });
});
