import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { getLog } from "@/lib/request-context";
import { cleanFiles } from "@/lib/route-utils";
import { SOUNDCLOUD_FORMAT, type SoundcloudTrack } from "@/lib/soundcloud-info";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";

const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";
/** Per step. SoundCloud hosts multi-hour DJ sets, longer than the usual song. */
const STEP_TIMEOUT_MS = 10 * 60 * 1000;

/** Runs a process to completion. Rejects only once it has stopped writing its output. */
function run(bin: string, args: string[], label: string): Promise<void> {
  const log = getLog("soundcloud-download");
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    let timedOut = false;
    proc.stderr.on("data", (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-4000);
    });
    const timer = setTimeout(() => {
      timedOut = true;
      proc.kill("SIGKILL");
    }, STEP_TIMEOUT_MS);
    proc.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timer);
      const durationMs = Date.now() - startTime;
      if (code === 0) {
        log.info({ proc: label, durationMs }, `${label} complete`);
        resolve();
        return;
      }
      log.error({ proc: label, exitCode: code, timedOut, durationMs, stderr }, `${label} failed`);
      reject(
        new Error(
          timedOut
            ? `${label} timed out after ${STEP_TIMEOUT_MS / 1000}s`
            : `${label} exited with code ${code}: ${stderr.trim().split("\n").at(-1) ?? ""}`
        )
      );
    });
  });
}

/** Downloads a track and converts it to `outPath`. The source file is always removed. */
export async function downloadSoundcloudAudio(
  trackUrl: string,
  outPath: string,
  ffmpegPath: string,
  format: "mp3" | "wav",
  track: SoundcloudTrack
): Promise<void> {
  const sourcePath = `${outPath}.src`;
  try {
    await run(
      getYtDlpBinaryPath(),
      [
        "--no-warnings",
        "--no-progress",
        "--no-playlist",
        "--max-filesize",
        MAX_FILESIZE,
        // Tracks are usually served as HLS: many small segments
        "--concurrent-fragments",
        "4",
        "-f",
        SOUNDCLOUD_FORMAT,
        "-o",
        sourcePath,
        trackUrl,
      ],
      "yt-dlp"
    );
    // yt-dlp exits 0 without a file when --max-filesize is exceeded
    if (!fs.existsSync(sourcePath)) throw new Error("yt-dlp produced no file");

    await run(
      ffmpegPath,
      [
        "-nostdin",
        "-i",
        sourcePath,
        "-map",
        "0:a:0",
        "-map_metadata",
        "-1",
        ...(format === "wav"
          ? ["-codec:a", "pcm_s16le", "-ar", "44100"]
          : ["-codec:a", "libmp3lame", "-q:a", "2"]),
        "-metadata",
        `title=${track.title}`,
        "-metadata",
        `artist=${track.artist}`,
        "-y",
        outPath,
      ],
      "ffmpeg"
    );
  } finally {
    cleanFiles([sourcePath, `${sourcePath}.part`, `${sourcePath}.ytdl`]);
  }
}
