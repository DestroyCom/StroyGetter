import { describe, expect, it, vi } from "vitest";
import { canonicalYoutubeUrl, TtlCache, withTimeout } from "@/lib/youtube-info-cache";

describe("TtlCache", () => {
  it("calls the loader once and shares the result", async () => {
    const cache = new TtlCache<number>(1000, 10);
    const load = vi.fn(async () => 42);
    const [a, b] = await Promise.all([cache.get("k", load), cache.get("k", load)]);
    expect(a).toBe(42);
    expect(b).toBe(42);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("reloads after the TTL", async () => {
    let now = 0;
    const cache = new TtlCache<number>(1000, 10, () => now);
    const load = vi.fn(async () => now);
    await cache.get("k", load);
    now = 999;
    await cache.get("k", load);
    expect(load).toHaveBeenCalledTimes(1);
    now = 1000;
    expect(await cache.get("k", load)).toBe(1000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("evicts a rejected load so the next call retries", async () => {
    const cache = new TtlCache<number>(1000, 10);
    await expect(cache.get("k", async () => Promise.reject(new Error("boom")))).rejects.toThrow(
      "boom"
    );
    await Promise.resolve();
    expect(await cache.get("k", async () => 7)).toBe(7);
  });

  it("stays bounded, dropping the oldest entries", async () => {
    const cache = new TtlCache<number>(1000, 3);
    for (let i = 0; i < 6; i++) await cache.get(`k${i}`, async () => i);
    expect(cache.size).toBe(3);
    const load = vi.fn(async () => -1);
    expect(await cache.get("k5", load)).toBe(5);
    expect(await cache.get("k0", load)).toBe(-1);
  });
});

it("TtlCache drops a value that stops being valid before the TTL", async () => {
  let now = 0;
  const cache = new TtlCache<number>(
    1000,
    10,
    () => now,
    () => 60
  );
  const load = vi.fn(async () => 1);
  await cache.get("a", load);
  now = 59;
  await cache.get("a", load);
  expect(load).toHaveBeenCalledTimes(1);
  now = 60;
  await cache.get("a", load);
  expect(load).toHaveBeenCalledTimes(2);
});

describe("TtlCache eviction", () => {
  it("never evicts a pending load, so concurrent callers still share it", async () => {
    const cache = new TtlCache<number>(1000, 1);
    let release: (v: number) => void = () => {};
    const slow = vi.fn(() => new Promise<number>((r) => (release = r)));
    const first = cache.get("slow", slow);
    await cache.get("other", async () => 1);
    const second = cache.get("slow", slow);
    expect(second).toBe(first);
    expect(slow).toHaveBeenCalledTimes(1);
    release(5);
    expect(await second).toBe(5);
  });
});

describe("withTimeout", () => {
  it("rejects when the promise stalls", async () => {
    await expect(withTimeout(new Promise(() => {}), 10, "stall")).rejects.toThrow(
      "stall timed out"
    );
  });

  it("passes through a fast result", async () => {
    expect(await withTimeout(Promise.resolve(3), 1000, "fast")).toBe(3);
  });
});

describe("canonicalYoutubeUrl", () => {
  it("builds a watch URL", () => {
    expect(canonicalYoutubeUrl("dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});
