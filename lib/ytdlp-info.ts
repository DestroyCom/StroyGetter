import type { FormatData } from "@/lib/types";
import { getYtDlpInfo, type YtDlpInfoJson } from "@/lib/youtube-info-cache";

type RawFormat = {
  format_id: string;
  height?: number;
  format_note?: string;
  vcodec?: string;
  acodec?: string;
};

/** Keeps one H.264 video-only format per quality label, best first. */
export function extractVideoFormats(info: YtDlpInfoJson): FormatData[] {
  const rawFormats = (info as { formats?: RawFormat[] }).formats ?? [];

  const seen = new Set<string>();
  return rawFormats
    .filter((f) => f.vcodec?.startsWith("avc") && f.acodec === "none" && f.height)
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0))
    .reduce<FormatData[]>((acc, f) => {
      const itag = parseInt(f.format_id, 10);
      if (!Number.isFinite(itag)) return acc;
      const label = f.format_note || `${f.height}p`;
      if (!seen.has(label)) {
        seen.add(label);
        acc.push({ itag, qualityLabel: label });
      }
      return acc;
    }, []);
}

export async function getVideoFormats(videoId: string): Promise<FormatData[]> {
  return extractVideoFormats(await getYtDlpInfo(videoId));
}
