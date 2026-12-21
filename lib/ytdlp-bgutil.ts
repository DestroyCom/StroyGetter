import { getYoutubeYtDlpArgs, getYoutubeYtDlpOpt } from "@/lib/youtube-network";

/**
 * yt-dlp args shared by every YouTube call: the bgutil PO token provider
 * (when BGUTIL_BASE_URL is set) plus the YouTube network settings
 * (JS runtime, YOUTUBE_PROXY, YTDLP_FORCE_IPV4 — see lib/youtube-network.ts).
 * Use only for YouTube URLs: TikTok/Twitch must keep the server's own IP.
 */
export function getBgutilArgs(): string[] {
  const url = process.env.BGUTIL_BASE_URL;
  const pot = url ? ["--extractor-args", `youtubepot-bgutilhttp:base_url=${url}`] : [];
  return [...pot, ...getYoutubeYtDlpArgs()];
}

export function getBgutilOpt(): ReturnType<typeof getYoutubeYtDlpOpt> & {
  extractorArgs?: string;
} {
  const url = process.env.BGUTIL_BASE_URL;
  return {
    ...(url ? { extractorArgs: `youtubepot-bgutilhttp:base_url=${url}` } : {}),
    ...getYoutubeYtDlpOpt(),
  };
}
