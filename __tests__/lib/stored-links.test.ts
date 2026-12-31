import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { deleteExpiredLinks } from "@/lib/stored-links";

const { deleteMany } = vi.hoisted(() => ({ deleteMany: vi.fn(async () => ({ count: 3 })) }));
vi.mock("@/lib/prisma", () => ({ prisma: { video: { deleteMany } } }));

const now = Date.UTC(2026, 0, 10);

beforeEach(() => deleteMany.mockClear());
afterEach(() => vi.unstubAllEnvs());

it("deletes links older than 24 h, but never one that still has a file or fresh metadata", async () => {
  expect(await deleteExpiredLinks(now)).toBe(3);
  const before = new Date(Date.UTC(2026, 0, 9));
  expect(deleteMany).toHaveBeenCalledWith({
    where: {
      createdAt: { lt: before },
      availableFiles: { none: {} },
      OR: [{ infoFetchedAt: null }, { infoFetchedAt: { lt: before } }],
    },
  });
});

it("reads the duration from the environment", async () => {
  vi.stubEnv("LINK_RETENTION_HOURS", "48");
  await deleteExpiredLinks(now);
  expect(deleteMany).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ createdAt: { lt: new Date(Date.UTC(2026, 0, 8)) } }),
    })
  );
});

it("keeps everything with LINK_RETENTION_HOURS=0", async () => {
  vi.stubEnv("LINK_RETENTION_HOURS", "0");
  expect(await deleteExpiredLinks(now)).toBe(0);
  expect(deleteMany).not.toHaveBeenCalled();
});
