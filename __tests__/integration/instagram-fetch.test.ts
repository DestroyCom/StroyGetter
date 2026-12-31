/**
 * Integration tests — hit the real Instagram/yt-dlp pipeline.
 * Run manually: pnpm test __tests__/integration/instagram-fetch.test.ts
 * Requires network access and a yt-dlp with curl_cffi (see docs/instagram.md).
 */
import { describe, expect, it } from "vitest";
import { getVideoInfos } from "@/functions/fetchVideoinfos";

// Posts of the official @instagram account, also used by yt-dlp's own tests
const REEL_URL = "https://www.instagram.com/reel/Chunk8-jurw/";
const CAROUSEL_URL = "https://www.instagram.com/p/BQ0eAlwhDrw/";

const itLocal = it.skipIf(!!process.env.CI);

describe("Instagram fetch integration — real network required", () => {
  itLocal(
    "returns one video with its cover for a reel",
    async () => {
      const result = await getVideoInfos(REEL_URL);
      if ("error" in result) throw new Error(`Unexpected error: ${result.error}`);

      expect(result.type).toBe("instagram");
      expect(result.video_details.author).toBeTruthy();
      expect(result.items).toHaveLength(1);
      expect(result.items[0].kind).toBe("video");
      expect(result.items[0].duration).toBeGreaterThan(0);
      expect(result.items[0].previewUrl).toContain("/api/download/instagram-image");
    },
    60_000
  );

  itLocal(
    "returns every item of a carousel",
    async () => {
      const result = await getVideoInfos(CAROUSEL_URL);
      if ("error" in result) throw new Error(`Unexpected error: ${result.error}`);
      expect(result.items.length).toBeGreaterThan(1);
    },
    60_000
  );
});
