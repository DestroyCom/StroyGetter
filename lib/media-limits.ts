import { createDownloadGate, type DownloadGate, type QuotaConfig } from "@/lib/download-gate";
import { intEnv } from "@/lib/env";
import type { MediaSource } from "@/lib/media-ref";

/** Instagram and SoundCloud have their own routes and only share the limits. */
export type LimitedSource = MediaSource | "instagram" | "soundcloud";

/**
 * Limits per source, same mechanism as YouTube. These sources do not flag the server as
 * YouTube does, so only the queue is on by default: it bounds how many yt-dlp / ffmpeg
 * processes run at once. Quotas are opt-in. For every number, 0 turns that limit off;
 * `<SOURCE>_QUOTA_ENABLED=false` turns them all off, queue included, as for YouTube.
 */
export function getMediaLimits(source: LimitedSource): QuotaConfig {
  const prefix = source.toUpperCase();
  return {
    enabled: process.env[`${prefix}_QUOTA_ENABLED`] !== "false",
    globalPerHour: intEnv(`${prefix}_QUOTA_GLOBAL_PER_HOUR`, 0),
    perIpPerDay: intEnv(`${prefix}_QUOTA_PER_IP_PER_DAY`, 0),
    maxConcurrent: intEnv(`${prefix}_MAX_CONCURRENT`, 3),
    spacingMs: intEnv(`${prefix}_DOWNLOAD_SPACING_MS`, 0),
    maxQueue: intEnv(`${prefix}_MAX_QUEUE`, 20),
    queueTimeoutMs: intEnv(`${prefix}_QUEUE_TIMEOUT_S`, 60) * 1000,
  };
}

const gates = new Map<LimitedSource, DownloadGate>();

export function getMediaGate(source: LimitedSource): DownloadGate {
  let gate = gates.get(source);
  if (!gate) {
    gate = createDownloadGate(() => getMediaLimits(source));
    gates.set(source, gate);
  }
  return gate;
}
