import * as fs from "node:fs";
import path from "node:path";

/** Files in source/ are scratch space: downloads in progress, prepared audio waiting to be fetched. */
export const SOURCE_MAX_AGE_MS = 60 * 60 * 1000;

export type SweepOptions = {
  tempDir: string;
  /** Paths still referenced by a File row: never deleted from cached/. */
  knownPaths: Iterable<string>;
  /** cached/ files with no File row are deleted once older than this. */
  cachedMaxAgeMs: number;
  sourceMaxAgeMs?: number;
  now?: number;
};

export type SweepResult = {
  sourceDeleted: number;
  cachedDeleted: number;
  failed: number;
};

/**
 * Deletes files the DB-driven cleanup never sees: leftovers in source/ after a crash,
 * timeout or kill, and files in cached/ whose File row was never written or was removed.
 * Age is based on mtime, so a file being written or recently reused is kept.
 */
export async function sweepOrphanFiles(opts: SweepOptions): Promise<SweepResult> {
  const now = opts.now ?? Date.now();
  const sourceMaxAgeMs = opts.sourceMaxAgeMs ?? SOURCE_MAX_AGE_MS;
  const known = new Set<string>();
  for (const p of opts.knownPaths) known.add(path.resolve(p));

  const result: SweepResult = { sourceDeleted: 0, cachedDeleted: 0, failed: 0 };

  const sweepDir = async (
    dir: string,
    maxAgeMs: number,
    keep: (absPath: string) => boolean,
    onDeleted: () => void
  ) => {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(dir, { withFileTypes: true });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return;
      throw err;
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const absPath = path.resolve(dir, entry.name);
      if (keep(absPath)) continue;
      try {
        const stat = await fs.promises.stat(absPath);
        if (now - stat.mtimeMs < maxAgeMs) continue;
        await fs.promises.unlink(absPath);
        onDeleted();
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") result.failed++;
      }
    }
  };

  await sweepDir(
    path.join(opts.tempDir, "source"),
    sourceMaxAgeMs,
    () => false,
    () => {
      result.sourceDeleted++;
    }
  );
  await sweepDir(
    path.join(opts.tempDir, "cached"),
    opts.cachedMaxAgeMs,
    (p) => known.has(p),
    () => {
      result.cachedDeleted++;
    }
  );

  return result;
}
