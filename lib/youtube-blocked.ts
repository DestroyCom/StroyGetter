/**
 * Detects YouTube's anti-bot block in yt-dlp output.
 *
 * Two shapes seen in production:
 * - without cookies: "Sign in to confirm you're not a bot"
 * - with cookies: "Only images are available for download", followed by
 *   "Requested format is not available" (YouTube returned no playable stream)
 */
const BLOCKED_PATTERNS = [/confirm you.re not a bot/i, /only images are available/i];

export function isYoutubeBlockedText(text: string): boolean {
  return BLOCKED_PATTERNS.some((re) => re.test(text));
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
