import { searchDeezerByQuery } from "@/lib/metadata/providers/deezer";
import { searchItunesByQuery } from "@/lib/metadata/providers/itunes";
import { selectYtDlpPath } from "@/lib/serverUtils";
import { TtlCache, withTimeout } from "@/lib/youtube-info-cache";

/** yt-dlp fields we use. `artists` comes from the track's publisher metadata, when filled in. */
export interface SoundcloudDump {
  _type?: string;
  title?: string;
  uploader?: string;
  artists?: string[];
  genres?: string[];
  duration?: number;
  thumbnail?: string;
  thumbnails?: Array<{ id?: string; url: string }>;
  release_date?: string;
  upload_date?: string;
  formats?: Array<{ format_id: string }>;
}

export interface SoundcloudTrack {
  /** Title as shown on SoundCloud */
  rawTitle: string;
  title: string;
  artist: string;
  uploader: string;
  genre?: string;
  year?: number;
  duration: number;
  /** 500×500, light enough for the page */
  thumbnail?: string;
  /** Best first */
  covers: string[];
}

export type SoundcloudErrorCode =
  "SOUNDCLOUD_NOT_TRACK" | "SOUNDCLOUD_PROTECTED" | "SOUNDCLOUD_NOT_FOUND";

export class SoundcloudError extends Error {
  constructor(readonly code: SoundcloudErrorCode) {
    super(code);
  }
}

/**
 * Never pick a "preview" format: subscriber-only (Go+) tracks expose nothing but a
 * 30-second extract, which must not be served as if it were the track.
 */
export const SOUNDCLOUD_FORMAT = "ba[format_id!*=preview]";

export function classifySoundcloudError(text: string): SoundcloudErrorCode | null {
  if (/DRM protected/i.test(text)) return "SOUNDCLOUD_PROTECTED";
  if (/HTTP Error 404/i.test(text)) return "SOUNDCLOUD_NOT_FOUND";
  return null;
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Uploads are often titled "Artist - Title" by a label or a fan account, so the
 * uploader is only the last resort. Unlike for YouTube, nothing is stripped from the
 * title: "(Remix)", "(Live)" or "(Edit)" identify the track on SoundCloud.
 */
export function splitArtistTitle(
  rawTitle: string,
  uploader: string,
  publisherArtist?: string
): { artist: string; title: string } {
  const match = rawTitle.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (publisherArtist) {
    const title = match && same(match[1], publisherArtist) ? match[2].trim() : rawTitle;
    return { artist: publisherArtist, title };
  }
  if (match) return { artist: match[1].trim(), title: match[2].trim() };
  return { artist: uploader, title: rawTitle };
}

export function toSoundcloudTrack(dump: SoundcloudDump): SoundcloudTrack {
  // A short link can lead to a playlist or a profile
  if (dump._type === "playlist") throw new SoundcloudError("SOUNDCLOUD_NOT_TRACK");
  const formats = dump.formats ?? [];
  if (!formats.some((f) => !f.format_id.includes("preview"))) {
    throw new SoundcloudError("SOUNDCLOUD_PROTECTED");
  }

  const rawTitle = dump.title?.trim() || "Unknown title";
  const uploader = dump.uploader?.trim() || "Unknown artist";
  const byId = (id: string) => dump.thumbnails?.find((t) => t.id === id)?.url;
  const medium = byId("t500x500");
  const year = Number((dump.release_date ?? dump.upload_date)?.slice(0, 4));

  return {
    rawTitle,
    ...splitArtistTitle(rawTitle, uploader, dump.artists?.[0]?.trim()),
    uploader,
    genre: dump.genres?.[0],
    year: year || undefined,
    duration: dump.duration ?? 0,
    thumbnail: medium ?? dump.thumbnail,
    covers: [...new Set([byId("original"), medium, dump.thumbnail])].filter(
      (url): url is string => !!url
    ),
  };
}

/**
 * SoundCloud has no album field. Only an exact artist + title match is trusted: a remix
 * or a cover would otherwise get the album of the original song.
 */
export async function findAlbum(artist: string, title: string): Promise<string | undefined> {
  const query = `${artist} ${title}`;
  const results = await Promise.all([searchItunesByQuery(query), searchDeezerByQuery(query)]);
  return results.find((r) => r?.artist && r.title && same(r.artist, artist) && same(r.title, title))
    ?.album;
}

const LOAD_TIMEOUT_MS = 60_000;
const cache = new TtlCache<SoundcloudTrack>(10 * 60 * 1000, 200);

/** Track info, shared for 10 min between the /fetch page and the download route. */
export function getSoundcloudTrack(trackUrl: string): Promise<SoundcloudTrack> {
  return cache.get(trackUrl, async () => {
    try {
      const dump = await withTimeout(
        selectYtDlpPath()(trackUrl, {
          // Not dumpJson: a playlist behind a short link would print one object per track
          dumpSingleJson: true,
          flatPlaylist: true,
          noWarnings: true,
        }) as unknown as Promise<SoundcloudDump>,
        LOAD_TIMEOUT_MS,
        "SoundCloud info"
      );
      return toSoundcloudTrack(dump);
    } catch (err) {
      if (err instanceof SoundcloudError) throw err;
      const { stderr } = err as { stderr?: string };
      const code = classifySoundcloudError(stderr || String(err));
      throw code ? new SoundcloudError(code) : err;
    }
  });
}
