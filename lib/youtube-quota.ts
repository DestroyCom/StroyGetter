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
 * The mechanism (counters, queue) is shared with the other sources: lib/download-gate.ts.
 */

import {
  createDownloadGate,
  DownloadBusyError,
  type QuotaConfig,
  type QuotaDenied,
  type QuotaResult,
  quotaResponse,
} from "@/lib/download-gate";
import { intEnv } from "@/lib/env";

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

const gate = createDownloadGate(getQuotaConfig);

export { DownloadBusyError as YoutubeBusyError };

/** Checks both YouTube quotas and, if allowed, consumes one slot of each. */
export function consumeYoutubeQuota(ipKey: string, now = Date.now()): QuotaResult {
  return gate.consume(ipKey, now);
}

/** Runs `fn` (a YouTube download) once a concurrency slot is free. See DownloadGate. */
export function withYoutubeSlot<T>(fn: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  return gate.withSlot(fn, signal);
}

export function quotaDeniedResponse(denied: QuotaDenied): Response {
  return quotaResponse("YOUTUBE_QUOTA", denied);
}

export function busyResponse(): Response {
  return quotaDeniedResponse({ reason: "busy", retryAfterSec: 60 });
}

/** Test helper. */
export function _resetYoutubeQuota(): void {
  gate.reset();
}
