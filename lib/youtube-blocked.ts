/**
 * Detects YouTube's anti-bot block in yt-dlp output.
 *
 * Two shapes seen in production:
 * - without cookies: "Sign in to confirm you're not a bot"
 * - with cookies: "Only images are available for download", followed by
 *   "Requested format is not available" (YouTube returned no playable stream)
 */
export function isYoutubeBlockedText(text: string): boolean {
  if (/confirm you.re not a bot/i.test(text)) return true;
  // DRM-protected videos also end up with images only: that is not a block.
  return /only images are available/i.test(text) && !/\bdrm[ -]protected\b/i.test(text);
}

export function isYoutubeBlockedError(err: unknown): boolean {
  if (err instanceof YoutubeBlockedError) return true;
  if (!(err instanceof Error)) return false;
  const stderr = (err as { stderr?: unknown }).stderr;
  return isYoutubeBlockedText(`${err.message}\n${typeof stderr === "string" ? stderr : ""}`);
}

export class YoutubeBlockedError extends Error {
  constructor() {
    super("YOUTUBE_BLOCKED");
    this.name = "YoutubeBlockedError";
  }
}

/** 503 with a machine-readable code, so the client can show a clear message. */
export function youtubeBlockedResponse(): Response {
  return Response.json(
    { error: "YOUTUBE_BLOCKED" },
    { status: 503, headers: { "Retry-After": "600", "Cache-Control": "no-store" } }
  );
}
