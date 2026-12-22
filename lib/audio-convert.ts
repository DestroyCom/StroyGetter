import { type ChildProcess, spawn } from "node:child_process";
import { getLog } from "@/lib/request-context";
import { isYoutubeBlockedText, YoutubeBlockedError } from "@/lib/youtube-blocked";
import { getBgutilArgs } from "@/lib/ytdlp-bgutil";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";
import { getCookiesArgs } from "@/lib/ytdlp-cookies";

const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";

// YouTube-only module: getBgutilArgs() (PO token, proxy…) must never be used for TikTok/Twitch.
const YT_DLP_FLAGS = [
  "--no-check-certificates",
  "--no-playlist",
  "--max-filesize",
  MAX_FILESIZE,
  "--add-header",
  "referer:youtube.com",
  "-f",
  "ba",
  "-o",
  "-",
];

const CONVERT_TIMEOUT_MS = 5 * 60 * 1000;

/**
 * Kills both processes if the conversion stalls. The caller rejects from ffmpeg's
 * "close" handler, so the output file is never removed while ffmpeg still writes it.
 */
function armTimeout(procs: ChildProcess[], log: ReturnType<typeof getLog>) {
  const state = { timedOut: false };
  const timer = setTimeout(() => {
    state.timedOut = true;
    log.error({ timeoutMs: CONVERT_TIMEOUT_MS }, "Audio conversion timed out — killing processes");
    for (const p of procs) p.kill("SIGKILL");
  }, CONVERT_TIMEOUT_MS);
  return { state, clear: () => clearTimeout(timer) };
}

function spawnFfmpeg(ffmpegPath: string, args: string[]) {
  return spawn(ffmpegPath, args);
}

/**
 * Collect stderr from a process and emit structured log lines.
 * `label` identifies which process (yt-dlp / ffmpeg).
 * Lines starting with common progress prefixes are emitted as debug,
 * error-like lines as warn/error.
 */
function hasExited(proc: ChildProcess): boolean {
  return proc.pid === undefined || proc.exitCode !== null || proc.signalCode !== null;
}

/** How long yt-dlp may keep running after ffmpeg finished before it is killed. */
const YTDLP_EXIT_GRACE_MS = 30_000;

/**
 * Resolves once `proc` has exited. `kill`: terminate it right away. Otherwise it is
 * killed after `graceMs`, and the result says so (`killed: true`).
 */
function waitForExit(
  proc: ChildProcess,
  kill: boolean,
  graceMs = YTDLP_EXIT_GRACE_MS
): Promise<{ killed: boolean }> {
  if (hasExited(proc)) return Promise.resolve({ killed: false });
  return new Promise((resolve) => {
    let killed = kill;
    const timer = kill
      ? null
      : setTimeout(() => {
          killed = true;
          proc.kill("SIGKILL");
        }, graceMs);
    proc.once("exit", () => {
      if (timer) clearTimeout(timer);
      resolve({ killed });
    });
    if (kill) proc.kill("SIGKILL");
  });
}

function logProcessStderr(
  stream: NodeJS.ReadableStream,
  label: string,
  log: ReturnType<typeof getLog>
): () => Promise<string> {
  const chunks: Buffer[] = [];
  stream.on("data", (d: Buffer) => chunks.push(d));
  stream.on("end", () => {
    const raw = Buffer.concat(chunks).toString().trim();
    if (!raw) return;
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of lines) {
      // FFmpeg progress noise — skip or trace
      if (/^(frame=|size=|time=|speed=|bitrate=|video:)/.test(line)) {
        log.trace({ proc: label, raw: line }, "ffmpeg progress");
        continue;
      }
      // yt-dlp download progress — skip
      if (/^\[download\]/.test(line)) {
        continue;
      }
      if (/error/i.test(line)) {
        log.error({ proc: label, raw: line }, `${label} stderr error`);
      } else if (/warn/i.test(line)) {
        log.warn({ proc: label, raw: line }, `${label} stderr warning`);
      } else {
        log.debug({ proc: label, raw: line }, `${label} stderr`);
      }
    }
  });
  // yt-dlp can fire "exit" before its last stderr chunks are read: wait for the
  // stream to end (bounded) before reading it, so the error line is there.
  const ended = new Promise<void>((resolve) => {
    stream.once("end", resolve);
    stream.once("close", resolve);
    stream.once("error", () => resolve());
  });
  return async () => {
    await Promise.race([ended, new Promise((r) => setTimeout(r, 2_000).unref())]);
    return Buffer.concat(chunks).toString();
  };
}

/** Plain audio download → MP3 (no tags). Used by the library-ready pipeline. */
export async function downloadAndConvertToMp3(
  url: string,
  mp3OutPath: string,
  ffmpegPath: string
): Promise<void> {
  const log = getLog("audio-convert");
  const ytDlpBin = getYtDlpBinaryPath();
  const startTime = Date.now();

  log.info(
    { url, outPath: mp3OutPath, fn: "downloadAndConvertToMp3" },
    "Starting yt-dlp → ffmpeg MP3 conversion"
  );

  await new Promise<void>((resolve, reject) => {
    const ytdlProc = spawn(ytDlpBin, [
      ...YT_DLP_FLAGS,
      ...getCookiesArgs(),
      ...getBgutilArgs(),
      url,
    ]);
    const ffmpegProc = spawnFfmpeg(ffmpegPath, [
      "-i",
      "pipe:0",
      "-codec:a",
      "libmp3lame",
      "-q:a",
      "2",
      "-y",
      mp3OutPath,
    ]);
    const watchdog = armTimeout([ytdlProc, ffmpegProc], log);
    // Settle only once yt-dlp has stopped too, so a caller holding a
    // concurrency slot never releases it while a yt-dlp process is still running.
    // yt-dlp's own failure (non-zero code or a signal we did not send): it wins over
    // ffmpeg's error, since ffmpeg exits 0 on EOF and would keep a truncated file.
    let ytdlpError: Error | null = null;
    let stoppingYtdlp = false;
    // finish() can run more than once (ffmpeg "error" then "close"): settle only once,
    // since the blocked-check below defers reject() until stderr has ended.
    let settled = false;
    const finish = (err?: Error) => {
      stoppingYtdlp = !!err;
      // On success, let yt-dlp report its own result (bounded by a grace period)
      void waitForExit(ytdlProc, !!err).then(({ killed }) => {
        if (settled) return;
        settled = true;
        const final =
          ytdlpError ??
          err ??
          (killed ? new Error("yt-dlp did not exit after ffmpeg finished") : undefined);
        if (final) {
          void ytdlpStderr().then((text) =>
            reject(isYoutubeBlockedText(text) ? new YoutubeBlockedError() : final)
          );
        } else resolve();
      });
    };
    ytdlProc.on("exit", (code, signal) => {
      if (code === 0 || stoppingYtdlp || watchdog.state.timedOut) return;
      ytdlpError = new Error(
        code !== null ? `yt-dlp exited with code ${code}` : `yt-dlp was terminated by ${signal}`
      );
      log.error({ exitCode: code, signal, url }, "yt-dlp did not exit cleanly");
      // Stop ffmpeg now instead of letting it finish a partial file
      if (!hasExited(ffmpegProc)) ffmpegProc.kill("SIGKILL");
    });

    ytdlProc.stdout.pipe(ffmpegProc.stdin);
    // EPIPE when ffmpeg exits early (error or watchdog kill) — the close handler reports it
    ffmpegProc.stdin.on("error", (err) => log.debug({ err }, "ffmpeg stdin closed early"));
    const ytdlpStderr = logProcessStderr(ytdlProc.stderr, "yt-dlp", log);
    logProcessStderr(ffmpegProc.stderr, "ffmpeg", log);
    ytdlProc.on("error", (err) => {
      log.error({ err }, "yt-dlp process error");
      void waitForExit(ffmpegProc, true).then(() => reject(err));
    });
    ffmpegProc.on("error", (err) => {
      log.error({ err }, "ffmpeg process error");
      finish(err);
    });
    ffmpegProc.on("close", (code) => {
      watchdog.clear();
      if (watchdog.state.timedOut) {
        finish(new Error(`Audio conversion timed out after ${CONVERT_TIMEOUT_MS / 1000}s`));
        return;
      }
      if (code !== 0) {
        log.error({ exitCode: code, url }, "ffmpeg exited with non-zero code");
        finish(new Error(`ffmpeg exited with code ${code}`));
      } else {
        log.info({ url, durationMs: Date.now() - startTime }, "MP3 conversion complete");
        finish();
      }
    });
  });
}

export interface AudioFfmpegTags {
  title: string;
  artist: string;
  year: string;
  genre: string;
  album: string;
}

export type AudioOutputFormat = "mp3" | "wav";

/**
 * Audio download → MP3 (or lossless-container WAV) with optional metadata
 * embedded via ffmpeg. Used by the basic audio route.
 * WAV has no standard cover-art slot, so `thumbPath` is ignored for it;
 * title/artist still land in the RIFF INFO chunk.
 */
export async function downloadAudioWithFfmpegTags(
  url: string,
  outPath: string,
  ffmpegPath: string,
  opts: { thumbPath?: string; tags?: AudioFfmpegTags; format?: AudioOutputFormat } = {}
): Promise<void> {
  const log = getLog("audio-convert");
  const format = opts.format ?? "mp3";
  const tags = opts.tags;
  const thumbPath = format === "mp3" ? opts.thumbPath : undefined;
  const ytDlpBin = getYtDlpBinaryPath();
  const startTime = Date.now();

  log.info(
    {
      url,
      outPath,
      format,
      hasThumb: !!thumbPath,
      hasTags: !!tags,
      fn: "downloadAudioWithFfmpegTags",
    },
    "Starting yt-dlp → ffmpeg audio conversion with tags"
  );

  const ffmpegArgs: string[] = [
    "-i",
    "pipe:0",
    ...(thumbPath ? ["-i", thumbPath] : []),
    "-map",
    "0:a",
    ...(thumbPath ? ["-map", "1:0"] : []),
    ...(format === "wav"
      ? ["-codec:a", "pcm_s16le", "-ar", "44100"]
      : ["-codec:a", "libmp3lame", "-q:a", "2"]),
    ...(thumbPath
      ? [
          "-id3v2_version",
          "3",
          "-metadata:s:v",
          "title=Album cover",
          "-metadata:s:v",
          "comment=Cover (front)",
        ]
      : []),
    ...(tags
      ? [
          "-metadata",
          `title=${tags.title}`,
          "-metadata",
          `artist=${tags.artist}`,
          "-metadata",
          `year=${tags.year}`,
          "-metadata",
          `genre=${tags.genre}`,
          "-metadata",
          `album=${tags.album}`,
        ]
      : []),
    "-y",
    outPath,
  ];

  await new Promise<void>((resolve, reject) => {
    const ytdlProc = spawn(ytDlpBin, [
      ...YT_DLP_FLAGS,
      ...getCookiesArgs(),
      ...getBgutilArgs(),
      url,
    ]);
    const ffmpegProc = spawnFfmpeg(ffmpegPath, ffmpegArgs);
    const watchdog = armTimeout([ytdlProc, ffmpegProc], log);
    // Settle only once yt-dlp has stopped too, so a caller holding a
    // concurrency slot never releases it while a yt-dlp process is still running.
    // yt-dlp's own failure (non-zero code or a signal we did not send): it wins over
    // ffmpeg's error, since ffmpeg exits 0 on EOF and would keep a truncated file.
    let ytdlpError: Error | null = null;
    let stoppingYtdlp = false;
    // finish() can run more than once (ffmpeg "error" then "close"): settle only once,
    // since the blocked-check below defers reject() until stderr has ended.
    let settled = false;
    const finish = (err?: Error) => {
      stoppingYtdlp = !!err;
      // On success, let yt-dlp report its own result (bounded by a grace period)
      void waitForExit(ytdlProc, !!err).then(({ killed }) => {
        if (settled) return;
        settled = true;
        const final =
          ytdlpError ??
          err ??
          (killed ? new Error("yt-dlp did not exit after ffmpeg finished") : undefined);
        if (final) {
          void ytdlpStderr().then((text) =>
            reject(isYoutubeBlockedText(text) ? new YoutubeBlockedError() : final)
          );
        } else resolve();
      });
    };
    ytdlProc.on("exit", (code, signal) => {
      if (code === 0 || stoppingYtdlp || watchdog.state.timedOut) return;
      ytdlpError = new Error(
        code !== null ? `yt-dlp exited with code ${code}` : `yt-dlp was terminated by ${signal}`
      );
      log.error({ exitCode: code, signal, url }, "yt-dlp did not exit cleanly");
      // Stop ffmpeg now instead of letting it finish a partial file
      if (!hasExited(ffmpegProc)) ffmpegProc.kill("SIGKILL");
    });

    ytdlProc.stdout.pipe(ffmpegProc.stdin);
    // EPIPE when ffmpeg exits early (error or watchdog kill) — the close handler reports it
    ffmpegProc.stdin.on("error", (err) => log.debug({ err }, "ffmpeg stdin closed early"));
    const ytdlpStderr = logProcessStderr(ytdlProc.stderr, "yt-dlp", log);
    logProcessStderr(ffmpegProc.stderr, "ffmpeg", log);
    ytdlProc.on("error", (err) => {
      log.error({ err }, "yt-dlp process error");
      void waitForExit(ffmpegProc, true).then(() => reject(err));
    });
    ffmpegProc.on("error", (err) => {
      log.error({ err }, "ffmpeg process error");
      finish(err);
    });
    ffmpegProc.on("close", (code) => {
      watchdog.clear();
      if (watchdog.state.timedOut) {
        finish(new Error(`Audio conversion timed out after ${CONVERT_TIMEOUT_MS / 1000}s`));
        return;
      }
      if (code !== 0) {
        log.error({ exitCode: code, url }, "ffmpeg exited with non-zero code");
        finish(new Error(`ffmpeg exited with code ${code}`));
      } else {
        log.info(
          {
            url,
            format,
            durationMs: Date.now() - startTime,
            hasThumb: !!thumbPath,
            title: tags?.title,
          },
          "Audio conversion with tags complete"
        );
        finish();
      }
    });
  });
}
