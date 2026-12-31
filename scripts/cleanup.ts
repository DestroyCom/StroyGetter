"use server";

import fs from "node:fs";
import cron from "node-cron";
import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { TEMP_DIR } from "@/lib/route-utils";
import { deleteExpiredLinks } from "@/lib/stored-links";
import { sweepOrphanFiles } from "@/lib/temp-sweep";

const log = logger.child({ module: "cleanup" });

const CLEANUP_INTERVAL = process.env.CLEANUP_INTERVAL || "1";
const INTERVAL_DAYS = parseInt(CLEANUP_INTERVAL, 10);

const DEFAULT_CRON = process.env.NODE_ENV === "production" ? "0 * * * *" : "*/1 * * * *";
const CRON = process.env.CRON || DEFAULT_CRON;

export const initializeCleanup = async () => {
  log.info({ schedule: CRON, retentionDays: INTERVAL_DAYS }, "Cleanup cron scheduled");

  cron.schedule(CRON, async () => {
    const jobStart = Date.now();
    log.info({ retentionDays: INTERVAL_DAYS }, "Cleanup job started");

    let filesDeleted = 0;
    let filesSkipped = 0;
    let dbRecordsDeleted = 0;
    let dbRecordsFailed = 0;

    try {
      const expirationDate = new Date();
      expirationDate.setDate(expirationDate.getDate() - INTERVAL_DAYS);

      const oldFiles = await prisma.file.findMany({
        where: { createdAt: { lt: expirationDate } },
        include: { video: { select: { title: true } } },
      });

      log.info(
        { count: oldFiles.length, olderThan: expirationDate.toISOString() },
        "Stale files found for cleanup"
      );

      for (const file of oldFiles) {
        // ── File deletion ──────────────────────────────────────────────
        let unlinkOk = false;
        try {
          await fs.promises.unlink(file.path);
          unlinkOk = true;
          filesDeleted++;
          log.debug({ fileId: file.id, path: file.path }, "File deleted");
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code === "ENOENT") {
            // File already gone — still clean up the DB record
            unlinkOk = true;
            filesSkipped++;
            log.debug(
              { fileId: file.id, path: file.path },
              "File already absent on disk — cleaning DB record"
            );
          } else {
            filesSkipped++;
            log.error({ fileId: file.id, path: file.path, err }, "Failed to delete file");
          }
        }

        if (!unlinkOk) continue;

        // ── DB record deletion ─────────────────────────────────────────
        try {
          await prisma.file.delete({ where: { id: file.id } });
          dbRecordsDeleted++;
        } catch (err) {
          dbRecordsFailed++;
          log.error({ fileId: file.id, path: file.path, err }, "Failed to delete DB record");
        }
      }
    } catch (err) {
      log.error(
        { err, durationMs: Date.now() - jobStart },
        "Cleanup job encountered a fatal error"
      );
    }

    try {
      const known = await prisma.file.findMany({ select: { path: true } });
      const swept = await sweepOrphanFiles({
        tempDir: TEMP_DIR,
        knownPaths: known.map((f) => f.path),
        cachedMaxAgeMs: INTERVAL_DAYS * 24 * 60 * 60 * 1000,
      });
      if (swept.sourceDeleted || swept.cachedDeleted || swept.failed) {
        log.info(swept, "Orphan temp files swept");
      }
    } catch (err) {
      log.error({ err }, "Failed to sweep orphan temp files");
    }

    try {
      // Lazy import: youtube-video-info → serverUtils → this file would be a cycle
      const { clearExpiredVideoInfo } = await import("@/lib/youtube-video-info");
      const cleared = await clearExpiredVideoInfo();
      if (cleared) log.info({ cleared }, "Expired YouTube video info cleared");
      const { clearExpiredMediaInfo } = await import("@/lib/media-info");
      const mediaCleared = await clearExpiredMediaInfo();
      if (mediaCleared) log.info({ cleared: mediaCleared }, "Expired TikTok/Twitch info cleared");
    } catch (err) {
      log.error({ err }, "Failed to clear expired video info");
    }

    try {
      const linksDeleted = await deleteExpiredLinks();
      if (linksDeleted) log.info({ linksDeleted }, "Expired links and titles deleted");
    } catch (err) {
      log.error({ err }, "Failed to delete expired links");
    } finally {
      log.info(
        {
          filesDeleted,
          filesSkipped,
          dbRecordsDeleted,
          dbRecordsFailed,
          durationMs: Date.now() - jobStart,
        },
        "Cleanup job finished"
      );
    }
  });
};
