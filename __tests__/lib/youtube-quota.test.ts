import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  _resetYoutubeQuota,
  consumeYoutubeQuota,
  getQuotaConfig,
  quotaDeniedResponse,
  withYoutubeSlot,
  YoutubeBusyError,
} from "@/lib/youtube-quota";

const HOUR = 60 * 60 * 1000;
const ENV_KEYS = [
  "YOUTUBE_QUOTA_ENABLED",
  "YOUTUBE_QUOTA_GLOBAL_PER_HOUR",
  "YOUTUBE_QUOTA_PER_IP_PER_DAY",
  "YOUTUBE_MAX_CONCURRENT",
  "YOUTUBE_DOWNLOAD_SPACING_MS",
  "YOUTUBE_MAX_QUEUE",
  "YOUTUBE_QUEUE_TIMEOUT_S",
];

function setEnv(vars: Record<string, string>) {
  for (const [k, v] of Object.entries(vars)) process.env[k] = v;
}

beforeEach(() => {
  for (const k of ENV_KEYS) delete process.env[k];
  _resetYoutubeQuota();
});

afterEach(() => {
  vi.useRealTimers();
  for (const k of ENV_KEYS) delete process.env[k];
});

describe("getQuotaConfig", () => {
  it("is disabled by default with the documented defaults", () => {
    expect(getQuotaConfig()).toMatchObject({
      enabled: false,
      globalPerHour: 60,
      perIpPerDay: 10,
      maxConcurrent: 2,
    });
  });

  it("ignores invalid numbers", () => {
    setEnv({ YOUTUBE_QUOTA_GLOBAL_PER_HOUR: "abc", YOUTUBE_MAX_CONCURRENT: "0" });
    const cfg = getQuotaConfig();
    expect(cfg.globalPerHour).toBe(60);
    expect(cfg.maxConcurrent).toBe(1);
  });
});

describe("consumeYoutubeQuota", () => {
  it("always allows when disabled", () => {
    setEnv({ YOUTUBE_QUOTA_PER_IP_PER_DAY: "1" });
    for (let i = 0; i < 5; i++) expect(consumeYoutubeQuota("ip").ok).toBe(true);
  });

  it("enforces the per-IP daily quota and lets other IPs through", () => {
    setEnv({ YOUTUBE_QUOTA_ENABLED: "true", YOUTUBE_QUOTA_PER_IP_PER_DAY: "2" });
    expect(consumeYoutubeQuota("a", 0).ok).toBe(true);
    expect(consumeYoutubeQuota("a", 1000).ok).toBe(true);
    const denied = consumeYoutubeQuota("a", 2000);
    expect(denied).toMatchObject({ ok: false, reason: "personal" });
    expect(consumeYoutubeQuota("b", 2000).ok).toBe(true);
  });

  it("frees the personal slot after 24 h (sliding window)", () => {
    setEnv({ YOUTUBE_QUOTA_ENABLED: "true", YOUTUBE_QUOTA_PER_IP_PER_DAY: "1" });
    expect(consumeYoutubeQuota("a", 0).ok).toBe(true);
    const denied = consumeYoutubeQuota("a", HOUR);
    expect(denied).toMatchObject({ ok: false, reason: "personal", retryAfterSec: 23 * 3600 });
    expect(consumeYoutubeQuota("a", 24 * HOUR).ok).toBe(true);
  });

  it("enforces the global hourly quota across IPs", () => {
    setEnv({ YOUTUBE_QUOTA_ENABLED: "true", YOUTUBE_QUOTA_GLOBAL_PER_HOUR: "3" });
    expect(consumeYoutubeQuota("a", 0).ok).toBe(true);
    expect(consumeYoutubeQuota("b", 0).ok).toBe(true);
    expect(consumeYoutubeQuota("c", 0).ok).toBe(true);
    expect(consumeYoutubeQuota("d", 10_000)).toMatchObject({
      ok: false,
      reason: "global",
      retryAfterSec: 3590,
    });
    expect(consumeYoutubeQuota("d", HOUR).ok).toBe(true);
  });

  it("a refused request does not consume anything", () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_QUOTA_GLOBAL_PER_HOUR: "1",
      YOUTUBE_QUOTA_PER_IP_PER_DAY: "5",
    });
    expect(consumeYoutubeQuota("a", 0).ok).toBe(true);
    expect(consumeYoutubeQuota("b", 0).ok).toBe(false);
    // "b" was refused by the global quota: its personal count stays at 0
    expect(consumeYoutubeQuota("b", HOUR).ok).toBe(true);
  });

  it("refund gives the personal slot back but keeps the global one", () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_QUOTA_GLOBAL_PER_HOUR: "2",
      YOUTUBE_QUOTA_PER_IP_PER_DAY: "1",
    });
    const first = consumeYoutubeQuota("a", 0);
    expect(first.ok).toBe(true);
    if (first.ok) {
      first.refund();
      first.refund(); // idempotent
    }
    expect(consumeYoutubeQuota("a", 1).ok).toBe(true);
    // Global still counts both attempts
    expect(consumeYoutubeQuota("b", 2)).toMatchObject({ ok: false, reason: "global" });
  });

  it("0 disables one limit", () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_QUOTA_GLOBAL_PER_HOUR: "0",
      YOUTUBE_QUOTA_PER_IP_PER_DAY: "0",
    });
    for (let i = 0; i < 100; i++) expect(consumeYoutubeQuota("a", i).ok).toBe(true);
  });
});

describe("withYoutubeSlot", () => {
  it("limits concurrency and runs queued jobs in order", async () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_MAX_CONCURRENT: "1",
      YOUTUBE_DOWNLOAD_SPACING_MS: "0",
    });
    const events: string[] = [];
    let releaseFirst: () => void = () => {};
    const first = withYoutubeSlot(async () => {
      events.push("start1");
      await new Promise<void>((r) => {
        releaseFirst = r;
      });
      events.push("end1");
    });
    const second = withYoutubeSlot(async () => {
      events.push("start2");
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(events).toEqual(["start1"]);
    releaseFirst();
    await Promise.all([first, second]);
    expect(events).toEqual(["start1", "end1", "start2"]);
  });

  it("releases the slot when the job throws", async () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_MAX_CONCURRENT: "1",
      YOUTUBE_DOWNLOAD_SPACING_MS: "0",
    });
    await expect(withYoutubeSlot(() => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await expect(withYoutubeSlot(async () => "ok")).resolves.toBe("ok");
  });

  it("refuses when the queue is full", async () => {
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_MAX_CONCURRENT: "1",
      YOUTUBE_MAX_QUEUE: "0",
      YOUTUBE_DOWNLOAD_SPACING_MS: "0",
    });
    let release: () => void = () => {};
    const running = withYoutubeSlot(() => new Promise<void>((r) => (release = r)));
    await expect(withYoutubeSlot(async () => {})).rejects.toBeInstanceOf(YoutubeBusyError);
    // consumeYoutubeQuota also reports "busy" up front
    expect(consumeYoutubeQuota("a")).toMatchObject({ ok: false, reason: "busy" });
    release();
    await running;
  });

  it("times out a request that waits too long", async () => {
    vi.useFakeTimers();
    setEnv({
      YOUTUBE_QUOTA_ENABLED: "true",
      YOUTUBE_MAX_CONCURRENT: "1",
      YOUTUBE_QUEUE_TIMEOUT_S: "10",
      YOUTUBE_DOWNLOAD_SPACING_MS: "0",
    });
    let release: () => void = () => {};
    const running = withYoutubeSlot(() => new Promise<void>((r) => (release = r)));
    const waiting = withYoutubeSlot(async () => {});
    const assertion = expect(waiting).rejects.toBeInstanceOf(YoutubeBusyError);
    await vi.advanceTimersByTimeAsync(10_001);
    await assertion;
    release();
    await running;
  });

  it("is a plain call when quotas are disabled", async () => {
    await expect(withYoutubeSlot(async () => 42)).resolves.toBe(42);
  });
});

describe("quotaDeniedResponse", () => {
  it("returns 429 with Retry-After and a machine-readable body", async () => {
    const res = quotaDeniedResponse({ reason: "personal", retryAfterSec: 120 });
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("120");
    expect(await res.json()).toEqual({
      error: "YOUTUBE_QUOTA",
      reason: "personal",
      retryAfterSec: 120,
    });
  });

  it("returns 503 when busy", () => {
    expect(quotaDeniedResponse({ reason: "busy", retryAfterSec: 60 }).status).toBe(503);
  });
});
