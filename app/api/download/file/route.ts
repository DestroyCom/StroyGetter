import * as fs from "node:fs";
import { getPreparedFile, streamFile } from "@/lib/file-response";

/**
 * Serves a file prepared by a download route called with `prepare=1`.
 * The token is an unguessable, short-lived UUID, so no origin check or rate
 * limit here: this is a plain browser navigation (native download manager).
 */
export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const spec = getPreparedFile(token);
  if (!spec || !fs.existsSync(spec.path)) {
    return new Response("Download link expired", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  }
  // Temp files are removed when the token expires, so the download can be retried meanwhile.
  return streamFile(spec);
}
