import { trackServer } from "@/lib/analytics-server";
import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { siteConfig } from "@/lib/site-config";
import { parseTwitterFile } from "@/lib/twitter-media";

/** Streams a photo or a GIF from X's CDN. Nothing is kept on disk. */
export async function GET(request: Request) {
  return runWithRequestContext(generateReqId(), hashIp(getClientIp(request)), async () => {
    const log = getLog("twitter-media");

    const guard = guardApiRequest(request);
    if (guard) return guard;
    if (!siteConfig.enableTwitter) return new Response("Gone", { status: 410 });

    const { pathname, searchParams } = new URL(request.url);
    const file = parseTwitterFile(searchParams.get("url") ?? "");
    if (!file) return new Response("Invalid media URL", { status: 400 });

    // Same two steps as the other video routes: the browser then downloads the link itself
    if (searchParams.get("prepare") === "1") {
      searchParams.delete("prepare");
      return Response.json({ downloadUrl: `${pathname}?${searchParams}` });
    }

    for (const url of file.urls) {
      let upstream: Response;
      try {
        upstream = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(30_000) });
      } catch (err) {
        log.error({ err, url }, "Failed to fetch media from X");
        return new Response("Failed to fetch media", { status: 502 });
      }
      if (!upstream.ok) {
        log.warn({ status: upstream.status, url }, "X returned no media");
        await upstream.body?.cancel();
        continue;
      }

      const index = searchParams.get("index") ?? "";
      const n = /^\d{1,2}$/.test(index) ? index : "1";
      const kind = file.ext === "mp4" ? "gif" : "photo";
      void trackServer(
        "download_completed",
        { source: "twitter", format: `twitter-${kind}`, cache_hit: false },
        {
          url: "/api/download/twitter-media",
          userAgent: request.headers.get("user-agent") ?? undefined,
          language: request.headers.get("accept-language")?.split(",")[0] ?? undefined,
        }
      );
      const contentLength = upstream.headers.get("content-length");
      return new Response(upstream.body, {
        headers: {
          "Content-Type": file.contentType,
          "Content-Disposition": `attachment; filename="twitter-${kind}-${n}.${file.ext}"`,
          "X-Content-Type-Options": "nosniff",
          ...(contentLength ? { "Content-Length": contentLength } : {}),
        },
      });
    }
    return new Response("Media not available", { status: 502 });
  });
}
