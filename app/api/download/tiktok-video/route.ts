import { resolveTiktokRef } from "@/lib/media-ref";
import { handleMediaDownload } from "@/lib/media-route";
import { siteConfig } from "@/lib/site-config";
import { tiktokFilename } from "@/lib/tiktok-filename";
import { TIKTOK_ITAG } from "@/lib/types";

const FORMATS: Record<string, { format: string; quality: string }> = {
  [TIKTOK_ITAG.WATERMARK]: { format: "download", quality: "tiktok-watermark" },
  [TIKTOK_ITAG.NO_WATERMARK]: {
    format: "best[vcodec^=h264][format_id!=download]",
    quality: "tiktok-no-watermark",
  },
};

export function GET(request: Request) {
  return handleMediaDownload(request, {
    name: "tiktok-video",
    enabled: siteConfig.enableTiktok,
    resolveRef: resolveTiktokRef,
    options: (params) => {
      const selected = FORMATS[params.get("quality") ?? ""];
      if (!selected) {
        return new Response("Invalid quality. Use 301 (watermark) or 302 (no-watermark)", {
          status: 400,
        });
      }
      return { output: "video", ...selected, trackAs: selected.quality };
    },
    filename: tiktokFilename,
  });
}
