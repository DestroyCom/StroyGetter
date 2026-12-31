import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/download/instagram/route";
import { getMediaGate } from "@/lib/media-limits";

const { download, dir } = vi.hoisted(() => ({ download: vi.fn(), dir: { path: "" } }));
vi.mock("@/lib/instagram-client", () => ({ downloadInstagramVideo: download }));
vi.mock("@/lib/analytics-server", () => ({ trackServer: vi.fn() }));
vi.mock("@/lib/api-guard", () => ({
  getClientIp: (r: Request) => r.headers.get("x-real-ip") ?? "",
  guardApiRequest: () => null,
}));
vi.mock("@/lib/server-conf", () => ({ getServerConf: async () => ({ ffmpegPath: "ffmpeg" }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { file: { findFirst: async () => null, create: async () => ({}) } },
}));
vi.mock("@/lib/route-utils", async (original) => ({
  ...(await original<typeof import("@/lib/route-utils")>()),
  get TEMP_DIR() {
    return dir.path;
  },
}));

const get = (id: string, ip = "1.1.1.1") =>
  GET(
    new Request(
      `http://localhost/api/download/instagram?url=${encodeURIComponent(`https://www.instagram.com/reel/${id}/`)}`,
      { headers: { "x-real-ip": ip } }
    )
  );

describe("Instagram download limits", () => {
  beforeEach(() => {
    dir.path = fs.mkdtempSync(path.join(os.tmpdir(), "ig-"));
    fs.mkdirSync(path.join(dir.path, "cached"));
    getMediaGate("instagram").reset();
    download.mockReset().mockImplementation(async ({ name }: { name: string }) => {
      const file = path.join(dir.path, name);
      fs.writeFileSync(file, "video");
      return file;
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    fs.rmSync(dir.path, { recursive: true, force: true });
  });

  it("has no quota by default", async () => {
    for (const id of ["a1", "a2", "a3"]) expect((await get(id)).status).toBe(200);
  });

  it("refuses a visitor over their daily quota, and only them", async () => {
    vi.stubEnv("INSTAGRAM_QUOTA_PER_IP_PER_DAY", "1");
    expect((await get("b1")).status).toBe(200);
    const refused = await get("b2");
    expect(refused.status).toBe(429);
    expect(await refused.json()).toMatchObject({ error: "DOWNLOAD_QUOTA", reason: "personal" });
    expect((await get("b2", "2.2.2.2")).status).toBe(200);
  });

  it("ignores the quotas when they are switched off", async () => {
    vi.stubEnv("INSTAGRAM_QUOTA_PER_IP_PER_DAY", "1");
    vi.stubEnv("INSTAGRAM_QUOTA_ENABLED", "false");
    expect((await get("c1")).status).toBe(200);
    expect((await get("c2")).status).toBe(200);
  });

  it("charges simultaneous requests for one file once, and refunds a failure", async () => {
    vi.stubEnv("INSTAGRAM_QUOTA_PER_IP_PER_DAY", "1");
    download.mockRejectedValueOnce(new Error("boom"));
    expect((await get("d1")).status).toBe(500);
    const both = await Promise.all([get("d1"), get("d1", "2.2.2.2")]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    expect(download).toHaveBeenCalledTimes(2);
    expect((await get("d2")).status).toBe(429);
    expect((await get("d2", "2.2.2.2")).status).toBe(200);
  });
});
