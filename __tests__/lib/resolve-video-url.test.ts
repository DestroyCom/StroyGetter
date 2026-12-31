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

  it("searches YouTube with the trimmed text", async () => {
    search.mockResolvedValue({ results: [{ type: "Video", id: "Ub9q-lvoZHs" }] });
    await expect(resolveVideoUrl("  some song ")).resolves.toBe(
      "https://www.youtube.com/watch?v=Ub9q-lvoZHs"
    );
    expect(search).toHaveBeenCalledWith("some song", { type: "video" });
  });

  it("returns the canonical SoundCloud track URL, without tracking params", async () => {
    await expect(resolveVideoUrl("https://soundcloud.com/a/b?si=1&utm_source=x")).resolves.toBe(
      "https://soundcloud.com/a/b"
    );
  });

  it("refuses a SoundCloud playlist instead of searching it on YouTube", async () => {
    await expect(resolveVideoUrl("https://soundcloud.com/a/sets/b")).rejects.toThrow(
      "SOUNDCLOUD_NOT_TRACK"
    );
    expect(search).not.toHaveBeenCalled();
  });
});
