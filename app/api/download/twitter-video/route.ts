import { resolveTwitterRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";
import { siteConfig } from "@/lib/site-config";
import { isTwitterFormatId, TWITTER_BEST, twitterFormatSelector } from "@/lib/twitter";

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "twitter-video",
    enabled: siteConfig.enableTwitter,
    resolveRef: resolveTwitterRef,
    options: (params) => {
      const quality = params.get("quality") ?? "";
      if (quality !== TWITTER_BEST && !isTwitterFormatId(quality)) {
        return new Response("Invalid quality value", { status: 400 });
      }
      return {
        output: "video",
        format: twitterFormatSelector(quality),
        quality,
        trackAs: "twitter-video",
      };
    },
    filename: (_ref, title) => (title && sanitizeDownloadTitle(title)) || "X_Video",
  });
}
