import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { DownloadBusyError, type QuotaDenied } from "@/lib/download-gate";
import { classifyMediaError, MediaError } from "@/lib/media-errors";
import { getMediaGate } from "@/lib/media-limits";
import type { MediaRef } from "@/lib/media-ref";
import { prisma } from "@/lib/prisma";
import { getLog } from "@/lib/request-context";
import { TEMP_DIR } from "@/lib/route-utils";
import { ProcessError, runProcess } from "@/lib/run-process";
import { TWITTER_YTDLP_ARGS } from "@/lib/twitter";
import { getYtDlpBinaryPath } from "@/lib/ytdlp-binary";
import { getCookiesArgs } from "@/lib/ytdlp-cookies";

const DOWNLOAD_TIMEOUT_MS = 5 * 60 * 1000;
const MAX_FILESIZE = process.env.MAX_FILESIZE ?? "8G";

/** `File.quality` of the MP3. The colon keeps it apart from any Twitch format ID. */
const AUDIO_QUALITY = "audio:mp3";

export type MediaRequest = {
  ref: MediaRef;
  /** yt-dlp format selector. */
  format: string;
  title: string;
  /** Hashed IP of the caller: the one charged if this request starts the download. */
  ipHash: string;
} & (
  | { output: "video"; quality: string; ffmpegPath?: string }
  | { output: "audio"; ffmpegPath: string }
);

export type MediaResult =
  { kind: "file"; path: string; cacheHit: boolean } | ({ kind: "quota" } & QuotaDenied);

const inFlight = new Map<string, Promise<MediaResult>>();

/**
 * Cached file, or download it. Concurrent requests for the same file share one download,
 * registered before any await so none can slip between the cache lookup and the start.
 */
export async function getMediaFile(req: MediaRequest): Promise<MediaResult> {
  const quality = req.output === "audio" ? AUDIO_QUALITY : req.quality;
  const flightKey = `${req.ref.key} ${quality}`;

  const joinOrStart = () => {
    const existing = inFlight.get(flightKey);
    if (existing) return { pending: existing, joined: true };
    const pending = resolveFile(req, quality).finally(() => inFlight.delete(flightKey));
    inFlight.set(flightKey, pending);
    return { pending, joined: false };
  };

  for (;;) {
    const { pending, joined } = joinOrStart();
    const result = await pending;
    // A quota refusal belongs to the request that started the download: whoever joined it
    // tries again, until it gets a file or its own refusal.
    if (!joined || result.kind !== "quota" || result.reason === "busy") return result;
  }
}

async function resolveFile(req: MediaRequest, quality: string): Promise<MediaResult> {
  const log = getLog("media-download");
  const { ref } = req;

  const cached = await findCachedFile(ref.key, quality);
  if (cached) return { kind: "file", path: cached, cacheHit: true };

  const ext = req.output === "audio" ? "mp3" : "mp4";
  const name = req.output === "audio" ? "audio" : quality;
  const outPath = path.join(TEMP_DIR, "cached", `${ref.source}_${ref.id}_${name}.${ext}`);
  const workBase = `${ref.source}_${randomUUID()}`;
  const workPath = path.join(TEMP_DIR, "source", `${workBase}.${ext}`);

  let local = false;
  try {
    local = req.output === "audio" && (await extractFromCachedVideo(req, workPath));
    if (!local) {
      const denied = await downloadWithinLimits(req, workBase, workPath);
      if (denied) return { kind: "quota", ...denied };
    }
    await fs.promises.rename(workPath, outPath);
  } catch (err) {
    // The queue refused the conversion of a cached video
    if (err instanceof DownloadBusyError) return { kind: "quota", ...busy(ref.key) };
    throw err;
  } finally {
    await removeLeftovers(workBase);
  }

  await saveFileRecord(outPath, { key: ref.key, quality, title: req.title });
  log.info({ key: ref.key, quality, fromCachedVideo: local }, "Media file ready");
  return { kind: "file", path: outPath, cacheHit: false };
}

function busy(key: string): QuotaDenied {
  getLog("media-download").warn({ key }, "Download queue busy — request refused");
  return { reason: "busy", retryAfterSec: 60 };
}

/** Null once the file is at `workPath`, or why the limits refused the download. */
async function downloadWithinLimits(
  req: MediaRequest,
  workBase: string,
  workPath: string
): Promise<QuotaDenied | null> {
  const log = getLog("media-download");
  const gate = getMediaGate(req.ref.source);
  const quota = gate.consume(req.ipHash);
  if (!quota.ok) {
    log.warn({ key: req.ref.key, reason: quota.reason }, "Download limit reached");
    return { reason: quota.reason, retryAfterSec: quota.retryAfterSec };
  }

  try {
    await gate.withSlot(async () => {
      if (req.output === "video") {
        await runYtDlp(req, workPath);
        return;
      }
      const sourcePath = path.join(TEMP_DIR, "source", `${workBase}_src.mp4`);
      await runYtDlp(req, sourcePath);
      await extractMp3(req.ffmpegPath, sourcePath, workPath);
    });
    return null;
  } catch (err) {
    if (err instanceof DownloadBusyError) {
      quota.release();
      return busy(req.ref.key);
    }
    quota.refund();
    throw err;
  }
}

/** yt-dlp options that only apply to one source. */
function getSourceArgs(req: MediaRequest): string[] {
  if (req.ref.source !== "twitter") return getCookiesArgs();
  return [
    ...TWITTER_YTDLP_ARGS,
    // Some resolutions come as separate video and audio streams
    "--merge-output-format",
    "mp4",
    ...(req.ffmpegPath ? ["--ffmpeg-location", req.ffmpegPath] : []),
  ];
}

async function runYtDlp(req: MediaRequest, outPath: string): Promise<void> {
  try {
    await runProcess(
      getYtDlpBinaryPath(),
      [
        "--no-check-certificates",
        "--no-playlist",
        "--no-progress",
        "--max-filesize",
        MAX_FILESIZE,
        ...getSourceArgs(req),
        "-f",
        req.format,
        "-o",
        outPath,
        req.ref.url,
      ],
      { label: "yt-dlp", timeoutMs: DOWNLOAD_TIMEOUT_MS }
    );
  } catch (err) {
    const code = err instanceof ProcessError ? classifyMediaError(err.stderr) : null;
    throw code ? new MediaError(code) : err;
  }
  // yt-dlp exits 0 without a file when --max-filesize skips it
  if (!fs.existsSync(outPath)) throw new Error("yt-dlp finished without writing a file");
}

function extractMp3(ffmpegPath: string, input: string, output: string): Promise<void> {
  return runProcess(
    ffmpegPath,
    [
      "-nostdin",
      "-hide_banner",
      "-loglevel",
      "error",
      "-i",
      input,
      "-vn",
      "-acodec",
      "libmp3lame",
      "-ab",
      "192k",
      "-y",
      output,
    ],
    { label: "ffmpeg", timeoutMs: DOWNLOAD_TIMEOUT_MS }
  );
}

/**
 * MP3 from an MP4 of the same post that is already on disk: no request to the source, so no
 * quota, but ffmpeg still takes a slot. Throws `DownloadBusyError` when the queue is full.
 */
async function extractFromCachedVideo(
  req: MediaRequest & { output: "audio" },
  outPath: string
): Promise<boolean> {
  const videos = await prisma.file.findMany({
    where: { video: { url: req.ref.key }, quality: { not: AUDIO_QUALITY } },
    orderBy: { createdAt: "desc" },
  });
  const video = videos.find((f) => fs.existsSync(f.path));
  if (!video) return false;
  try {
    await getMediaGate(req.ref.source).withSlot(() =>
      extractMp3(req.ffmpegPath, video.path, outPath)
    );
    return true;
  } catch (err) {
    if (err instanceof DownloadBusyError) throw err;
    getLog("media-download").warn({ err, path: video.path }, "Cached video has no usable audio");
    return false;
  }
}

async function findCachedFile(key: string, quality: string): Promise<string | null> {
  const cached = await prisma.file.findFirst({
    where: { quality, video: { url: key } },
    orderBy: { createdAt: "desc" },
  });
  if (!cached) return null;
  if (fs.existsSync(cached.path)) return cached.path;
  await prisma.file.delete({ where: { id: cached.id } }).catch(() => {});
  return null;
}

async function saveFileRecord(
  filePath: string,
  data: { key: string; quality: string; title: string }
): Promise<void> {
  try {
    // A stale record may still own this path
    await prisma.file.deleteMany({ where: { path: filePath } });
    await prisma.file.create({
      data: {
        path: filePath,
        quality: data.quality,
        video: {
          connectOrCreate: {
            where: { url: data.key },
            create: { title: data.title, url: data.key },
          },
        },
      },
    });
  } catch (err) {
    // The file is there, it just won't be found next time
    getLog("media-download").warn({ err, filePath }, "Failed to save file record to DB");
  }
}

/** Includes what yt-dlp leaves behind after a failure (`.part`, `.ytdl`…). */
async function removeLeftovers(base: string): Promise<void> {
  const dir = path.join(TEMP_DIR, "source");
  const names = await fs.promises.readdir(dir).catch(() => [] as string[]);
  await Promise.all(
    names
      .filter((name) => name.startsWith(base))
      .map((name) => fs.promises.rm(path.join(dir, name), { force: true }).catch(() => {}))
  );
}
