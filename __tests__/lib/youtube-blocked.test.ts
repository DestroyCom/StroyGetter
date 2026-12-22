import { describe, expect, it } from "vitest";
import {
  isYoutubeBlockedError,
  isYoutubeBlockedText,
  YoutubeBlockedError,
  youtubeBlockedResponse,
} from "@/lib/youtube-blocked";

describe("isYoutubeBlockedText", () => {
  it("detects the bot check without cookies (curly apostrophe)", () => {
    expect(
      isYoutubeBlockedText("ERROR: [youtube] Ub9q-lvoZHs: Sign in to confirm you’re not a bot.")
    ).toBe(true);
  });

  it("detects the 'only images' shape seen with cookies", () => {
    expect(
      isYoutubeBlockedText(
        "WARNING: Only images are available for download. use --list-formats to see them\n" +
          "ERROR: [youtube] x: Requested format is not available."
      )
    ).toBe(true);
  });

  it("ignores a plain missing format and the age gate", () => {
    expect(isYoutubeBlockedText("ERROR: [youtube] x: Requested format is not available.")).toBe(
      false
    );
    expect(isYoutubeBlockedText("Sign in to confirm your age")).toBe(false);
  });

  it("still detects the block when the video id contains 'drm'", () => {
    expect(
      isYoutubeBlockedText(
        "WARNING: Only images are available for download.\n" +
          "ERROR: [youtube] abDrM12xyZ0: Requested format is not available."
      )
    ).toBe(true);
  });

  it("does not report a DRM-protected video as a block", () => {
    expect(
      isYoutubeBlockedText(
        "WARNING: [youtube] x: This video is DRM protected\n" +
          "WARNING: Only images are available for download."
      )
    ).toBe(false);
  });
});

describe("isYoutubeBlockedError", () => {
  it("reads the message and stderr of a yt-dlp error", () => {
    const err = Object.assign(new Error("Command failed"), {
      stderr: "ERROR: Sign in to confirm you're not a bot",
    });
    expect(isYoutubeBlockedError(err)).toBe(true);
    expect(isYoutubeBlockedError(new YoutubeBlockedError())).toBe(true);
    expect(isYoutubeBlockedError(new Error("ffmpeg exited with code 1"))).toBe(false);
    expect(isYoutubeBlockedError("nope")).toBe(false);
  });
});

describe("youtubeBlockedResponse", () => {
  it("is a 503 with a machine-readable code", async () => {
    const res = youtubeBlockedResponse();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: "YOUTUBE_BLOCKED" });
  });
});
