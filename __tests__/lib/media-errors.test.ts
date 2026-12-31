import { describe, expect, it } from "vitest";
import { classifyMediaError, MediaError, mediaErrorResponse } from "@/lib/media-errors";

// Messages raised by yt-dlp's TikTok and Twitch extractors
describe("classifyMediaError", () => {
  it.each([
    [
      "ERROR: [TikTok] 1: Your IP address is blocked from accessing this post",
      "MEDIA_MISSING_OR_BLOCKED",
    ],
    ["ERROR: [TikTok] 1: HTTP Error 429: Too Many Requests", "SOURCE_BLOCKED"],
    [
      "ERROR: [TikTok] 1: You do not have permission to view this post. Log into an account that has access",
      "MEDIA_PRIVATE",
    ],
    [
      "ERROR: [TikTok] 1: TikTok is requiring login for access to this content. Use --cookies",
      "MEDIA_PRIVATE",
    ],
    [
      "ERROR: [TikTok] 1: This post may not be comfortable for some audiences. Log in for access",
      "MEDIA_PRIVATE",
    ],
    ["ERROR: [TikTok] 1: Video not available, status code 10204", "MEDIA_UNAVAILABLE"],
    ["ERROR: [twitch:clips] Slug: This clip is no longer available", "MEDIA_UNAVAILABLE"],
  ])("%s → %s", (text, code) => {
    expect(classifyMediaError(text)).toBe(code);
  });

  it("leaves other failures unclassified", () => {
    expect(
      classifyMediaError("ERROR: [TikTok] 1: Video not available, status code 0; please report")
    ).toBeNull();
    expect(classifyMediaError("ERROR: Requested format is not available")).toBeNull();
    expect(classifyMediaError("WARNING: Log in for access\nERROR: disk full")).toBeNull();
    expect(
      classifyMediaError("WARNING: HTTP Error 429: Too Many Requests\nERROR: disk full")
    ).toBeNull();
  });

  it("reads gallery-dl errors too", () => {
    expect(classifyMediaError("[tiktok][error] You do not have permission to view this post")).toBe(
      "MEDIA_PRIVATE"
    );
    expect(classifyMediaError("[tiktok][warning] HTTP Error 429")).toBeNull();
  });
});

it("maps each code to a status the client can read", async () => {
  const res = mediaErrorResponse(new MediaError("MEDIA_UNAVAILABLE"));
  expect(res.status).toBe(404);
  expect(await res.json()).toEqual({ error: "MEDIA_UNAVAILABLE" });
  expect(mediaErrorResponse(new MediaError("SOURCE_BLOCKED")).status).toBe(503);
});
