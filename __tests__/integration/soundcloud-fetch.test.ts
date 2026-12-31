/**
 * Integration tests — hit the real SoundCloud/yt-dlp pipeline.
 * Run manually: pnpm test __tests__/integration/soundcloud-fetch.test.ts
 * Requires network access and a working yt-dlp binary.
 */
import { describe, expect, it } from "vitest";
import { getVideoInfos } from "@/functions/fetchVideoinfos";

// Used by yt-dlp's own test suite
const TRACK_URL = "https://soundcloud.com/giovannisarani/mezzo-valzer";

const itLocal = it.skipIf(!!process.env.CI);

describe("SoundCloud fetch integration — real network required", () => {
  itLocal(
    "getVideoInfos returns the details of a track",
    async () => {
      const result = await getVideoInfos(TRACK_URL);
      if ("error" in result) throw new Error(`Unexpected error: ${result.error}`);
      expect(result.video_details.title).toBe("Mezzo Valzer");
      expect(Number(result.video_details.duration)).toBe(180);
      expect(result.video_details.thumbnail).toMatch(/^https:\/\/[ai]1\.sndcdn\.com\//);
    },
    30_000
  );
});
