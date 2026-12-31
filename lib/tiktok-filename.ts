import type { MediaRef } from "@/lib/media-ref";
import { sanitizeDownloadTitle } from "@/lib/serverUtils";

/** "@handle-title-videoId", without the parts that are unknown. */
export function tiktokFilename(ref: MediaRef, title: string | null): string {
  const videoId = /^\d+$/.test(ref.id) ? ref.id : null;
  return (
    [ref.handle, title && sanitizeDownloadTitle(title), videoId].filter(Boolean).join("-") ||
    "TikTok"
  );
}
