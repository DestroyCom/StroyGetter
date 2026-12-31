/**
 * Integration tests — hit the real X/yt-dlp pipeline, logged out.
 * Run manually: pnpm test __tests__/integration/twitter-fetch.test.ts
 * Requires network access to X and a working yt-dlp binary.
 */
import * as fs from "node:fs";
import { describe, expect, it } from "vitest";
import { getVideoInfos } from "@/functions/fetchVideoinfos";
import { getMediaFile } from "@/lib/media-download";
import { type MediaRef, resolveTwitterRef } from "@/lib/media-ref";
import { getServerConf } from "@/lib/server-conf";
import { twitterFormatSelector } from "@/lib/twitter";

// Public post with a 4 s video, with sound (checked against X on 2026-12-31)
const VIDEO_URL = "https://x.com/i/status/1577719286659006464";

const itLocal = it.skipIf(!!process.env.CI);

describe("X fetch integration — real network required", () => {
  itLocal(
    "lists the formats of a public post, then downloads video and audio",
    async () => {
      const result = await getVideoInfos(VIDEO_URL);
      if ("error" in result) throw new Error(`Unexpected error: ${result.error}`);

      expect(result.video_details.title).toBeTruthy();
      expect(result.video_details.author).toBeTruthy();
      expect(Number(result.video_details.duration)).toBeGreaterThan(0);
      expect(result.format.length).toBeGreaterThan(0);
      expect(result.hasAudio).toBe(true);

      const { ffmpegPath } = await getServerConf();
      const quality = result.format.at(-1).formatId as string;
      const base = {
        ref: resolveTwitterRef(VIDEO_URL) as MediaRef,
        title: "X test",
        ipHash: "test",
        ffmpegPath,
      };
      for (const file of [
        await getMediaFile({
          ...base,
          output: "video",
          quality,
          format: twitterFormatSelector(quality),
        }),
        await getMediaFile({ ...base, output: "audio", format: "bestaudio/best" }),
      ]) {
        if (file.kind !== "file") throw new Error(`Refused: ${file.reason}`);
        expect(fs.statSync(file.path).size).toBeGreaterThan(10_000);
      }
    },
    120_000
  );
});
