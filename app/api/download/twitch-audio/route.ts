import { resolveTwitchRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";

// Twitch clips only expose muxed streams (acodec reported as "unknown" by yt-dlp).
// bestaudio/best is the universal selector: picks a pure audio stream if one exists,
// otherwise falls back to the best muxed stream. ffmpeg then extracts audio.
const TWITCH_AUDIO_FORMAT = "bestaudio/best";

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "twitch-audio",
    enabled: siteConfig.enableTwitch,
    resolveRef: resolveTwitchRef,
    options: () => ({ output: "audio", format: TWITCH_AUDIO_FORMAT, trackAs: "twitch-audio" }),
    filename: (_ref, title) => (title && sanitizeDownloadTitle(title)) || "Twitch_Audio",
  });
}
