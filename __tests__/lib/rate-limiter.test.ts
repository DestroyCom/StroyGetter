import { beforeEach, describe, expect, it, vi } from "vitest";

vi.useFakeTimers();

describe("isRateLimited", () => {
  beforeEach(() => {
    vi.setSystemTime(0);
    vi.resetModules();
  });

  it("returns false for the first request", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    expect(fn("1.2.3.4")).toBe(false);
  });

  it("allows up to 10 requests in the window", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    for (let i = 0; i < 10; i++) {
      expect(fn("1.2.3.4")).toBe(false);
    }
  });

  it("blocks the 11th request within the window", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    for (let i = 0; i < 10; i++) fn("1.2.3.4");
    expect(fn("1.2.3.4")).toBe(true);
  });

  it("does not affect a different IP", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    for (let i = 0; i < 10; i++) fn("1.2.3.4");
    expect(fn("5.6.7.8")).toBe(false);
  });

  it("allows requests again after the window expires", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    for (let i = 0; i < 10; i++) fn("1.2.3.4");
    vi.setSystemTime(61_000);
    expect(fn("1.2.3.4")).toBe(false);
  });

  it("uses a sliding window — only old timestamps expire", async () => {
    const { isRateLimited: fn } = await import("@/lib/rate-limiter");
    for (let i = 0; i < 9; i++) fn("1.2.3.4");
    vi.setSystemTime(30_000);
    expect(fn("1.2.3.4")).toBe(false); // 10th — allowed
    expect(fn("1.2.3.4")).toBe(true); // 11th — blocked
    vi.setSystemTime(61_000);
    expect(fn("1.2.3.4")).toBe(false); // 9 expired, 1+1=2 remain
  });

  it("is configurable through env", async () => {
    process.env.RATE_LIMIT_MAX_REQUESTS = "2";
    process.env.RATE_LIMIT_WINDOW_S = "5";
    try {
      const { isRateLimited: fn } = await import("@/lib/rate-limiter");
      expect(fn("1.2.3.4")).toBe(false);
      expect(fn("1.2.3.4")).toBe(false);
      expect(fn("1.2.3.4")).toBe(true);
      vi.setSystemTime(5_000);
      expect(fn("1.2.3.4")).toBe(false);
    } finally {
      delete process.env.RATE_LIMIT_MAX_REQUESTS;
      delete process.env.RATE_LIMIT_WINDOW_S;
    }
  });

  it("is disabled with RATE_LIMIT_MAX_REQUESTS=0", async () => {
    process.env.RATE_LIMIT_MAX_REQUESTS = "0";
    try {
      const { isRateLimited: fn } = await import("@/lib/rate-limiter");
      for (let i = 0; i < 50; i++) expect(fn("1.2.3.4")).toBe(false);
    } finally {
      delete process.env.RATE_LIMIT_MAX_REQUESTS;
    }
  });

  it("purges buckets of IPs that went quiet", async () => {
    const { isRateLimited: fn, _bucketCount } = await import("@/lib/rate-limiter");
    fn("1.1.1.1");
    fn("2.2.2.2");
    expect(_bucketCount()).toBe(2);
    vi.setSystemTime(61_000);
    fn("3.3.3.3");
    expect(_bucketCount()).toBe(1);
  });

  it("falls back to the default for a partial number like 0.5", async () => {
    process.env.RATE_LIMIT_MAX_REQUESTS = "0.5";
    try {
      const { isRateLimited: fn } = await import("@/lib/rate-limiter");
      for (let i = 0; i < 10; i++) expect(fn("1.2.3.4")).toBe(false);
      expect(fn("1.2.3.4")).toBe(true);
    } finally {
      delete process.env.RATE_LIMIT_MAX_REQUESTS;
    }
  });
});
