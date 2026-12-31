import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { getLog } from "@/lib/request-context";
import { TWITTER_YTDLP_ARGS } from "@/lib/twitter";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";

function run(
  bin: string,
  args: string[],
  opts: { name: string; timeoutMs?: number }
): Promise<void> {
  return new Promise((resolve, reject) => {
    const log = getLog("twitter-download");
    const startTime = Date.now();
    const proc = spawn(bin, args);

    const stderrChunks: Buffer[] = [];
    proc.stderr?.on("data", (d: Buffer) => stderrChunks.push(d));
    // Drain stdout: a full pipe would block the process
    proc.stdout?.resume();

    const timeout = opts.timeoutMs
      ? setTimeout(() => {
          proc.kill();
          log.error({ timeoutMs: opts.timeoutMs }, `${opts.name} timed out`);
          reject(new Error(`${opts.name} timed out`));
        }, opts.timeoutMs)
      : undefined;

    proc.on("error", (err) => {
      clearTimeout(timeout);
      log.error({ err }, `${opts.name} process error`);
      reject(err);
    });

    proc.on("close", (code) => {
      clearTimeout(timeout);
      const durationMs = Date.now() - startTime;
      if (code !== 0) {
        const stderr = Buffer.concat(stderrChunks)
          .toString()
          .trim()
          .split("\n")
          .slice(-5)
          .join(" | ");
        log.error({ exitCode: code, durationMs, stderr }, `${opts.name} failed`);
        reject(new Error(`${opts.name} exited with code ${code}`));
        return;
      }
      log.info({ durationMs }, `${opts.name} complete`);
      resolve();
    });
  });
}

/** Downloads one stream of an X post with yt-dlp. `url` must be the canonical post URL. */
export async function downloadTwitterToFile(
  url: string,
  formatSelector: string,
  outputPath: string,
  ffmpegPath: string
): Promise<void> {
  getLog("twitter-download").info({ url, formatSelector, outputPath }, "Starting yt-dlp");
  await run(
    getYtDlpBinaryPath(),
    [
      "--no-check-certificates",
      "--no-warnings",
      ...TWITTER_YTDLP_ARGS,
      "--max-filesize",
      MAX_FILESIZE,
      "--ffmpeg-location",
      ffmpegPath,
      "--merge-output-format",
      "mp4",
      "-f",
      formatSelector,
      "-o",
      outputPath,
      url,
    ],
    { name: "yt-dlp", timeoutMs: DOWNLOAD_TIMEOUT_MS }
  );
  // yt-dlp exits with 0 when it skips a file over --max-filesize
  if (!fs.existsSync(outputPath)) throw new Error("yt-dlp produced no file");
}

export function extractMp3(
  ffmpegPath: string,
  inputPath: string,
  outputPath: string
): Promise<void> {
  return run(
    ffmpegPath,
    ["-i", inputPath, "-vn", "-acodec", "libmp3lame", "-ab", "192k", "-y", outputPath],
    { name: "ffmpeg" }
  );
}
