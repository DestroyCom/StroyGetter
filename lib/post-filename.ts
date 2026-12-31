/** Names of the files of a post with several photos or videos. Used by the browser. */

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/avif": "avif",
};

/** "jpg" for anything unknown: it is what TikTok and Instagram serve by default. */
export function imageExtension(mimeType: string): string {
  return IMAGE_EXTENSIONS[mimeType.split(";")[0]] ?? "jpg";
}

/** The position only shows when the post has several items. */
export function postItemName(postName: string, index: number, total: number): string {
  return total > 1 ? `${postName}-${index}` : postName;
}
