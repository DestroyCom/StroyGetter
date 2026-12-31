import { EventEmitter } from "node:events";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const spawn = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn,
}));
vi.mock("@/lib/ytdlp-binary", () => ({ getYtDlpBinaryPath: () => "yt-dlp" }));

import { _resetInstagramClient, getInstagramDump } from "@/lib/instagram-client";

function ytDlpAnswers(code: number, stdout: string, stderr = "") {
  spawn.mockImplementation(() => {
    const proc = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
      kill: vi.fn(),
    });
    queueMicrotask(() => {
      proc.stdout.emit("data", Buffer.from(stdout));
      proc.stderr.emit("data", Buffer.from(stderr));
      proc.emit("close", code);
    });
    return proc;
  });
}

const RATE_LIMITED = "You have exceeded the rate-limit for accessing posts anonymously";
const post = (id: string) => `https://www.instagram.com/p/${id}/`;

beforeEach(() => {
  _resetInstagramClient();
  spawn.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("getInstagramDump", () => {
  it("asks Instagram once per post", async () => {
    ytDlpAnswers(0, '{"title":"t"}');
    await Promise.all([getInstagramDump(post("a")), getInstagramDump(post("a"))]);
    await getInstagramDump(post("a"));
    expect(spawn).toHaveBeenCalledTimes(1);
  });

  it("stops contacting Instagram during the cooldown, then resumes", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.stubEnv("INSTAGRAM_COOLDOWN_S", "60");
    ytDlpAnswers(1, "", RATE_LIMITED);
    await expect(getInstagramDump(post("a"))).rejects.toThrow("INSTAGRAM_BLOCKED");
    await expect(getInstagramDump(post("b"))).rejects.toThrow("INSTAGRAM_BLOCKED");
    expect(spawn).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 61_000);
    ytDlpAnswers(0, "{}");
    await expect(getInstagramDump(post("b"))).resolves.toEqual({});
  });

  it("does not pause for a post that needs an account", async () => {
    ytDlpAnswers(1, "", "Instagram sent an empty media response");
    await expect(getInstagramDump(post("a"))).rejects.toThrow("INSTAGRAM_UNAVAILABLE");
    ytDlpAnswers(0, "{}");
    await expect(getInstagramDump(post("b"))).resolves.toEqual({});
  });

  it("enforces the hourly limit, 0 = off", async () => {
    vi.stubEnv("INSTAGRAM_MAX_PER_HOUR", "1");
    ytDlpAnswers(0, "{}");
    await getInstagramDump(post("a"));
    await expect(getInstagramDump(post("b"))).rejects.toThrow("INSTAGRAM_BUSY");
    vi.stubEnv("INSTAGRAM_MAX_PER_HOUR", "0");
    await expect(getInstagramDump(post("b"))).resolves.toEqual({});
  });

  it("drops the hourly limit when the Instagram limits are switched off", async () => {
    vi.stubEnv("INSTAGRAM_MAX_PER_HOUR", "1");
    vi.stubEnv("INSTAGRAM_QUOTA_ENABLED", "false");
    ytDlpAnswers(0, "{}");
    await getInstagramDump(post("a"));
    await expect(getInstagramDump(post("b"))).resolves.toEqual({});
  });
});
