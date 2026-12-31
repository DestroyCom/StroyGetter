import { describe, expect, it } from "vitest";
import {
  buildTwitterFormats,
  canonicalTwitterUrl,
  classifyTwitterError,
  isTwitterFormatId,
  isTwitterGif,
  isTwitterHost,
  TWITTER_YTDLP_ARGS,
  TWITTER_YTDLP_OPT,
  twitterFormatSelector,
} from "@/lib/twitter";

const CANONICAL = "https://x.com/i/status/665052190608723968";

describe("canonicalTwitterUrl", () => {
  it.each([
    "https://x.com/starwars/status/665052190608723968",
    "https://twitter.com/starwars/status/665052190608723968",
    "https://www.x.com/starwars/status/665052190608723968/",
    "https://mobile.twitter.com/starwars/status/665052190608723968",
    "https://x.com/i/status/665052190608723968",
    "https://x.com/i/web/status/665052190608723968",
    "https://x.com/starwars/status/665052190608723968?s=20&t=abc",
    "https://x.com/starwars/status/665052190608723968#m",
    "  https://x.com/starwars/status/665052190608723968  ",
    "https://x.com/starwars/status/665052190608723968/video/1",
    "https://x.com/starwars/status/665052190608723968/photo/1?s=46",
  ])("gives one URL for %s", (url) => {
    expect(canonicalTwitterUrl(url)).toBe(CANONICAL);
  });

  it("keeps the selected media", () => {
    expect(canonicalTwitterUrl(`${CANONICAL}/video/2`)).toBe(`${CANONICAL}/video/2`);
    expect(canonicalTwitterUrl(`${CANONICAL}/photo/3?s=20`)).toBe(`${CANONICAL}/video/3`);
  });

  it.each([
    "https://x.com/starwars",
    "https://x.com/i/spaces/1ypKdqYqLnqGW",
    "https://x.com/i/broadcasts/1yNGaQLWpejGj",
    "https://x.com/starwars/status/abc",
    "https://x.com/starwars/status/665052190608723968/analytics",
    "http://x.com/starwars/status/665052190608723968",
    "https://netflix.com/a/status/665052190608723968",
    "https://x.com.evil.com/a/status/665052190608723968",
    "https://evil.com/?u=https://x.com/a/status/665052190608723968",
    "x videos",
  ])("rejects %s", (url) => {
    expect(canonicalTwitterUrl(url)).toBeNull();
  });
});

describe("isTwitterHost", () => {
  it("matches X links that are not posts", () => {
    expect(isTwitterHost("https://x.com/starwars")).toBe(true);
    expect(isTwitterHost("https://twitter.com")).toBe(true);
  });
  it("ignores other hosts and searches", () => {
    expect(isTwitterHost("https://netflix.com/title/1")).toBe(false);
    expect(isTwitterHost("https://x.company/a")).toBe(false);
    expect(isTwitterHost("twitter x.com video")).toBe(false);
  });
});

describe("yt-dlp options", () => {
  it("only lets the twitter extractor run", () => {
    expect(TWITTER_YTDLP_OPT.useExtractors).toBe("twitter");
    expect(TWITTER_YTDLP_ARGS.join(" ")).toContain("--use-extractors twitter");
  });
});

describe("buildTwitterFormats", () => {
  it("lists one entry per resolution, best first, and prefers plain MP4 over HLS", () => {
    const formats = buildTwitterFormats([
      { format_id: "hls-audio-128000-Audio", vcodec: "none" },
      { format_id: "hls-500", width: 480, height: 270, tbr: 500, vcodec: "avc1.4D401E" },
      { format_id: "http-288", width: 480, height: 270, tbr: 288 },
      { format_id: "http-2176", width: 1280, height: 720, tbr: 2176 },
      { format_id: "hls-3000", width: 1280, height: 720, tbr: 3000, vcodec: "avc1.64001F" },
      { format_id: "hls-9000", width: 1920, height: 1080, tbr: 9000, vcodec: "avc1.640032" },
    ]);
    expect(formats.map((f) => [f.qualityLabel, f.formatId])).toEqual([
      ["1080p", "hls-9000"],
      ["720p", "http-2176"],
      ["270p", "http-288"],
    ]);
  });

  it("names portrait videos after their short side", () => {
    const [format] = buildTwitterFormats([{ format_id: "http-2176", width: 720, height: 1280 }]);
    expect(format.qualityLabel).toBe("720p");
  });

  it("keeps GIFs, which have no announced resolution", () => {
    expect(buildTwitterFormats([{ format_id: "http" }])[0]).toMatchObject({
      qualityLabel: "Original",
      formatId: "http",
    });
  });
});

describe("isTwitterGif", () => {
  it("recognises GIF files", () => {
    const gif = { format_id: "http", url: "https://video.twimg.com/tweet_video/abc.mp4" };
    const video = {
      format_id: "http-832",
      url: "https://video.twimg.com/ext_tw_video/1/pu/vid/avc1/640x360/a.mp4",
    };
    expect(isTwitterGif([gif])).toBe(true);
    expect(isTwitterGif([video])).toBe(false);
    expect(isTwitterGif([])).toBe(false);
  });
});

describe("format ids", () => {
  it("accepts yt-dlp ids and rejects selectors or paths", () => {
    expect(isTwitterFormatId("http")).toBe(true);
    expect(isTwitterFormatId("http-2176")).toBe(true);
    expect(isTwitterFormatId("hls-1523")).toBe(true);
    expect(isTwitterFormatId("--exec")).toBe(false);
    expect(isTwitterFormatId("http/../../etc")).toBe(false);
    expect(isTwitterFormatId("http-2176+bestaudio")).toBe(false);
  });

  it("adds the audio stream to HLS formats only", () => {
    expect(twitterFormatSelector("http-2176")).toBe("http-2176");
    expect(twitterFormatSelector("hls-1523")).toBe("hls-1523+bestaudio/hls-1523");
  });
});

// Messages come from yt-dlp's twitter extractor (2026.12.12)
describe("classifyTwitterError", () => {
  it.each([
    ["ERROR: [twitter] 1: NSFW tweet requires authentication. Use --cookies", "LOGIN_REQUIRED"],
    [
      "ERROR: [twitter] 1: You are not authorized to view this protected tweet. Use --cookies",
      "LOGIN_REQUIRED",
    ],
    ["ERROR: [twitter] 1: No video could be found in this tweet", "NO_VIDEO"],
    ["ERROR: [twitter] 1: Media #2 is not a video", "NO_VIDEO"],
    ["ERROR: No suitable extractor found for URL https://example.com", "NO_VIDEO"],
    ["ERROR: [twitter] 1: Video #4 is unavailable", "UNAVAILABLE"],
    ["ERROR: [twitter] 1: Requested tweet is unavailable", "UNAVAILABLE"],
    ["ERROR: [twitter] 1: Twitter API says: This Post is from a suspended account", "UNAVAILABLE"],
    ["ERROR: [twitter] 1: Unable to download JSON metadata: HTTP Error 503", "FETCH_FAILED"],
  ])("%s", (message, code) => {
    expect(classifyTwitterError(message)).toBe(`TWITTER_${code}`);
  });
});
