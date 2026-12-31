import * as fs from "node:fs";
import * as os from "node:os";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { download, getTrack, trackServer } = vi.hoisted(() => ({
  download: vi.fn(),
  getTrack: vi.fn(),
  trackServer: vi.fn(),
}));
vi.mock("@/lib/route-utils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/route-utils")>()),
  TEMP_DIR: `${os.tmpdir()}/stroygetter-soundcloud-route`,
}));
vi.mock("@/lib/api-guard", () => ({
  guardApiRequest: () => null,
  getClientIp: (r: Request) => r.headers.get("x-real-ip") ?? "ip",
}));
vi.mock("@/lib/server-conf", () => ({ getServerConf: async () => ({ ffmpegPath: "ffmpeg" }) }));
vi.mock("@/lib/soundcloud-download", () => ({ downloadSoundcloudAudio: download }));
vi.mock("@/lib/analytics-server", () => ({ trackServer }));
vi.mock("@/lib/soundcloud-info", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/soundcloud-info")>()),
  getSoundcloudTrack: getTrack,
}));

import { GET } from "@/app/api/download/soundcloud/route";
import { getMediaGate } from "@/lib/media-limits";
import { SoundcloudError } from "@/lib/soundcloud-info";

const DIR = `${os.tmpdir()}/stroygetter-soundcloud-route/source`;
const get = (ip = "a") =>
  GET(
    new Request(
      "http://localhost/api/download/soundcloud?format=wav&url=https://soundcloud.com/a/b",
      {
        headers: { "x-real-ip": ip },
      }
    )
  );

describe("SoundCloud download limits", () => {
  beforeEach(() => {
    fs.mkdirSync(DIR, { recursive: true });
    getMediaGate("soundcloud").reset();
    getMediaGate("tiktok").reset();
    trackServer.mockReset();
    getTrack.mockReset().mockResolvedValue({ rawTitle: "t", title: "t", artist: "a", covers: [] });
    download.mockReset().mockImplementation(async (_url: string, out: string) => {
      fs.writeFileSync(out, "audio");
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(DIR, { recursive: true, force: true });
  });

  it("has no quota by default", async () => {
    for (let i = 0; i < 5; i++) expect((await get()).status).toBe(200);
  });

  it("applies the per-IP quota, without touching other sources", async () => {
    vi.stubEnv("SOUNDCLOUD_QUOTA_PER_IP_PER_DAY", "1");
    vi.stubEnv("TIKTOK_QUOTA_PER_IP_PER_DAY", "1");
    expect((await get()).status).toBe(200);
    const refused = await get();
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: "DOWNLOAD_QUOTA", reason: "personal" });
    expect(trackServer).toHaveBeenCalledWith("download_limit_reached", {
      source: "soundcloud",
      reason: "personal",
      route: "soundcloud",
    });
    expect((await get("b")).status).toBe(200);
    expect(getMediaGate("tiktok").consume("a").ok).toBe(true);
  });

  it("applies the global quota", async () => {
    vi.stubEnv("SOUNDCLOUD_QUOTA_GLOBAL_PER_HOUR", "1");
    await get("a");
    expect(await (await get("b")).json()).toMatchObject({ reason: "global" });
  });

  it("SOUNDCLOUD_QUOTA_ENABLED=false turns the limits off", async () => {
    vi.stubEnv("SOUNDCLOUD_QUOTA_ENABLED", "false");
    vi.stubEnv("SOUNDCLOUD_QUOTA_PER_IP_PER_DAY", "1");
    for (let i = 0; i < 3; i++) expect((await get()).status).toBe(200);
  });

  it("gives the personal slot back when the download fails", async () => {
    vi.stubEnv("SOUNDCLOUD_QUOTA_PER_IP_PER_DAY", "1");
    download.mockRejectedValueOnce(new Error("boom"));
    expect((await get()).status).toBe(500);
    expect((await get()).status).toBe(200);
  });

  it("does not charge a track that cannot be downloaded", async () => {
    vi.stubEnv("SOUNDCLOUD_QUOTA_PER_IP_PER_DAY", "1");
    getTrack.mockRejectedValueOnce(new SoundcloudError("SOUNDCLOUD_PROTECTED"));
    expect((await get()).status).toBe(422);
    expect((await get()).status).toBe(200);
  });

  it("refuses with 503 when the queue is full", async () => {
    vi.stubEnv("SOUNDCLOUD_MAX_CONCURRENT", "1");
    vi.stubEnv("SOUNDCLOUD_QUEUE_TIMEOUT_S", "1");
    let finish = () => {};
    download.mockImplementationOnce(async (_url: string, out: string) => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      fs.writeFileSync(out, "audio");
    });
    const first = get("a");
    await vi.waitFor(() => expect(download).toHaveBeenCalledOnce());
    const refused = await get("b");
    expect(refused.status).toBe(503);
    expect(await refused.json()).toMatchObject({ error: "DOWNLOAD_QUOTA", reason: "busy" });
    finish();
    expect((await first).status).toBe(200);
  });
});
