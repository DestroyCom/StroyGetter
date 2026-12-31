/**
 * Integration tests — hit the real X/yt-dlp pipeline, logged out.
 * Run manually: pnpm test __tests__/integration/twitter-fetch.test.ts
 * Requires network access to X and a working yt-dlp binary.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getVideoInfos } from "@/functions/fetchVideoinfos";
import { getServerConf } from "@/lib/server-conf";
import { canonicalTwitterUrl, twitterFormatSelector } from "@/lib/twitter";
import { downloadTwitterToFile, extractMp3 } from "@/lib/twitter-download";

// Public post with a video, also used by yt-dlp's own tests
const VIDEO_URL = "https://twitter.com/starwars/status/665052190608723968";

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
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stroygetter-x-"));
      try {
        const url = canonicalTwitterUrl(VIDEO_URL) as string;
        const smallest = result.format.at(-1).formatId as string;
        const video = path.join(dir, "video.mp4");
        const mp3 = path.join(dir, "audio.mp3");
        await downloadTwitterToFile(url, twitterFormatSelector(smallest), video, ffmpegPath);
        expect(fs.statSync(video).size).toBeGreaterThan(10_000);
        await extractMp3(ffmpegPath, video, mp3);
        expect(fs.statSync(mp3).size).toBeGreaterThan(10_000);
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    },
    120_000
  );
});
