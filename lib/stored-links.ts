import { intEnv } from "@/lib/env";
import { prisma } from "@/lib/prisma";

const DEFAULT_RETENTION_HOURS = 24;

/**
 * Deletes `Video` rows (link + title) that no longer serve either cache: no file left on disk and
 * no recent metadata. Called by the cleanup cron. `LINK_RETENTION_HOURS=0` keeps them forever.
 *
 * `createdAt`, not `updatedAt`: clearing expired metadata also bumps `updatedAt`.
 */
export async function deleteExpiredLinks(now = Date.now()): Promise<number> {
  const hours = intEnv("LINK_RETENTION_HOURS", DEFAULT_RETENTION_HOURS);
  if (hours === 0) return 0;
  const before = new Date(now - hours * 3600 * 1000);
  const { count } = await prisma.video.deleteMany({
    where: {
      createdAt: { lt: before },
      availableFiles: { none: {} },
      OR: [{ infoFetchedAt: null }, { infoFetchedAt: { lt: before } }],
    },
  });
  return count;
}
