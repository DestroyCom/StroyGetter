import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { tempDir, rows, runProcess } = vi.hoisted(() => {
  const nodeFs = process.getBuiltinModule("node:fs");
  const dir = nodeFs.mkdtempSync(`${process.getBuiltinModule("node:os").tmpdir()}/media-`);
  return {
    tempDir: dir,
    rows: [] as Array<{ id: string; path: string; quality: string; key: string }>,
    runProcess: vi.fn(),
  };
});

vi.mock("@/lib/route-utils", () => ({ TEMP_DIR: tempDir }));
vi.mock("@/lib/ytdlp-binary", () => ({ getYtDlpBinaryPath: () => "yt-dlp" }));
vi.mock("@/lib/run-process", async (original) => ({
  ...(await original<typeof import("@/lib/run-process")>()),
  runProcess,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    file: {
      findFirst: async ({ where }: { where: { quality: string; video: { url: string } } }) =>
        rows.find((r) => r.quality === where.quality && r.key === where.video.url) ?? null,
      findMany: async ({
        where,
      }: {
        where: { quality: { not: string }; video: { url: string } };
      }) => rows.filter((r) => r.quality !== where.quality.not && r.key === where.video.url),
      delete: async ({ where }: { where: { id: string } }) => {
        rows.splice(
          rows.findIndex((r) => r.id === where.id),
          1
        );
      },
      deleteMany: async () => {},
      create: async ({ data }: { data: { path: string; quality: string; video: never } }) => {
        const { where } = (data.video as { connectOrCreate: { where: { url: string } } })
          .connectOrCreate;
        rows.push({ id: data.path, path: data.path, quality: data.quality, key: where.url });
      },
    },
  },
}));

import { getMediaFile, type MediaRequest } from "@/lib/media-download";
import { getMediaGate } from "@/lib/media-limits";
import { resolveTwitchRef, resolveTwitterRef } from "@/lib/media-ref";
import { ProcessError } from "@/lib/run-process";

const ref = resolveTwitchRef("https://clips.twitch.tv/Slug");
if (!ref) throw new Error("no ref");
const base = { ref, format: "720", title: "t", ipHash: "ip" };
const video: MediaRequest = { ...base, output: "video", quality: "720" };
const audio: MediaRequest = { ...base, output: "audio", ffmpegPath: "ffmpeg" };

/** Behaves like the real binaries: writes the file named in the arguments. */
const writeOutput = async (bin: string, args: string[]) => {
  const out = bin === "yt-dlp" ? args[args.indexOf("-o") + 1] : args[args.length - 1];
  fs.writeFileSync(out, bin);
};
const calls = () => runProcess.mock.calls.map(([bin]) => bin);
const leftovers = () => fs.readdirSync(path.join(tempDir, "source"));

beforeEach(() => {
  vi.unstubAllEnvs();
  rows.length = 0;
  getMediaGate("twitch").reset();
  runProcess.mockReset().mockImplementation(writeOutput);
  for (const dir of ["source", "cached"]) {
    fs.rmSync(path.join(tempDir, dir), { recursive: true, force: true });
    fs.mkdirSync(path.join(tempDir, dir));
  }
});
afterAll(() => {
  expect(tempDir.startsWith(os.tmpdir())).toBe(true);
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("getMediaFile", () => {
  it("downloads once, then serves the cache", async () => {
    expect(await getMediaFile(video)).toMatchObject({ kind: "file", cacheHit: false });
    expect(await getMediaFile(video)).toMatchObject({ kind: "file", cacheHit: true });
    expect(calls()).toEqual(["yt-dlp"]);
    expect(leftovers()).toEqual([]);
  });

  it("downloads again when the cached file is gone", async () => {
    const first = await getMediaFile(video);
    if (first.kind === "file") fs.rmSync(first.path);
    expect(await getMediaFile(video)).toMatchObject({ cacheHit: false });
    expect(rows).toHaveLength(1);
  });

  it("shares one download between concurrent requests", async () => {
    await Promise.all([getMediaFile(video), getMediaFile(video), getMediaFile(video)]);
    expect(calls()).toEqual(["yt-dlp"]);
  });

  it("makes the MP3 from a cached MP4 without asking the source, quota or not", async () => {
    vi.stubEnv("TWITCH_QUOTA_PER_IP_PER_DAY", "1");
    await getMediaFile(video);
    expect(await getMediaFile(audio)).toMatchObject({ kind: "file" });
    expect(calls()).toEqual(["yt-dlp", "ffmpeg"]);
  });

  it("downloads the audio when the cached MP4 can't be converted", async () => {
    await getMediaFile(video);
    runProcess.mockRejectedValueOnce(new ProcessError("ffmpeg failed", "no audio stream"));
    expect(await getMediaFile(audio)).toMatchObject({ kind: "file" });
    expect(calls()).toEqual(["yt-dlp", "ffmpeg", "yt-dlp", "ffmpeg"]);
    expect(leftovers()).toEqual([]);
  });

  it("reports why the source refused, cleans up and gives the personal slot back", async () => {
    vi.stubEnv("TWITCH_QUOTA_PER_IP_PER_DAY", "1");
    runProcess.mockImplementationOnce(async (bin: string, args: string[]) => {
      await writeOutput(bin, args);
      throw new ProcessError("yt-dlp failed", "ERROR: This clip is no longer available");
    });
    await expect(getMediaFile(video)).rejects.toMatchObject({ code: "MEDIA_UNAVAILABLE" });
    expect(leftovers()).toEqual([]);
    expect(await getMediaFile(video)).toMatchObject({ kind: "file" });
  });

  it("fails when yt-dlp succeeds without writing a file", async () => {
    runProcess.mockResolvedValueOnce(undefined);
    await expect(getMediaFile(video)).rejects.toThrow("without writing a file");
  });

  it("applies the personal quota, except to cache hits", async () => {
    vi.stubEnv("TWITCH_QUOTA_PER_IP_PER_DAY", "1");
    await getMediaFile(video);
    const other: MediaRequest = { ...video, quality: "480" };
    expect(await getMediaFile(other)).toMatchObject({ kind: "quota", reason: "personal" });
    expect(await getMediaFile(video)).toMatchObject({ kind: "file", cacheHit: true });
  });

  it("gives a request that joined a refused download its own decision", async () => {
    vi.stubEnv("TWITCH_QUOTA_PER_IP_PER_DAY", "1");
    await getMediaFile({ ...video, quality: "480" });
    const [refused, allowed] = await Promise.all([
      getMediaFile(video),
      getMediaFile({ ...video, ipHash: "someone-else" }),
    ]);
    expect(refused).toMatchObject({ kind: "quota", reason: "personal" });
    expect(allowed).toMatchObject({ kind: "file" });
  });

  it("checks everyone who joined, even after several refusals in a row", async () => {
    vi.stubEnv("TWITCH_QUOTA_PER_IP_PER_DAY", "1");
    await getMediaFile({ ...video, quality: "480", ipHash: "a" });
    await getMediaFile({ ...video, quality: "360", ipHash: "b" });
    const results = await Promise.all(
      ["a", "b", "c"].map((ipHash) => getMediaFile({ ...video, ipHash }))
    );
    expect(results.map((r) => r.kind)).toEqual(["quota", "quota", "file"]);
  });

  it("bounds conversions of cached videos, and refuses them when the queue is full", async () => {
    vi.stubEnv("TWITCH_MAX_CONCURRENT", "1");
    vi.stubEnv("TWITCH_MAX_QUEUE", "1");
    const audios = ["A", "B", "C"].map((slug): MediaRequest => {
      const clip = resolveTwitchRef(`https://clips.twitch.tv/${slug}`);
      if (!clip) throw new Error("no ref");
      return { ...audio, ref: clip };
    });
    for (const { ref: clip } of audios) await getMediaFile({ ...video, ref: clip });

    let running = 0;
    let peak = 0;
    runProcess.mockImplementation(async (bin: string, args: string[]) => {
      peak = Math.max(peak, ++running);
      await new Promise((r) => setTimeout(r, 5));
      await writeOutput(bin, args);
      running--;
    });
    const results = await Promise.all(audios.map((a) => getMediaFile(a)));
    expect(peak).toBe(1);
    expect(results.filter((r) => r.kind === "file")).toHaveLength(2);
    expect(results.find((r) => r.kind === "quota")).toMatchObject({ reason: "busy" });
  });
});

describe("X (Twitter)", () => {
  it("restricts yt-dlp to the twitter extractor and never sends the operator's cookies", async () => {
    const cookies = path.join(tempDir, "cookies.txt");
    fs.writeFileSync(cookies, "");
    vi.stubEnv("COOKIES_PATH", cookies);
    const xRef = resolveTwitterRef("https://x.com/user/status/12");
    if (!xRef) throw new Error("no ref");

    await getMediaFile({ ...video, ref: xRef, format: "http-832", quality: "http-832" });
    const xArgs: string[] = runProcess.mock.calls[0][1];
    expect(xArgs.join(" ")).toContain("--use-extractors twitter");
    expect(xArgs).not.toContain("--cookies");

    await getMediaFile(video);
    const twitchArgs: string[] = runProcess.mock.calls[1][1];
    expect(twitchArgs).toContain("--cookies");
    expect(twitchArgs).not.toContain("--use-extractors");
  });
});
