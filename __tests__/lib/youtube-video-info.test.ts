import { afterEach, describe, expect, it } from "vitest";
import {
  bestThumbnail,
  buildSummary,
  getInfoTtlMs,
  isInfoFresh,
  parseSummary,
  serializeSummary,
} from "@/lib/youtube-video-info";

const basic = {
  basic_info: {
    title: "Song",
    author: "Artist",
    duration: 215,
    short_description: "desc",
    thumbnail: [
      { url: "small.jpg", width: 120, height: 90 },
      { url: "big.jpg", width: 1280, height: 720 },
    ],
  },
};
const ytInfo = {
  formats: [
    { format_id: "137", height: 1080, format_note: "1080p", vcodec: "avc1.640028", acodec: "none" },
  ],
  subtitles: { en: [{ ext: "vtt", url: "https://example.com/expiring" }] },
};

describe("buildSummary", () => {
  it("keeps only stable fields", () => {
    expect(buildSummary(basic, ytInfo)).toEqual({
      title: "Song",
      author: "Artist",
      duration: 215,
      description: "desc",
      thumbnails: [
        { url: "small.jpg", width: 120, height: 90 },
        { url: "big.jpg", width: 1280, height: 720 },
      ],
      formats: [{ itag: 137, qualityLabel: "1080p", height: 1080 }],
    });
  });

  it("defaults missing fields", () => {
    expect(buildSummary({ basic_info: {} }, {})).toEqual({
      title: "",
      author: "",
      duration: 0,
      description: "",
      thumbnails: [],
      formats: [],
    });
  });
});

describe("serializeSummary / parseSummary", () => {
  it("round-trips", () => {
    const summary = buildSummary(basic, ytInfo);
    expect(parseSummary(serializeSummary(summary))).toEqual(summary);
  });

  it("ignores empty, corrupt or other-version rows", () => {
    expect(parseSummary(null)).toBeNull();
    expect(parseSummary("{not json")).toBeNull();
    expect(parseSummary(JSON.stringify({ v: 999, formats: [] }))).toBeNull();
  });
});

describe("isInfoFresh", () => {
  it("is fresh strictly within the TTL", () => {
    const fetchedAt = new Date(1_000_000);
    expect(isInfoFresh(fetchedAt, 1_000_000 + 999, 1000)).toBe(true);
    expect(isInfoFresh(fetchedAt, 1_000_000 + 1000, 1000)).toBe(false);
    expect(isInfoFresh(null, 0, 1000)).toBe(false);
  });
});

describe("getInfoTtlMs", () => {
  afterEach(() => {
    delete process.env.YOUTUBE_INFO_TTL_HOURS;
  });

  it("defaults to 24 h", () => {
    expect(getInfoTtlMs()).toBe(24 * 3600 * 1000);
  });

  it("reads YOUTUBE_INFO_TTL_HOURS, 0 disables the DB cache", () => {
    process.env.YOUTUBE_INFO_TTL_HOURS = "6";
    expect(getInfoTtlMs()).toBe(6 * 3600 * 1000);
    process.env.YOUTUBE_INFO_TTL_HOURS = "0";
    expect(getInfoTtlMs()).toBe(0);
    process.env.YOUTUBE_INFO_TTL_HOURS = "nope";
    expect(getInfoTtlMs()).toBe(24 * 3600 * 1000);
  });
});

describe("bestThumbnail", () => {
  it("picks the largest area", () => {
    expect(bestThumbnail(buildSummary(basic, ytInfo).thumbnails)?.url).toBe("big.jpg");
    expect(bestThumbnail([])).toBeUndefined();
  });
});
