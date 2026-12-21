import * as fs from "node:fs";
import path from "node:path";

export const TEMP_DIR = path.join(
  process.env.NODE_ENV === "production" ? "/temp/stroygetter" : "./temp"
);

export function cleanFiles(paths: string[]): void {
  for (const p of paths) {
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }
}

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    /['()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

/**
 * `filename` is a plain-ASCII fallback; `filename*` (RFC 6266 / 5987) carries the
 * UTF-8 title, which every current browser uses when it saves a native download.
 */
export function buildContentDisposition(title: string, ext: string): string {
  const name = (title || ext).normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const ascii =
    name
      .replace(/[^\x20-\x7E]/g, "")
      .replace(/["\\/:*?<>|%;]/g, "_")
      .replace(/\s+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "") || ext;
  return `attachment; filename="${ascii}.${ext}"; filename*=UTF-8''${encodeRfc5987(`${name}.${ext}`)}`;
}
