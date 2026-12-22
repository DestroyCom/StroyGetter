import * as fs from "node:fs";
import * as os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SOURCE_MAX_AGE_MS, sweepOrphanFiles } from "@/lib/temp-sweep";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 21, 12);

let tempDir: string;

function touch(rel: string, ageMs: number): string {
  const p = path.join(tempDir, rel);
  fs.writeFileSync(p, "x");
  const t = new Date(NOW - ageMs);
  fs.utimesSync(p, t, t);
  return p;
}

beforeEach(() => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "sweep-"));
  fs.mkdirSync(path.join(tempDir, "source"));
  fs.mkdirSync(path.join(tempDir, "cached"));
});

afterEach(() => {
  fs.rmSync(tempDir, { recursive: true, force: true });
});

describe("sweepOrphanFiles", () => {
  it("deletes source files older than the source max age and keeps recent ones", async () => {
    const old = touch("source/old.part", SOURCE_MAX_AGE_MS + 1000);
    const fresh = touch("source/fresh.mp3", 10 * 60 * 1000);

    const res = await sweepOrphanFiles({
      tempDir,
      knownPaths: [],
      cachedMaxAgeMs: 7 * DAY,
      now: NOW,
    });

    expect(res).toEqual({ sourceDeleted: 1, cachedDeleted: 0, failed: 0 });
    expect(fs.existsSync(old)).toBe(false);
    expect(fs.existsSync(fresh)).toBe(true);
  });

  it("deletes old cached files without a DB row, keeps known and recent ones", async () => {
    const orphan = touch("cached/orphan.mp4", 8 * DAY);
    const known = touch("cached/known.mp4", 30 * DAY);
    const recentOrphan = touch("cached/recent.mp4", 1 * DAY);

    // DB paths may be relative: compare resolved paths
    const relKnown = path.relative(process.cwd(), known);

    const res = await sweepOrphanFiles({
      tempDir,
      knownPaths: [relKnown],
      cachedMaxAgeMs: 7 * DAY,
      now: NOW,
    });

    expect(res).toEqual({ sourceDeleted: 0, cachedDeleted: 1, failed: 0 });
    expect(fs.existsSync(orphan)).toBe(false);
    expect(fs.existsSync(known)).toBe(true);
    expect(fs.existsSync(recentOrphan)).toBe(true);
  });

  it("ignores subdirectories and missing folders", async () => {
    fs.mkdirSync(path.join(tempDir, "source", "nested"));
    fs.rmSync(path.join(tempDir, "cached"), { recursive: true });

    const res = await sweepOrphanFiles({
      tempDir,
      knownPaths: [],
      cachedMaxAgeMs: DAY,
      now: NOW,
    });

    expect(res).toEqual({ sourceDeleted: 0, cachedDeleted: 0, failed: 0 });
    expect(fs.existsSync(path.join(tempDir, "source", "nested"))).toBe(true);
  });
});
