import { spawn } from "node:child_process";
import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { intEnv } from "@/lib/env";
import {
  classifyInstagramError,
  getInstagramEntries,
  type InstagramEntry,
  InstagramError,
} from "@/lib/instagram-post";
import { getMediaLimits } from "@/lib/media-limits";
import { getLog } from "@/lib/request-context";
import { TtlCache } from "@/lib/youtube-info-cache";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";
import { getCookiesArgs } from "@/lib/ytdlp-cookies";

/**
 * Every request to Instagram goes through here. Instagram limits anonymous access per IP
 * and answers with a login wall once the limit is passed, so we ask as little as possible:
 * - one extraction per post: the page and the downloads share it (media URLs inside stay
 *   valid for hours), and downloads only talk to Instagram's CDN;
 * - INSTAGRAM_MAX_PER_HOUR extractions per sliding hour, all users together (0 = off);
 * - once Instagram blocks us, no request at all for INSTAGRAM_COOLDOWN_S (0 = off).
 */

const INFO_TTL_MS = 30 * 60 * 1000;
const INFO_TIMEOUT_MS = 60_000;
const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";

type State = { dumps: TtlCache<InstagramEntry>; extractions: number[]; blockedUntil: number };

function newState(): State {
  return { dumps: new TtlCache(INFO_TTL_MS, 100), extractions: [], blockedUntil: 0 };
}

// On globalThis: Next.js can load this module once per bundle (server action / API route),
// which would split the cache and double the limits.
const store = globalThis as typeof globalThis & { __instagramState?: State };
store.__instagramState ??= newState();

function getState(): State {
  store.__instagramState ??= newState();
  return store.__instagramState;
}

/** Throws when we must not contact Instagram now; otherwise counts one extraction. */
function takeExtractionSlot(now = Date.now()): void {
  const state = getState();
  if (state.blockedUntil > now) throw new InstagramError("INSTAGRAM_BLOCKED");

  state.extractions = state.extractions.filter((t) => now - t < HOUR_MS);
  const max = getMediaLimits("instagram").enabled ? intEnv("INSTAGRAM_MAX_PER_HOUR", 60) : 0;
  if (max > 0 && state.extractions.length >= max) {
    void trackServer("download_limit_reached", { source: "instagram", reason: "global" });
    throw new InstagramError("INSTAGRAM_BUSY");
  }
  state.extractions.push(now);
}

class YtDlpError extends Error {
  constructor(
    code: number | null,
    readonly stderr: string
  ) {
    super(`yt-dlp exited with code ${code}`);
  }
}

function runYtDlp(args: string[], timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    // Own process group (POSIX), so a timeout also stops the ffmpeg yt-dlp may have started.
    const ownGroup = process.platform !== "win32";
    const proc = spawn(getYtDlpBinaryPath(), args, { detached: ownGroup });
    const stdout: Buffer[] = [];
    let stderr = "";
    let timedOut = false;

    const timeout = setTimeout(() => {
      timedOut = true;
      try {
        if (ownGroup && proc.pid) process.kill(-proc.pid, "SIGKILL");
        else proc.kill("SIGKILL");
      } catch {
        // already gone
      }
    }, timeoutMs);

    proc.stdout.on("data", (d: Buffer) => stdout.push(d));
    proc.stderr.on("data", (d: Buffer) => {
      stderr = (stderr + d.toString()).slice(-8000);
    });
    proc.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });
    proc.on("close", (code) => {
      clearTimeout(timeout);
      if (timedOut) return reject(new Error(`yt-dlp timed out after ${timeoutMs / 1000}s`));
      if (code === 0) return resolve(Buffer.concat(stdout).toString());

      getLog("instagram").error({ exitCode: code, stderr: stderr.trim() }, "yt-dlp failed");
      reject(new YtDlpError(code, stderr));
    });
  });
}

/** yt-dlp JSON of a post. `url` must be canonical (see canonicalInstagramUrl). */
export function getInstagramDump(url: string): Promise<InstagramEntry> {
  return getState().dumps.get(url, async () => {
    takeExtractionSlot();
    try {
      const stdout = await runYtDlp(
        [
          "-J",
          // Photos have no video format: still return their images
          "--ignore-no-formats-error",
          ...getCookiesArgs(),
          "--",
          url,
        ],
        INFO_TIMEOUT_MS
      );
      return JSON.parse(stdout) as InstagramEntry;
    } catch (err) {
      const code = err instanceof YtDlpError ? classifyInstagramError(err.stderr) : null;
      if (code === "INSTAGRAM_BLOCKED") {
        const cooldownMs = intEnv("INSTAGRAM_COOLDOWN_S", 900) * 1000;
        getState().blockedUntil = Date.now() + cooldownMs;
        getLog("instagram").error({ cooldownMs }, "Instagram blocks this server — pausing");
        // Once per block, not once per request refused during the pause
        void trackServer("download_limit_reached", { source: "instagram", reason: "blocked" });
      }
      throw code ? new InstagramError(code) : err;
    }
  });
}

export type InstagramFormat = "mp4" | "mp3";

/** Downloads one video of a post to `<workDir>/<name>.<format>` and returns that path. */
export async function downloadInstagramVideo(opts: {
  url: string;
  item: number;
  format: InstagramFormat;
  ffmpegPath: string;
  workDir: string;
  name: string;
}): Promise<string> {
  const entry = getInstagramEntries(await getInstagramDump(opts.url))[opts.item - 1];
  if (!entry?.formats?.length) throw new Error("No video at this position in the post");

  const infoPath = path.join(opts.workDir, `${opts.name}.info.json`);
  // Without webpage_url, a failed download can't make yt-dlp extract the whole post again.
  await fs.promises.writeFile(infoPath, JSON.stringify({ ...entry, webpage_url: undefined }));

  const formatArgs =
    opts.format === "mp3"
      ? ["-f", "ba/b", "-x", "--audio-format", "mp3", "--audio-quality", "192K"]
      : // H.264 first: Instagram's VP9 renditions don't play everywhere
        ["-f", "bv*+ba/b/bv*", "-S", "vcodec:h264,res,acodec:aac", "--merge-output-format", "mp4"];

  try {
    await runYtDlp(
      [
        "--load-info-json",
        infoPath,
        ...formatArgs,
        "--no-progress",
        "--max-filesize",
        MAX_FILESIZE,
        "--ffmpeg-location",
        opts.ffmpegPath,
        "-o",
        path.join(opts.workDir, `${opts.name}.%(ext)s`),
      ],
      DOWNLOAD_TIMEOUT_MS
    );
  } finally {
    await fs.promises.rm(infoPath, { force: true });
  }

  const outPath = path.join(/*turbopackIgnore: true*/ opts.workDir, `${opts.name}.${opts.format}`);
  // --max-filesize skips the download with exit code 0
  if (!fs.existsSync(/*turbopackIgnore: true*/ outPath))
    throw new Error("yt-dlp finished without the expected file");
  return outPath;
}

/** Test helper. */
export function _resetInstagramClient(): void {
  store.__instagramState = newState();
}
