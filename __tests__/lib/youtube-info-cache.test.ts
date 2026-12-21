import { describe, expect, it, vi } from "vitest";
import { canonicalYoutubeUrl, TtlCache } from "@/lib/youtube-info-cache";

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

describe("canonicalYoutubeUrl", () => {
  it("builds a watch URL", () => {
    expect(canonicalYoutubeUrl("dQw4w9WgXcQ")).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });
});
