import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildMediaInfo,
  clearExpiredMediaInfo,
  extractTwitchFormats,
  getMediaInfoTtlMs,
  parseMediaInfo,
  serializeMediaInfo,
  thumbnailExpiresAt,
} from "@/lib/media-info";
import { getMediaLimits } from "@/lib/media-limits";

const { updateMany } = vi.hoisted(() => ({ updateMany: vi.fn(async () => ({ count: 1 })) }));
vi.mock("@/lib/prisma", () => ({ prisma: { video: { updateMany } } }));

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

describe("X posts", () => {
  const title = "Demo - Top #1";
  const titleFor = (dump: object) => buildMediaInfo("twitter", { title, ...dump }).title;

  it("drops the number yt-dlp adds to posts with several videos, and only that one", () => {
    expect(titleFor({ playlist_index: 1 })).toBe("Demo - Top");
    expect(titleFor({ webpage_url: "https://x.com/i/status/1/video/2" })).toBe("Demo - Top");
    expect(titleFor({ webpage_url: "https://x.com/i/status/1" })).toBe(title);
  });

  it("rounds the duration", () => {
    expect(buildMediaInfo("twitter", { duration: 4.266 }).duration).toBe(4);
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
    expect(thumbnailExpiresAt("https://static-cdn.jtvnw.net/a.jpg")).toBe(Infinity);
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

  it("turns a source's limits off with its own switch", () => {
    vi.stubEnv("TIKTOK_QUOTA_ENABLED", "false");
    expect(getMediaLimits("tiktok").enabled).toBe(false);
    expect(getMediaLimits("twitch").enabled).toBe(true);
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

it("clears expired info under every key form, unresolved short links included", async () => {
  expect(await clearExpiredMediaInfo()).toBe(3);
  const [tiktok, twitch, twitter] = (
    updateMany.mock.calls as unknown as Array<[{ where: { url: { contains: string } } }]>
  ).map(([args]) => args.where.url.contains);
  for (const key of [
    "https://www.tiktok.com/@_/video/1",
    "https://vm.tiktok.com/SHORT",
    "https://tiktok.com/t/SHORT",
  ]) {
    expect(key).toContain(tiktok);
  }
  expect("https://clips.twitch.tv/Slug").toContain(twitch);
  expect("https://x.com/i/status/1/video/2").toContain(twitter);
});
