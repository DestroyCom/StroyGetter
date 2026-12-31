import { beforeEach, describe, expect, it, vi } from "vitest";

const { itunes, deezer } = vi.hoisted(() => ({ itunes: vi.fn(), deezer: vi.fn() }));
vi.mock("@/lib/metadata/providers/itunes", () => ({ searchItunesByQuery: itunes }));
vi.mock("@/lib/metadata/providers/deezer", () => ({ searchDeezerByQuery: deezer }));

import {
  classifySoundcloudError,
  findAlbum,
  type SoundcloudDump,
  splitArtistTitle,
  toSoundcloudTrack,
} from "@/lib/soundcloud-info";

const dump: SoundcloudDump = {
  title: "Some Artist - Some Song (VIP Edit)",
  uploader: "Some Label",
  duration: 213.469,
  genres: ["Techno"],
  upload_date: "20250117",
  release_date: "20241231",
  thumbnail: "https://i1.sndcdn.com/artworks-x-original.png",
  thumbnails: [
    { id: "t500x500", url: "https://i1.sndcdn.com/artworks-x-t500x500.jpg" },
    { id: "original", url: "https://i1.sndcdn.com/artworks-x-original.png" },
  ],
  formats: [{ format_id: "hls_aac_160k" }],
};

describe("splitArtistTitle", () => {
  it("splits 'Artist - Title' and keeps the version suffix", () => {
    expect(splitArtistTitle("A - B (Live Edit)", "Label")).toEqual({
      artist: "A",
      title: "B (Live Edit)",
    });
  });
  it("falls back to the uploader", () => {
    expect(splitArtistTitle("Lo-fi beat", "Me")).toEqual({ artist: "Me", title: "Lo-fi beat" });
  });
  it("prefers the publisher artist, and drops it from the title", () => {
    expect(splitArtistTitle("80m - The Following", "Label", "80M")).toEqual({
      artist: "80M",
      title: "The Following",
    });
    expect(splitArtistTitle("Suite - Part 2", "Label", "80M")).toEqual({
      artist: "80M",
      title: "Suite - Part 2",
    });
  });
});

describe("toSoundcloudTrack", () => {
  it("maps the yt-dlp output", () => {
    expect(toSoundcloudTrack(dump)).toEqual({
      rawTitle: "Some Artist - Some Song (VIP Edit)",
      artist: "Some Artist",
      title: "Some Song (VIP Edit)",
      uploader: "Some Label",
      genre: "Techno",
      year: 2024,
      duration: 213.469,
      thumbnail: "https://i1.sndcdn.com/artworks-x-t500x500.jpg",
      covers: [
        "https://i1.sndcdn.com/artworks-x-original.png",
        "https://i1.sndcdn.com/artworks-x-t500x500.jpg",
      ],
    });
  });
  it("refuses a playlist reached through a short link", () => {
    expect(() => toSoundcloudTrack({ _type: "playlist" })).toThrow("SOUNDCLOUD_NOT_TRACK");
  });
  it("refuses a track that only has 30 s previews", () => {
    expect(() =>
      toSoundcloudTrack({ ...dump, formats: [{ format_id: "http_mp3_128k_preview" }] })
    ).toThrow("SOUNDCLOUD_PROTECTED");
  });
});

describe("classifySoundcloudError", () => {
  it.each([
    ["ERROR: [DRM] The requested site is known to use DRM protection", null],
    ["ERROR: [soundcloud] 123: This video is DRM protected", "SOUNDCLOUD_PROTECTED"],
    ["ERROR: [soundcloud] a/b: Unable to download JSON: HTTP Error 404", "SOUNDCLOUD_NOT_FOUND"],
    ["ERROR: timed out", null],
  ])("%s → %s", (text, code) => {
    expect(classifySoundcloudError(text)).toBe(code);
  });
});

describe("findAlbum", () => {
  beforeEach(() => {
    itunes.mockReset().mockResolvedValue(null);
    deezer.mockReset().mockResolvedValue(null);
  });
  it("uses an exact match from either provider", async () => {
    itunes.mockResolvedValue({ artist: "Other", title: "Song", album: "Wrong" });
    deezer.mockResolvedValue({ artist: "ARTIST", title: "song", album: "Right" });
    await expect(findAlbum("Artist", "Song")).resolves.toBe("Right");
  });
  it("ignores the original song when the track is a remix", async () => {
    itunes.mockResolvedValue({ artist: "Artist", title: "Song", album: "Original" });
    await expect(findAlbum("Artist", "Song (Remix)")).resolves.toBeUndefined();
  });
});
