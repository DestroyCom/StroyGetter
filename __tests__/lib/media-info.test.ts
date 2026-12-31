import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMediaInfo,
  extractTwitchFormats,
  getMediaInfoTtlMs,
  isThumbnailExpired,
  parseMediaInfo,
  serializeMediaInfo,
} from "@/lib/media-info";
import { getMediaLimits } from "@/lib/media-limits";

afterEach(() => vi.unstubAllEnvs());

describe("extractTwitchFormats", () => {
  it("lists landscape first, best first, even when yt-dlp puts portrait ahead", () => {
    const formats = extractTwitchFormats([
      { format_id: "portrait-1080", height: 1080, fps: 60 },
      { format_id: "480", height: 480, fps: 30 },
      { format_id: "1080", height: 1080, fps: 60 },
      { format_id: "audio", vcodec: "none" },
    ]);
    expect(formats.map((f) => [f.formatId, f.qualityLabel])).toEqual([
      ["1080", "1080p 60fps"],
      ["480", "480p"],
      ["portrait-1080", "1080p 60fps (portrait)"],
    ]);
  });
});

describe("stored info", () => {
  const thumbnail = "https://p16.tiktokcdn.com/a.jpeg?x-expires=2000&x-signature=s";
  const info = buildMediaInfo("tiktok", { title: "T", uploader: "u", duration: 9, thumbnail });

  it("round-trips while the thumbnail is valid", () => {
    expect(parseMediaInfo(serializeMediaInfo(info), 1_999_000)).toEqual(info);
  });

  it("is dropped once the thumbnail signature expires", () => {
    expect(parseMediaInfo(serializeMediaInfo(info), 2_000_000)).toBeNull();
    expect(isThumbnailExpired("https://static-cdn.jtvnw.net/a.jpg")).toBe(false);
  });

  it("ignores corrupt rows and other versions", () => {
    expect(parseMediaInfo(null)).toBeNull();
    expect(parseMediaInfo("{")).toBeNull();
    expect(parseMediaInfo(JSON.stringify({ ...info, v: 0 }))).toBeNull();
  });
});

describe("configuration", () => {
  it("only bounds concurrency by default", () => {
    expect(getMediaLimits("twitch")).toEqual({
      enabled: true,
      globalPerHour: 0,
      perIpPerDay: 0,
      maxConcurrent: 3,
      spacingMs: 0,
      maxQueue: 20,
      queueTimeoutMs: 60_000,
    });
    expect(getMediaInfoTtlMs("tiktok")).toBe(24 * 3600 * 1000);
  });

  it("reads each source's own variables, 0 included", () => {
    vi.stubEnv("TIKTOK_MAX_CONCURRENT", "0");
    vi.stubEnv("TIKTOK_QUOTA_PER_IP_PER_DAY", "5");
    vi.stubEnv("TIKTOK_INFO_TTL_HOURS", "0");
    expect(getMediaLimits("tiktok")).toMatchObject({ maxConcurrent: 0, perIpPerDay: 5 });
    expect(getMediaInfoTtlMs("tiktok")).toBe(0);
    expect(getMediaLimits("twitch")).toMatchObject({ maxConcurrent: 3, perIpPerDay: 0 });
  });
});
