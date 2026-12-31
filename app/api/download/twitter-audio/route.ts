import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { respondWithFile } from "@/lib/file-response";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { cleanFiles, TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import { canonicalTwitterUrl } from "@/lib/twitter";
import { downloadTwitterToFile, extractMp3 } from "@/lib/twitter-download";

export async function GET(request: Request) {
  return runWithRequestContext(generateReqId(), hashIp(getClientIp(request)), async () => {
    const log = getLog("twitter-audio");
    const requestStart = Date.now();

    const guard = guardApiRequest(request);
    if (guard) return guard;

    if (!siteConfig.enableTwitter) return new Response("Gone", { status: 410 });

    const params = new URL(request.url).searchParams;
    const url = canonicalTwitterUrl(params.get("url") ?? "");
    if (!url) return new Response("Invalid X post URL", { status: 400 });

    log.info({ url }, "X audio download request received");

    const title = params.get("title") || "X Audio";
    const id = randomUUID();
    const sourcePath = path.join(TEMP_DIR, "source", `twitter_audio_src_${id}.mp4`);
    const mp3Path = path.join(TEMP_DIR, "source", `twitter_audio_${id}.mp3`);

    try {
      const { ffmpegPath } = await getServerConf();
      // The audio-only stream when X has one, otherwise the best video (it contains the sound)
      await downloadTwitterToFile(url, "bestaudio/best", sourcePath, ffmpegPath);
      await extractMp3(ffmpegPath, sourcePath, mp3Path);

      const fileSizeBytes = fs.statSync(mp3Path).size;
      const totalMs = Date.now() - requestStart;
      log.info({ url, fileSizeBytes, totalMs }, "Sending X audio response");

      void trackServer(
        "download_completed",
        {
          source: "twitter",
          format: "twitter-audio",
          title,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: "/api/download/twitter-audio",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      return respondWithFile(request, {
        path: mp3Path,
        title: sanitizeDownloadTitle(title) || "X_Audio",
        ext: "mp3",
        contentType: "audio/mpeg",
        deleteAfter: true,
      });
    } catch (err) {
      log.error({ err, url }, "X audio extraction failed");
      cleanFiles([mp3Path]);
      return new Response("An error occurred while processing", { status: 500 });
    } finally {
      cleanFiles([sourcePath]);
    }
  });
}
