import { resolveTwitterRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";

// The audio-only stream when X has one, otherwise the best video (it contains the sound)
const TWITTER_AUDIO_FORMAT = "bestaudio/best";

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "twitter-audio",
    enabled: siteConfig.enableTwitter,
    resolveRef: resolveTwitterRef,
    options: () => ({ output: "audio", format: TWITTER_AUDIO_FORMAT, trackAs: "twitter-audio" }),
    filename: (_ref, title) => (title && sanitizeDownloadTitle(title)) || "X_Audio",
  });
}
