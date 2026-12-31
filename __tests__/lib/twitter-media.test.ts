import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getTwitterPost,
  parseTwitterFile,
  parseTwitterPost,
  syndicationToken,
} from "@/lib/twitter-media";

const POST = "https://x.com/i/status/123";
const PHOTO = "https://pbs.twimg.com/media/Abc-1_x.jpg";
const GIF = "https://video.twimg.com/tweet_video/Gif1.mp4";

const photo = { type: "photo", media_url_https: PHOTO };
const video = {
  type: "video",
  media_url_https: "https://pbs.twimg.com/ext_tw_video_thumb/1/a.jpg",
};
const gif = {
  type: "animated_gif",
  media_url_https: "https://pbs.twimg.com/tweet_video_thumb/Gif1.jpg",
  video_info: { variants: [{ url: GIF }] },
};

describe("syndicationToken", () => {
  it("has no zero and no dot, which X's script strips", () => {
    expect(syndicationToken("665052190608723968")).toMatch(/^[1-9a-z]+$/);
  });
});

describe("parseTwitterPost", () => {
  it("lists photos, videos and GIFs by their position in the post", () => {
    const post = parseTwitterPost(
      {
        text: "Tom &amp; Jerry\n https://t.co/abc123",
        user: { name: "Demo" },
        mediaDetails: [photo, video, gif],
      },
      POST
    );
    expect(post?.video_details).toMatchObject({ title: "Tom & Jerry", author: "Demo" });
    expect(post?.items.map((i) => i.kind)).toEqual(["photo", "video", "video"]);

    const urls = post?.items.map((i) => new URL(i.downloadUrl, "http://localhost")) ?? [];
    expect(urls.map((u) => u.pathname)).toEqual([
      "/api/download/twitter-media",
      "/api/download/twitter-video",
      "/api/download/twitter-media",
    ]);
    expect(urls[0].searchParams.get("url")).toBe(PHOTO);
    expect(urls[1].searchParams.get("url")).toBe(`${POST}/video/2`);
    expect(urls[2].searchParams.get("url")).toBe(GIF);
  });

  it("leaves posts without photos to yt-dlp", () => {
    expect(parseTwitterPost({ mediaDetails: [video] }, POST)).toBeNull();
    expect(parseTwitterPost({ text: "hello" }, POST)).toBeNull();
    // Answer for a post hidden from logged-out visitors
    expect(parseTwitterPost({ tombstone: {} } as object, POST)).toBeNull();
  });
});

describe("parseTwitterFile", () => {
  it("asks for the original size first", () => {
    expect(parseTwitterFile(PHOTO)?.urls).toEqual([
      "https://pbs.twimg.com/media/Abc-1_x?format=jpg&name=orig",
      "https://pbs.twimg.com/media/Abc-1_x?format=jpg&name=large",
    ]);
    expect(parseTwitterFile(GIF)).toMatchObject({ urls: [GIF], ext: "mp4" });
  });

  it.each([
    "",
    "http://pbs.twimg.com/media/a.jpg",
    "https://pbs.twimg.com.evil.com/media/a.jpg",
    "https://evil.com/https://pbs.twimg.com/media/a.jpg",
    "https://pbs.twimg.com/media/../profile/a.jpg",
    "https://pbs.twimg.com/media/a.jpg?x=1",
    "https://pbs.twimg.com/media/a.svg",
    "https://video.twimg.com/ext_tw_video/1/a.mp4",
    "http://127.0.0.1/media/a.jpg",
  ])("refuses %s", (url) => {
    expect(parseTwitterFile(url)).toBeNull();
  });
});

describe("getTwitterPost", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("asks X once per post, and not at all for a link to one video", async () => {
    const fetchMock = vi.fn(async (_url: string) => Response.json({ mediaDetails: [photo] }));
    vi.stubGlobal("fetch", fetchMock);

    expect(await getTwitterPost("https://x.com/a/status/900/video/2")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();

    const post = await getTwitterPost("https://x.com/a/status/900/photo/1");
    await getTwitterPost("https://twitter.com/b/status/900");
    expect(post?.items).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toMatch(
      /^https:\/\/cdn\.syndication\.twimg\.com\/tweet-result\?id=900&token=/
    );
  });

  it("does not remember a failure", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 429 }));
    await expect(getTwitterPost("https://x.com/a/status/901")).rejects.toThrow("429");
    vi.stubGlobal("fetch", async () => Response.json({ mediaDetails: [photo] }));
    expect(await getTwitterPost("https://x.com/a/status/901")).not.toBeNull();
  });
});
