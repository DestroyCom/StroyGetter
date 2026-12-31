import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSoundcloudTrack } = vi.hoisted(() => ({ getSoundcloudTrack: vi.fn() }));
vi.mock("@/lib/soundcloud-info", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/soundcloud-info")>()),
  getSoundcloudTrack,
}));

import { getSoundcloudInfos } from "@/functions/fetchSoundcloudInfos";
import { SoundcloudError } from "@/lib/soundcloud-info";

const PRIVATE_TRACK = "https://soundcloud.com/a/b/s-SECRET";

describe("getSoundcloudInfos errors", () => {
  beforeEach(() => {
    getSoundcloudTrack.mockReset();
  });

  it("returns the code of a refusal", async () => {
    getSoundcloudTrack.mockRejectedValue(new SoundcloudError("SOUNDCLOUD_PROTECTED"));
    expect(await getSoundcloudInfos(PRIVATE_TRACK)).toEqual({ error: "SOUNDCLOUD_PROTECTED" });
  });

  it("never returns a raw yt-dlp error, which holds the private link", async () => {
    getSoundcloudTrack.mockRejectedValue(new Error(`Command failed: yt-dlp ${PRIVATE_TRACK}`));
    expect(await getSoundcloudInfos(PRIVATE_TRACK)).toEqual({ error: "SOUNDCLOUD_FAILED" });
  });
});
