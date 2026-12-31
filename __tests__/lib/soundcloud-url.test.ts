import { describe, expect, it } from "vitest";
import { detectSource } from "@/lib/serverUtils";
import { isSoundcloudUrl, normalizeSoundcloudTrackUrl } from "@/lib/soundcloud-url";

describe("normalizeSoundcloudTrackUrl", () => {
  it.each([
    ["https://soundcloud.com/artist/my-track", "https://soundcloud.com/artist/my-track"],
    ["https://www.soundcloud.com/artist/my-track/", "https://soundcloud.com/artist/my-track"],
    ["https://m.soundcloud.com/artist/my_track#t=0:30", "https://soundcloud.com/artist/my_track"],
    [
      " https://soundcloud.com/artist/track?in=artist/sets/album&si=abc&utm_source=clipboard ",
      "https://soundcloud.com/artist/track",
    ],
    ["https://soundcloud.com/artist/track/s-AbC12", "https://soundcloud.com/artist/track/s-AbC12"],
    ["https://on.soundcloud.com/AbC123xyz?x=1", "https://on.soundcloud.com/AbC123xyz"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeSoundcloudTrackUrl(input)).toBe(expected);
    expect(detectSource(input)).toBe("soundcloud");
  });

  it.each([
    "https://soundcloud.com/artist",
    "https://soundcloud.com/artist/sets/album",
    "https://soundcloud.com/artist/sets",
    "https://soundcloud.com/artist/likes",
    "https://soundcloud.com/artist/track/recommended",
    "https://soundcloud.com/search/sounds?q=x",
    "https://soundcloud.com/discover/sets/charts-top:all",
    "https://soundcloud.com/",
    "https://on.soundcloud.com/",
  ])("refuses %s, still recognised as SoundCloud", (input) => {
    expect(normalizeSoundcloudTrackUrl(input)).toBeNull();
    expect(detectSource(input)).toBeNull();
    expect(isSoundcloudUrl(input)).toBe(true);
  });

  it.each([
    "http://soundcloud.com/artist/track",
    "https://soundcloud.com.evil.test/artist/track",
    "https://evil.test/soundcloud.com/artist/track",
    "https://soundcloud.com@evil.test/artist/track",
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "soundcloud artist track",
  ])("is not SoundCloud: %s", (input) => {
    expect(normalizeSoundcloudTrackUrl(input)).toBeNull();
    expect(isSoundcloudUrl(input)).toBe(false);
  });
});
