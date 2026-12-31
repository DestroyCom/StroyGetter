import { beforeEach, describe, expect, it, vi } from "vitest";

const search = vi.fn();
vi.mock("@/lib/innertube", () => ({ getInnertube: async () => ({ search }) }));

import { resolveVideoUrl } from "@/functions/resolveVideoUrl";

describe("resolveVideoUrl", () => {
  beforeEach(() => search.mockReset());

  it.each(["", "   ", "\n\t"])("rejects an empty query (%j) without searching", async (query) => {
    await expect(resolveVideoUrl(query)).rejects.toThrow("EMPTY_QUERY");
    expect(search).not.toHaveBeenCalled();
  });

  it("returns the canonical URL of an X post", async () => {
    await expect(resolveVideoUrl("https://twitter.com/user/status/123?s=20&t=a")).resolves.toBe(
      "https://x.com/i/status/123"
    );
  });

  it("does not search YouTube for an X link that is not a post", async () => {
    await expect(resolveVideoUrl("https://x.com/user")).rejects.toThrow("TWITTER_UNSUPPORTED_URL");
    expect(search).not.toHaveBeenCalled();
  });

  it("searches YouTube with the trimmed text", async () => {
    search.mockResolvedValue({ results: [{ type: "Video", id: "Ub9q-lvoZHs" }] });
    await expect(resolveVideoUrl("  some song ")).resolves.toBe(
      "https://www.youtube.com/watch?v=Ub9q-lvoZHs"
    );
    expect(search).toHaveBeenCalledWith("some song", { type: "video" });
  });
});
