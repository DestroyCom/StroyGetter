/**
 * YouTube download quotas — protect the server's IP from being flagged by YouTube.
 *
 * Three independent limits, on by default (`YOUTUBE_QUOTA_ENABLED=false` turns them all off):
 * - global: at most N YouTube downloads per sliding hour, whoever asks (protects the IP);
 * - personal: at most N downloads per client IP per sliding 24 h (keeps one user or a bot
 *   from draining the global quota);
 * - concurrency: at most N yt-dlp jobs against YouTube at once, queued, with a short pause
 *   between two jobs.
 *
 * Only requests that really reach YouTube count: cache hits and requests that join an
 * in-flight download of the same file are free. State is in memory (single instance app);
 * a restart resets the counters.
 */

export type QuotaConfig = {
  enabled: boolean;
  globalPerHour: number;
  perIpPerDay: number;
  /** 0 = no concurrency limit (no queue, no spacing). */
  maxConcurrent: number;
  /** Pause between the end of a job and the start of the next one. 0 = none. */
  spacingMs: number;
  /** Requests waiting for a slot beyond this are refused as "busy". 0 = unbounded. */
  maxQueue: number;
  /** Longest a request may wait in the queue before being refused as "busy". 0 = no timeout. */
  queueTimeoutMs: number;
};

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/**
 * Read at call time so a container restart with new env applies without rebuild.
 * Every numeric limit falls back to its default when unset/invalid, and 0 turns it off.
 */
export function getQuotaConfig(): QuotaConfig {
  return {
    enabled: process.env.YOUTUBE_QUOTA_ENABLED !== "false",
    globalPerHour: intEnv("YOUTUBE_QUOTA_GLOBAL_PER_HOUR", 60),
    perIpPerDay: intEnv("YOUTUBE_QUOTA_PER_IP_PER_DAY", 10),
    maxConcurrent: intEnv("YOUTUBE_MAX_CONCURRENT", 2),
    spacingMs: intEnv("YOUTUBE_DOWNLOAD_SPACING_MS", 3000),
    maxQueue: intEnv("YOUTUBE_MAX_QUEUE", 20),
    queueTimeoutMs: intEnv("YOUTUBE_QUEUE_TIMEOUT_S", 300) * 1000,
  };
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

// ── Counters ──────────────────────────────────────────────────────────────────

let globalHits: number[] = [];
const ipHits = new Map<string, number[]>();

function prune(list: number[], windowMs: number, now: number): number[] {
  return list.filter((t) => now - t < windowMs);
}

function retryAfterSec(oldest: number, windowMs: number, now: number): number {
  return Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
}

export type QuotaResult =
  | {
      ok: true;
      /** Give the personal slot back (the download failed). The global slot is kept:
       *  the request still reached YouTube. Safe to call more than once. */
      refund: () => void;
    }
  | { ok: false; reason: "global" | "personal" | "busy"; retryAfterSec: number };

const NOOP_OK: QuotaResult = { ok: true, refund: () => {} };

/**
 * Checks both quotas and, if allowed, consumes one slot of each.
 * `ipKey` should be a hash of the client IP (never store raw IPs).
 */
export function consumeYoutubeQuota(ipKey: string, now = Date.now()): QuotaResult {
  const cfg = getQuotaConfig();
  if (!cfg.enabled) return NOOP_OK;

  if (isQueueFull(cfg)) return { ok: false, reason: "busy", retryAfterSec: 60 };

  globalHits = prune(globalHits, HOUR_MS, now);
  if (ipHits.size > 1000) {
    for (const [k, v] of ipHits) if (prune(v, DAY_MS, now).length === 0) ipHits.delete(k);
  }
  const mine = prune(ipHits.get(ipKey) ?? [], DAY_MS, now);
  if (mine.length > 0) ipHits.set(ipKey, mine);
  else ipHits.delete(ipKey);

  // Personal first: a user over their own quota should be told so, not "site is full".
  if (cfg.perIpPerDay > 0 && mine.length >= cfg.perIpPerDay) {
    return { ok: false, reason: "personal", retryAfterSec: retryAfterSec(mine[0], DAY_MS, now) };
  }
  if (cfg.globalPerHour > 0 && globalHits.length >= cfg.globalPerHour) {
    return {
      ok: false,
      reason: "global",
      retryAfterSec: retryAfterSec(globalHits[0], HOUR_MS, now),
    };
  }

  globalHits.push(now);
  mine.push(now);
  ipHits.set(ipKey, mine);

  let refunded = false;
  return {
    ok: true,
    refund: () => {
      if (refunded) return;
      refunded = true;
      const list = ipHits.get(ipKey);
      const i = list?.lastIndexOf(now) ?? -1;
      if (list && i >= 0) list.splice(i, 1);
    },
  };
}

// ── Concurrency limiter ───────────────────────────────────────────────────────

export class YoutubeBusyError extends Error {
  constructor() {
    super("YouTube download queue is full or timed out");
    this.name = "YoutubeBusyError";
  }
}

let active = 0;
let lastFinishedAt = 0;
type Waiter = { start: () => void; timer: ReturnType<typeof setTimeout> | null };
const queue: Waiter[] = [];

function isQueueFull(cfg: QuotaConfig): boolean {
  if (cfg.maxConcurrent === 0 || cfg.maxQueue === 0) return false;
  return active >= cfg.maxConcurrent && queue.length >= cfg.maxQueue;
}

function sleep(ms: number): Promise<void> {
  return ms > 0 ? new Promise((r) => setTimeout(r, ms)) : Promise.resolve();
}

function acquire(cfg: QuotaConfig): Promise<void> {
  if (active < cfg.maxConcurrent && queue.length === 0) {
    active++;
    return Promise.resolve();
  }
  if (cfg.maxQueue > 0 && queue.length >= cfg.maxQueue) {
    return Promise.reject(new YoutubeBusyError());
  }
  return new Promise((resolve, reject) => {
    const waiter: Waiter = {
      start: () => {
        if (waiter.timer) clearTimeout(waiter.timer);
        resolve();
      },
      timer:
        cfg.queueTimeoutMs > 0
          ? setTimeout(() => {
              const i = queue.indexOf(waiter);
              if (i >= 0) queue.splice(i, 1);
              reject(new YoutubeBusyError());
            }, cfg.queueTimeoutMs)
          : null,
    };
    queue.push(waiter);
  });
}

function release(): void {
  lastFinishedAt = Date.now();
  const next = queue.shift();
  // Hand the slot straight to the next waiter (active count unchanged)
  if (next) next.start();
  else active--;
}

/**
 * Runs `fn` (a job that talks to YouTube) once a concurrency slot is free, spaced by
 * `YOUTUBE_DOWNLOAD_SPACING_MS` from the previous job. No-op wrapper when quotas are off.
 * Throws `YoutubeBusyError` when the queue is full or the wait times out.
 */
export async function withYoutubeSlot<T>(fn: () => Promise<T>): Promise<T> {
  const cfg = getQuotaConfig();
  if (!cfg.enabled || cfg.maxConcurrent === 0) return fn();

  await acquire(cfg);
  try {
    await sleep(lastFinishedAt + cfg.spacingMs - Date.now());
    return await fn();
  } finally {
    release();
  }
}

// ── HTTP helpers ──────────────────────────────────────────────────────────────

/** 429 for an exhausted quota, 503 when the queue is saturated. Body is read by the client. */
export function quotaDeniedResponse(denied: {
  reason: "global" | "personal" | "busy";
  retryAfterSec: number;
}): Response {
  return Response.json(
    { error: "YOUTUBE_QUOTA", reason: denied.reason, retryAfterSec: denied.retryAfterSec },
    {
      status: denied.reason === "busy" ? 503 : 429,
      headers: { "Retry-After": String(denied.retryAfterSec), "Cache-Control": "no-store" },
    }
  );
}

export function busyResponse(): Response {
  return quotaDeniedResponse({ reason: "busy", retryAfterSec: 60 });
}

/** Test helper. */
export function _resetYoutubeQuota(): void {
  globalHits = [];
  ipHits.clear();
  for (const w of queue) if (w.timer) clearTimeout(w.timer);
  queue.length = 0;
  active = 0;
  lastFinishedAt = 0;
}
