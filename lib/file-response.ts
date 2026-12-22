import { randomUUID } from "node:crypto";
import * as fs from "node:fs";
import { buildContentDisposition, cleanFiles } from "@/lib/route-utils";

/**
 * Two-step downloads, so the browser saves files with its native download
 * manager instead of buffering them in memory with `res.blob()`.
 *
 * 1. The client calls a download route with `prepare=1`. The route does the
 *    heavy work (yt-dlp, ffmpeg…) and, instead of streaming the file, returns
 *    `{ downloadUrl }` — errors still come back as plain HTTP errors.
 * 2. The client navigates to `downloadUrl` (`/api/download/file?token=…`),
 *    which streams the file with Content-Length + Content-Disposition.
 *
 * Without `prepare=1` the routes keep streaming the file directly.
 */

export type FileSpec = {
  path: string;
  /** Title used for the download filename (sanitised by buildContentDisposition). */
  title: string;
  ext: string;
  contentType: string;
  /** Temp file (not part of the cache): delete once served / expired. */
  deleteAfter: boolean;
};

type Prepared = FileSpec & { expiresAt: number };

/** Long enough for slow clients and download retries, short enough to bound temp disk usage. */
export const PREPARED_TTL_MS = 15 * 60 * 1000;

const prepared = new Map<string, Prepared>();

function sweepExpired(now = Date.now()): void {
  for (const [token, p] of prepared) {
    if (p.expiresAt > now) continue;
    prepared.delete(token);
    if (p.deleteAfter) cleanFiles([p.path]);
  }
}

// Expired temp files must go even if nobody calls the routes again.
const sweeper = setInterval(sweepExpired, 60_000);
sweeper.unref?.();

export function isPrepareRequest(request: Request): boolean {
  return new URL(request.url).searchParams.get("prepare") === "1";
}

export function prepareFile(spec: FileSpec, now = Date.now()): string {
  sweepExpired(now);
  const token = randomUUID();
  prepared.set(token, { ...spec, expiresAt: now + PREPARED_TTL_MS });
  return token;
}

export function getPreparedFile(token: string, now = Date.now()): FileSpec | null {
  const p = prepared.get(token);
  if (!p) return null;
  if (p.expiresAt <= now) {
    sweepExpired(now);
    return null;
  }
  return p;
}

/**
 * Reads a file as a web stream, opened on the first read (a HEAD request never reads it).
 *
 * Hand-written because both built-in conversions throw an uncaughtException when the
 * client disconnects: `new Response(nodeStream)` calls close() on a cancelled stream, and
 * `Readable.toWeb()` can enqueue() on one. Here nothing touches the controller after cancel.
 */
function openFileStream(path: string, onClose?: () => void): ReadableStream<Uint8Array> {
  let source: fs.ReadStream | undefined;
  let chunks: AsyncIterator<Buffer> | undefined;
  let cancelled = false;

  return new ReadableStream<Uint8Array>(
    {
      async pull(controller) {
        if (!source || !chunks) {
          source = fs.createReadStream(path);
          if (onClose) source.on("close", onClose);
          chunks = source[Symbol.asyncIterator]();
        }
        const { done, value } = await chunks.next();
        if (cancelled) return;
        if (done) controller.close();
        else controller.enqueue(value);
      },
      cancel() {
        cancelled = true;
        if (source) source.destroy();
        else onClose?.();
      },
    },
    { highWaterMark: 0 }
  );
}

/** Streams a file with Content-Length so the browser shows real progress. */
export function streamFile(spec: FileSpec, opts: { deleteOnClose?: boolean } = {}): Response {
  const size = fs.statSync(spec.path).size;
  const body = openFileStream(
    spec.path,
    opts.deleteOnClose ? () => cleanFiles([spec.path]) : undefined
  );

  return new Response(body, {
    headers: {
      "Content-Type": spec.contentType,
      "Content-Length": String(size),
      "Content-Disposition": buildContentDisposition(spec.title, spec.ext),
      "Cache-Control": "no-store",
    },
  });
}

/**
 * Ends a download route: returns `{ downloadUrl }` for `prepare=1` requests,
 * otherwise streams the file right away (legacy behaviour).
 */
export function respondWithFile(request: Request, spec: FileSpec): Response {
  if (isPrepareRequest(request)) {
    const token = prepareFile(spec);
    return Response.json(
      { downloadUrl: `/api/download/file?token=${token}` },
      { headers: { "Cache-Control": "no-store" } }
    );
  }
  return streamFile(spec, { deleteOnClose: spec.deleteAfter });
}

/** Test helper. */
export function _resetPreparedFiles(): void {
  prepared.clear();
}
