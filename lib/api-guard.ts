import { trackServer } from "@/lib/analytics-server";
import { isRateLimited } from "@/lib/rate-limiter";
import { getLog, hashIp } from "./request-context";

function trustedProxyCount(): number {
  const n = Number.parseInt(process.env.TRUSTED_PROXY_COUNT ?? "", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/**
 * Client IP used for rate limits and quotas.
 * TRUSTED_PROXY_COUNT = 0 (default) keeps the first X-Forwarded-For entry, which a
 * client can forge unless the reverse proxy overwrites the header. With N trusted
 * proxies that append to the header, the Nth entry from the right is the address
 * the outermost proxy saw, which a client cannot choose.
 */
export function getClientIp(request: Request): string {
  const forwarded = request.headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (forwarded?.length) {
    const hops = trustedProxyCount();
    if (hops === 0) return forwarded[0];
    return forwarded[Math.max(0, forwarded.length - hops)];
  }
  return request.headers.get("x-real-ip") ?? "unknown";
}

export function guardApiRequest(request: Request): Response | null {
  const log = getLog("api-guard");
  const ip = getClientIp(request);
  const ipHash = hashIp(ip);
  const path = new URL(request.url).pathname;

  if (isRateLimited(ip)) {
    log.warn({ ipHash, path }, "Rate limit triggered");
    void trackServer("rate_limited", { ip_hash: ipHash, path });
    return new Response("Too Many Requests", { status: 429 });
  }

  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "same-origin" || fetchSite === "same-site") return null;

  const referer = request.headers.get("referer");
  const host = request.headers.get("host");
  if (referer && host) {
    try {
      if (new URL(referer).host === host) return null;
    } catch {
      // malformed referer — deny
    }
  }

  log.warn(
    { ipHash, path, referer: referer ?? null, fetchSite: fetchSite ?? null },
    "Cross-origin request blocked"
  );
  return new Response("Forbidden", { status: 403 });
}
