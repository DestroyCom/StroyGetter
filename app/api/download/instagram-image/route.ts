import { getClientIp, guardApiRequest } from "@/lib/api-guard";
import { isSignedInstagramImage } from "@/lib/instagram-post";
import { generateReqId, getLog, hashIp, runWithRequestContext } from "@/lib/request-context";
import { siteConfig } from "@/lib/site-config";

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
};

/** Streams an image from Instagram's CDN. See lib/instagram-post.ts for the signed URLs. */
export async function GET(request: Request) {
  return runWithRequestContext(generateReqId(), hashIp(getClientIp(request)), async () => {
    const log = getLog("instagram-image");
    const params = new URL(request.url).searchParams;
    const inline = params.get("inline") === "1";

    // Previews skip the per-IP limit: one carousel page shows up to 20 of them.
    if (!inline) {
      const guard = guardApiRequest(request);
      if (guard) return guard;
    }
    if (!siteConfig.enableInstagram) return new Response("Gone", { status: 410 });

    const imageUrl = params.get("url");
    if (!imageUrl || !isSignedInstagramImage(imageUrl, params.get("sig"))) {
      return new Response("Invalid image URL", { status: 400 });
    }

    let upstream: Response;
    try {
      upstream = await fetch(imageUrl, { redirect: "error", signal: AbortSignal.timeout(15_000) });
    } catch (err) {
      log.error({ err }, "Failed to fetch image from Instagram CDN");
      return new Response("Failed to fetch image", { status: 502 });
    }

    const contentType = upstream.headers.get("content-type")?.split(";")[0] ?? "";
    const ext = EXTENSIONS[contentType];
    if (!upstream.ok || !ext) {
      log.warn({ status: upstream.status, contentType }, "Instagram CDN returned no image");
      return new Response("Image not available", { status: 502 });
    }

    const index = params.get("index") ?? "";
    const name = `instagram-photo-${/^\d{1,3}$/.test(index) ? index : "1"}.${ext}`;
    const contentLength = upstream.headers.get("content-length");
    return new Response(upstream.body, {
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": inline ? "inline" : `attachment; filename="${name}"`,
        "X-Content-Type-Options": "nosniff",
        ...(contentLength ? { "Content-Length": contentLength } : {}),
      },
    });
  });
}
