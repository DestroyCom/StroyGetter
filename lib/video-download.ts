import { spawn } from "node:child_process";
import * as fs from "node:fs";
import path from "node:path";
import { getLog } from "@/lib/request-context";
import { isYoutubeBlockedText, YoutubeBlockedError } from "@/lib/youtube-blocked";
import { getBgutilArgs } from "@/lib/ytdlp-bgutil";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";
import { getCookiesArgs } from "@/lib/ytdlp-cookies";

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";

const YT_DLP_BASE = [
  "--no-check-certificates",
  "--no-playlist",
  "--no-progress",
  "--max-filesize",
  MAX_FILESIZE,
  "--add-header",
  "referer:youtube.com",
];

/**
 * Video itag + best AAC audio, so the MP4 merge is a plain stream copy.
 * The itag comes from an earlier `yt-dlp -J`; YouTube can serve another client
 * (and other itags) on the download run, which used to fail with "Requested
 * format is not available". With a height, fall back to the best H.264 stream
 * of that exact height, then to any stream of that height.
 */
export function buildMergeFormat(formatItag: string, height?: number): string {
  const exact = [`${formatItag}+ba[ext=m4a]`, `${formatItag}+ba[acodec^=mp4a]`, `${formatItag}+ba`];
  if (!height) return exact.join("/");
  // Same height only: the merged file is cached under the requested quality.
  const h = `[height=${height}]`;
  return [...exact, `bv*${h}[vcodec^=avc1]+ba[ext=m4a]`, `bv*${h}+ba`, `b${h}`].join("/");
}

/** Removes `<base>*` leftovers (yt-dlp intermediates such as `.f137.mp4`, `.part`, `.temp`). */
function removeLeftovers(dir: string, base: string): void {
  try {
    for (const name of fs.readdirSync(dir)) {
      if (name.startsWith(base)) fs.rmSync(path.join(dir, name), { force: true });
    }
  } catch {
    // best effort
  }
}

/**
 * Downloads video + audio and merges them into `outPath` with a single yt-dlp
 * process (one YouTube extraction instead of one per stream). Intermediate
 * files live in `workDir`; the merged MP4 is moved to `outPath` only on success.
 */
export async function downloadAndMergeToFile(
  url: string,
  outPath: string,
  formatItag: string,
  ffmpegPath: string,
  workDir: string,
  height?: number
): Promise<void> {
  const log = getLog("video-download");
  const bin = getYtDlpBinaryPath();

  // Plain ASCII name without "%" — yt-dlp treats -o as an output template.
  const base = `merge_${formatItag}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const tmpOut = path.join(workDir, `${base}.mp4`);

  log.info({ url, formatItag, maxFilesize: MAX_FILESIZE }, "Starting yt-dlp download + merge");
  const startTime = Date.now();

  // Own process group (POSIX) so a timeout can stop yt-dlp *and* the ffmpeg merger it spawns.
  const ownGroup = process.platform !== "win32";
  const proc = spawn(
    bin,
    [
      ...YT_DLP_BASE,
      ...getCookiesArgs(),
      ...getBgutilArgs(),
      "-f",
      buildMergeFormat(formatItag, height),
      "--merge-output-format",
      "mp4",
      "--ffmpeg-location",
      ffmpegPath,
      "-o",
      tmpOut,
      url,
    ],
    { detached: ownGroup }
  );

  const killTree = () => {
    try {
      if (ownGroup && proc.pid) process.kill(-proc.pid, "SIGKILL");
      else proc.kill("SIGKILL");
    } catch {
      // already gone
    }
  };

  const stderrLines: string[] = [];
  proc.stderr.on("data", (d: Buffer) => {
    for (const line of d.toString().split("\n")) {
      const l = line.trim();
      if (l && !l.startsWith("[download]") && !l.startsWith("[info]")) stderrLines.push(l);
    }
    // keep memory bounded on chatty runs
    if (stderrLines.length > 200) stderrLines.splice(0, stderrLines.length - 200);
  });
  proc.stdout.resume();

  try {
    await new Promise<void>((resolve, reject) => {
      let timedOut = false;
      const timeout = setTimeout(() => {
        timedOut = true;
        log.error(
          { url, formatItag, timeoutMs: DOWNLOAD_TIMEOUT_MS },
          "yt-dlp download timed out — killing process group"
        );
        // Rejection happens on "close", once yt-dlp is gone, so cleanup doesn't race ffmpeg.
        killTree();
      }, DOWNLOAD_TIMEOUT_MS);

      proc.on("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });
      proc.on("close", (code) => {
        clearTimeout(timeout);
        for (const line of stderrLines) {
          if (/error/i.test(line)) log.error({ raw: line }, "yt-dlp error output");
          else log.warn({ raw: line }, "yt-dlp stderr");
        }
        if (timedOut) {
          // SIGKILL on the group also reaches ffmpeg; this is a no-op if it already exited.
          killTree();
          reject(new Error(`Download timed out after ${DOWNLOAD_TIMEOUT_MS / 1000}s`));
        } else if (code !== 0) {
          log.error({ exitCode: code, url, formatItag }, "yt-dlp exited with non-zero code");
          reject(
            isYoutubeBlockedText(stderrLines.join("\n"))
              ? new YoutubeBlockedError()
              : new Error(`yt-dlp exited with code ${code}`)
          );
        } else if (!fs.existsSync(tmpOut)) {
          reject(new Error("yt-dlp finished but the merged file is missing"));
        } else {
          resolve();
        }
      });
    });

    await fs.promises.rename(tmpOut, outPath);
  } finally {
    removeLeftovers(workDir, base);
  }

  const size = fs.existsSync(outPath) ? fs.statSync(outPath).size : 0;
  log.info(
    { url, formatItag, durationMs: Date.now() - startTime, mergedSizeBytes: size },
    "yt-dlp download + merge complete"
  );
}
