/**
 * Per-IP API rate limit (all /api/download/* and info routes, via guardApiRequest).
 * Env, read at call time: RATE_LIMIT_MAX_REQUESTS (default 10, 0 = off) requests per
 * RATE_LIMIT_WINDOW_S (default 60) seconds.
 */
function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

const buckets = new Map<string, number[]>();
let lastSweep = 0;

/** Drops buckets whose newest timestamp left the window. Runs at most once per window. */
function sweep(now: number, windowMs: number): void {
  if (now - lastSweep < windowMs) return;
  lastSweep = now;
  for (const [ip, timestamps] of buckets) {
    if (now - timestamps[timestamps.length - 1] >= windowMs) buckets.delete(ip);
  }
}

export function isRateLimited(ip: string): boolean {
  const maxRequests = intEnv("RATE_LIMIT_MAX_REQUESTS", 10);
  if (maxRequests === 0) return false;
  const windowMs = Math.max(1, intEnv("RATE_LIMIT_WINDOW_S", 60)) * 1000;

  const now = Date.now();
  sweep(now, windowMs);
  const timestamps = (buckets.get(ip) ?? []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    buckets.set(ip, timestamps);
    return true;
  }
  timestamps.push(now);
  buckets.set(ip, timestamps);
  return false;
}

/** Test helper. */
export function _bucketCount(): number {
  return buckets.size;
}
