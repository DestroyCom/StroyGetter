import { resolveTwitchRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "twitch-video",
    enabled: siteConfig.enableTwitch,
    resolveRef: resolveTwitchRef,
    options: (params) => {
      const quality = params.get("quality");
      if (!quality) return new Response("Missing quality parameter", { status: 400 });
      // Strict allowlist: `quality` is the yt-dlp format ID ("1080", "portrait-720"), used as
      // an argument and in a file name. Rejects path traversal, options and selectors.
      if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$/.test(quality)) {
        return new Response("Invalid quality value", { status: 400 });
      }
      return { output: "video", format: quality, quality, trackAs: "twitch-video" };
    },
    filename: (_ref, title) => (title && sanitizeDownloadTitle(title)) || "Twitch_Video",
  });
}
