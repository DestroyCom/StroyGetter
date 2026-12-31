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
import { getTwitterPost, parseTwitterFile } from "@/lib/twitter-media";

// Public post with a video, also used by yt-dlp's own tests
const VIDEO_URL = "https://twitter.com/starwars/status/665052190608723968";

// Public post with photos only. Another one can be tried with X_PHOTO_URL.
const PHOTO_URL = process.env.X_PHOTO_URL ?? "https://x.com/BarackObama/status/266031293945503744";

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

  itLocal(
    "lists the photos of a public post, then downloads the first one",
    async () => {
      const post = await getTwitterPost(PHOTO_URL);
      if (!post) throw new Error("No photo found");
      const source = new URL(post.items[0].downloadUrl, "http://localhost").searchParams.get("url");
      const file = parseTwitterFile(source ?? "");
      const res = await fetch(file?.urls[0] ?? "");
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/^image\//);
    },
    30_000
  );
});
