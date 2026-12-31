import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import path from "node:path";
import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { DownloadBusyError, type QuotaDenied, quotaResponse } from "@/lib/download-gate";
import { embedId3Tags } from "@/lib/embed-id3";
import { respondWithFile } from "@/lib/file-response";
import { fetchLyrics } from "@/lib/lyrics";
import { getMediaGate } from "@/lib/media-limits";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { cleanFiles, TEMP_DIR } from "@/lib/route-utils";
import { getServerConf } from "@/lib/server-conf";
import { siteConfig } from "@/lib/site-config";
import { downloadSoundcloudAudio } from "@/lib/soundcloud-download";
import { findAlbum, getSoundcloudTrack, SoundcloudError } from "@/lib/soundcloud-info";
import { normalizeSoundcloudTrackUrl } from "@/lib/soundcloud-url";

const FORMATS = ["mp3", "wav", "library-ready"] as const;
type SoundcloudFormat = (typeof FORMATS)[number];

const isFormat = (value: string): value is SoundcloudFormat =>
  (FORMATS as readonly string[]).includes(value);

function refuse(trackUrl: string, denied: QuotaDenied): Response {
  getLog("soundcloud").warn({ url: trackUrl, reason: denied.reason }, "Download limit reached");
  void trackServer("download_limit_reached", {
    source: "soundcloud",
    reason: denied.reason,
    route: "soundcloud",
  });
  return quotaResponse("DOWNLOAD_QUOTA", denied);
}

/** Counts the download against the quotas and waits for a slot. Throws when it fails. */
async function downloadWithinLimits(
  ipHash: string,
  download: () => Promise<void>
): Promise<QuotaDenied | null> {
  const gate = getMediaGate("soundcloud");
  const quota = gate.consume(ipHash);
  if (!quota.ok) return { reason: quota.reason, retryAfterSec: quota.retryAfterSec };
  try {
    await gate.withSlot(download);
    return null;
  } catch (err) {
    if (err instanceof DownloadBusyError) {
      quota.release();
      return { reason: "busy", retryAfterSec: 60 };
    }
    quota.refund();
    throw err;
  }
}

/** GET ?url=<track>&format=mp3|wav|library-ready */
export async function GET(request: Request) {
  const ipHash = hashIp(getClientIp(request));

  return runWithRequestContext(generateReqId(), ipHash, async () => {
    const log = getLog("soundcloud");
    const requestStart = Date.now();
    const params = new URL(request.url).searchParams;
    const url = params.get("url");
    const format = params.get("format") ?? "mp3";

    log.info({ url, format }, "SoundCloud download request received");

    const guard = guardApiRequest(request);
    if (guard) return guard;

    if (!siteConfig.enableSoundcloud) return new Response("Gone", { status: 410 });
    if (!url) return new Response("Missing url parameter", { status: 400 });
    if (!isFormat(format)) return new Response("Invalid format", { status: 400 });

    const trackUrl = normalizeSoundcloudTrackUrl(url);
    if (!trackUrl) return new Response("Invalid SoundCloud track URL", { status: 400 });

    let ffmpegPath: string;
    try {
      ({ ffmpegPath } = await getServerConf());
    } catch (err) {
      log.error({ err }, "Server configuration unavailable");
      return new Response("Server configuration error", { status: 500 });
    }
    if (!ffmpegPath) return new Response("Server configuration error", { status: 500 });

    const ext = format === "wav" ? "wav" : "mp3";
    const outPath = path.join(TEMP_DIR, "source", `soundcloud_${randomUUID()}.${ext}`);

    try {
      const track = await getSoundcloudTrack(trackUrl);
      const { artist, title } = track;

      const denied = await downloadWithinLimits(ipHash, () =>
        downloadSoundcloudAudio(trackUrl, outPath, ffmpegPath, ext, track)
      );
      if (denied) return refuse(trackUrl, denied);

      const [album, lyrics] = await Promise.all([
        format === "library-ready" ? findAlbum(artist, title) : undefined,
        format === "library-ready"
          ? fetchLyrics({ artist, title, duration: track.duration }).catch(() => null)
          : null,
      ]);

      if (ext === "mp3") {
        // SoundCloud's own data comes first: many tracks (remixes, demos, mixes) exist
        // nowhere else, and a lookup would tag them as another song.
        await embedId3Tags(outPath, {
          metadata: {
            title,
            artist,
            album,
            year: track.year,
            genre: track.genre,
            coverUrl: track.covers[0],
          },
          coverFallbacks: track.covers.slice(1),
          sylt: lyrics?.sylt,
          plainLyrics: lyrics?.plain,
          lyricsLanguage: lyrics?.language,
        });
      }

      const fileSizeBytes = fs.statSync(outPath).size;
      const totalMs = Date.now() - requestStart;
      log.info(
        { url: trackUrl, format, fileSizeBytes, totalMs, hasAlbum: !!album, hasLyrics: !!lyrics },
        "Sending SoundCloud response"
      );

      void trackServer(
        "download_completed",
        {
          source: "soundcloud",
          format,
          title: track.rawTitle,
          file_size_bytes: fileSizeBytes,
          total_ms: totalMs,
        },
        {
          url: "/api/download/soundcloud",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );

      return respondWithFile(request, {
        path: outPath,
        title: track.rawTitle,
        ext,
        contentType: ext === "wav" ? "audio/wav" : "audio/mpeg",
        deleteAfter: true,
      });
    } catch (err) {
      cleanFiles([outPath]);
      const totalMs = Date.now() - requestStart;
      if (err instanceof SoundcloudError) {
        log.warn({ url: trackUrl, code: err.code, totalMs }, "SoundCloud track not downloadable");
        return Response.json({ error: err.code }, { status: 422 });
      }
      log.error({ err, url: trackUrl, format, totalMs }, "SoundCloud download failed");
      return new Response("An error occurred while processing", { status: 500 });
    }
  });
}
