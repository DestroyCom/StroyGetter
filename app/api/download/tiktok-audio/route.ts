import { resolveTiktokRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { siteConfig } from "@/lib/site-config";
import { tiktokFilename } from "@/lib/tiktok-filename";

// Prefer a pure audio stream if available; fall back to best muxed stream with audio.
// The [acodec!=none] guard prevents downloading a video-only stream that would produce
// a silent MP3 after ffmpeg extraction.
const TIKTOK_AUDIO_FORMAT = "bestaudio[acodec!=none]/best[acodec!=none][format_id!=download]";

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "tiktok-audio",
    enabled: siteConfig.enableTiktok,
    resolveRef: resolveTiktokRef,
    options: () => ({ output: "audio", format: TIKTOK_AUDIO_FORMAT, trackAs: "tiktok-audio" }),
    filename: tiktokFilename,
  });
}
