/**
 * Failures the user can understand, read from yt-dlp / gallery-dl output. The codes go to
 * the client, which translates them. Raw output never does: it holds the full command line.
 */
export type MediaErrorCode =
  | "MEDIA_PRIVATE"
  | "MEDIA_UNAVAILABLE"
  | "MEDIA_MISSING_OR_BLOCKED"
  | "MEDIA_NO_VIDEO"
  | "SOURCE_BLOCKED";

const PATTERNS: Array<[RegExp, MediaErrorCode]> = [
  // yt-dlp words TikTok's status 10204 this way, but TikTok also sends it for deleted posts
  [/IP address is blocked/i, "MEDIA_MISSING_OR_BLOCKED"],
  [/HTTP Error 429|Too Many Requests/i, "SOURCE_BLOCKED"],
  [
    /do not have permission to view|requiring login|Log in(to| for) |only available for registered users|requires authentication|not authorized to view|age-restricted/i,
    "MEDIA_PRIVATE",
  ],
  // "status code 0" means the page could not be read, not that the post is gone
  [
    /no longer available|Video not available, status code (?!0\b)\d+|HTTP Error 404/i,
    "MEDIA_UNAVAILABLE",
  ],
  // X (Twitter). "No suitable extractor": the post only links to another site
  [
    /\[twitter\].*(API says|tweet is unavailable|#\d+ is unavailable|suspended)/i,
    "MEDIA_UNAVAILABLE",
  ],
  [/No video could be found|is not a video|No suitable extractor/i, "MEDIA_NO_VIDEO"],
];

/** yt-dlp's `ERROR: …` and gallery-dl's `[tiktok][error] …`. */
const ERROR_LINE = /^(?:ERROR:|\[[^\]]+\]\[error\])/;

/** Only error lines count: a warning can mention a login or a 429 the run recovered from. */
export function classifyMediaError(output: string): MediaErrorCode | null {
  const errors = output
    .split("\n")
    .filter((line) => ERROR_LINE.test(line))
    .join("\n");
  return PATTERNS.find(([pattern]) => pattern.test(errors))?.[1] ?? null;
}

const STATUS: Record<MediaErrorCode, number> = {
  MEDIA_PRIVATE: 403,
  MEDIA_UNAVAILABLE: 404,
  MEDIA_NO_VIDEO: 404,
  MEDIA_MISSING_OR_BLOCKED: 404,
  SOURCE_BLOCKED: 503,
};

export class MediaError extends Error {
  constructor(readonly code: MediaErrorCode) {
    super(code);
    this.name = "MediaError";
  }
}

export function mediaErrorResponse(err: MediaError): Response {
  return Response.json(
    { error: err.code },
    { status: STATUS[err.code], headers: { "Cache-Control": "no-store" } }
  );
}
