## Environment Variables

All vars are **server-only runtime** — no `NEXT_PUBLIC_*`. Configure in docker-compose; never rebuild the image to change these.

```env
DATABASE_URL=file:./database/dev.db   # SQLite path (required)
CLEANUP_INTERVAL=1                    # Days before file expiry (default: 1). Also the age after which cached/ files with no DB row are deleted; source/ leftovers go after 1 h.
LINK_RETENTION_HOURS=24               # Hours before the link and title of a video are deleted from the database, once it has no cached file and no recent info (default: 24, 0 = never).
CRON=0 * * * *                        # Cleanup schedule (default: hourly prod, every min dev). What expires is deleted at the next run.
MAX_FILESIZE=8G                       # Max size per yt-dlp stream (default: 8G). Passed as --max-filesize to yt-dlp.
COOKIES_PATH=/run/secrets/cookies.txt # Optional. Netscape-format cookies file for age-restricted videos. Mount via Docker secret/volume.
BGUTIL_BASE_URL=http://bgutil:4416   # Optional. bgutil PO token provider server (YouTube). See docs/youtube-unblock.md.
YOUTUBE_PROXY=http://warp:1080        # Optional. Proxy for all YouTube traffic (yt-dlp + youtubei.js). http(s):// or socks5://.
YOUTUBE_PROXY_FALLBACK=true           # Optional. When the proxy is unreachable, go out through the server IP (default). "false" = fail instead.
YTDLP_FORCE_IPV4=true                 # Optional. Pass --force-ipv4 to YouTube yt-dlp calls (avoids a flagged IPv6 /64).
YOUTUBE_INFO_TTL_HOURS=24             # Optional. How long YouTube video info (title, thumbnails, format list) is reused from SQLite before asking YouTube again (default: 24, 0 = memory cache only).
TRUSTED_PROXY_COUNT=0                 # Optional. Reverse proxies in front of the app that append to X-Forwarded-For. 0 (default) = first entry, forgeable unless your proxy overwrites the header. N = Nth entry from the right.
LOG_LEVEL=info                        # Pino log level: trace|debug|info|warn|error|fatal (default: debug dev, info prod)
SITE_URL=https://stroygetter.fr       # Canonical base URL — sitemap, robots.txt, OpenGraph, JSON-LD (default: stroygetter.fr)
GOOGLE_SITE_VERIFICATION=<token>      # Google Search Console verification token
YANDEX_SITE_VERIFICATION=<token>      # Yandex Webmaster verification token
BING_SITE_VERIFICATION=<token>        # Bing Webmaster token (msvalidate.01)
UMAMI_URL=...                         # Self-hosted Umami instance base URL (script, recorder, API)
UMAMI_WEBSITE_ID=<id>                 # Umami website ID for stroygetter.fr
EMAIL_DMCA=dmca@...                   # DMCA contact email shown in legal pages
EMAIL_PRIVACY=privacy@...            # Privacy contact email shown in legal pages
BANNER_TEXT=...                       # Optional. Non-empty string enables the news banner. Empty or unset = hidden.
BANNER_HREF=/tiktok                   # Optional. Link for the banner (relative path or absolute URL). Omit for text-only.
RATE_LIMIT_MAX_REQUESTS=10            # Per-IP API rate limit: max requests per window on /api routes (429 beyond). 0 = off.
RATE_LIMIT_WINDOW_S=60                # Window of the per-IP API rate limit, in seconds.
```

### Sources on / off

Every source is on by default. `"false"` turns it off: its links are refused, its download routes answer `410` and no request reaches it. Replace `TIKTOK` with `YOUTUBE`, `TWITCH`, `INSTAGRAM`, `SOUNDCLOUD` or `TWITTER` (X).

```env
ENABLE_TIKTOK=true                    # "false" turns the source off.
TIKTOK_DISABLED_MESSAGE=...           # Optional. Custom message shown in the search box when the source is off.
TIKTOK_DISABLED_HREF=/app             # Optional. Link for that message.
```

### YouTube download quotas

Protect the server IP from being flagged by YouTube. **On by default** with the values below. Web only (the native app downloads from the user's own connection). Every value falls back to its default when unset or invalid; `0` turns that single limit off.

```env
YOUTUBE_QUOTA_ENABLED=true            # Default on. "false" turns quotas, queue and spacing all off.
YOUTUBE_QUOTA_GLOBAL_PER_HOUR=60      # Max YouTube downloads per sliding hour, all users together. 0 = no limit.
YOUTUBE_QUOTA_PER_IP_PER_DAY=10       # Max YouTube downloads per client IP per sliding 24 h. 0 = no limit.
YOUTUBE_MAX_CONCURRENT=2              # Max YouTube downloads at once; extra requests wait in a queue. 0 = no limit.
YOUTUBE_DOWNLOAD_SPACING_MS=3000      # Pause between the end of a job and the start of the next. 0 = no pause.
YOUTUBE_MAX_QUEUE=20                  # Requests waiting beyond this are refused (503, "busy"). 0 = unbounded.
YOUTUBE_QUEUE_TIMEOUT_S=300           # Max wait in the queue before being refused (503). 0 = no timeout.
```

- Applies to `/api/download/video`, `/api/download/audio` (MP3/WAV) and `/api/download/audio-library-ready`.
- Only an actual download is charged, right before it starts. Free: cache hits (MP4 already merged), requests joining an in-flight download of the same file, video info lookups (cached in memory + SQLite, shared with the page that lists the formats, and not queued). The other sources have their own limits, below.
- A failed download gives the user's personal slot back; the global slot is kept (the request still reached YouTube). A request refused by the queue, or cancelled before its download started, gets both slots back.
- The per-IP quota uses the client IP from `X-Forwarded-For` / `X-Real-IP`: run behind a reverse proxy that overwrites these headers and keep the app port unreachable from outside, or a caller can pick which daily bucket is charged. The global quota applies either way.
- Refusals return `429` (`reason: "personal" | "global"`) or `503` (`reason: "busy"`) with `Retry-After` and `{ error: "YOUTUBE_QUOTA", reason, retryAfterSec }`. The UI shows a message and a link to `/app`.
- Counters live in memory: a container restart resets them.
- Start low and raise slowly: YouTube does not publish its thresholds.

### TikTok, Twitch, X, Instagram and SoundCloud limits

Same mechanism, one independent set per source: replace `TIKTOK_` with `TWITCH_`, `TWITTER_` (X), `INSTAGRAM_` or `SOUNDCLOUD_` (the last two have no `_INFO_TTL_HOURS`). Only the queue is on by default; the quotas are opt-in. `0` turns a single limit off.

```env
TIKTOK_QUOTA_ENABLED=true             # Default on. "false" turns quotas, queue and spacing all off, whatever the values below.
TIKTOK_MAX_CONCURRENT=3               # Max TikTok downloads at once; extra requests wait in a queue. 0 = no limit.
TIKTOK_MAX_QUEUE=20                   # Requests waiting beyond this are refused (503, "busy"). 0 = unbounded.
TIKTOK_QUEUE_TIMEOUT_S=60             # Max wait in the queue before being refused (503). 0 = no timeout.
TIKTOK_DOWNLOAD_SPACING_MS=0          # Pause between the end of a job and the start of the next. 0 = no pause.
TIKTOK_QUOTA_GLOBAL_PER_HOUR=0        # Max downloads per sliding hour, all users together. 0 = no limit (default).
TIKTOK_QUOTA_PER_IP_PER_DAY=0         # Max downloads per client IP per sliding 24 h. 0 = no limit (default).
TIKTOK_INFO_TTL_HOURS=24              # How long post info is reused from SQLite (0 = memory cache only). TikTok info is also dropped when its signed thumbnail URL expires.
```

- Free: cache hits, requests joining an in-flight download, info lookups, and an MP3 made from an MP4 that is already cached (that conversion still takes a download slot).
- SoundCloud files are not cached yet: every SoundCloud download counts.
- Refusals use the same statuses as YouTube, with `{ error: "DOWNLOAD_QUOTA", reason, retryAfterSec }`.
- Failures of the source itself return `{ error }`: `MEDIA_PRIVATE` (403), `MEDIA_UNAVAILABLE` (404), `MEDIA_NO_VIDEO` (404, X), `MEDIA_MISSING_OR_BLOCKED` (404, TikTok gives the same answer for a deleted post and a blocked IP) or `SOURCE_BLOCKED` (503).

### Instagram lookups

Instagram limits how many posts can be viewed without an account from one IP, so lookups are capped on top of the download limits above.

```env
INSTAGRAM_MAX_PER_HOUR=60             # Max posts looked up on Instagram per sliding hour, all users together. 0 = no limit. Also off when INSTAGRAM_QUOTA_ENABLED=false.
INSTAGRAM_COOLDOWN_S=900              # After Instagram blocks the server, wait this long before asking again. 0 = no pause.
```

- A post is looked up once and kept in memory for 30 min; downloading its files does not count here.
- Photos are streamed straight from Instagram's CDN: they only fall under the per-IP API rate limit.
- `COOKIES_PATH` is also passed to Instagram calls. Don't put an Instagram session in that file: every visitor's download would run as that account, which can get it banned.
- See [instagram.md](instagram.md) for what is supported.
