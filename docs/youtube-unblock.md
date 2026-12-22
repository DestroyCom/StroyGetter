# YouTube on the web version: getting past the bot wall

YouTube flags IPs that download a lot (datacenter IPs first) and answers with
_"Sign in to confirm you're not a bot"_. Once an IP is flagged, cookies and PO tokens
alone stop being enough: the YouTube traffic has to leave through another IP. Flags are
often temporary, so first check whether the server's own IP works again: running direct
with tight quotas is the cheapest setup. StroyGetter routes **only YouTube**
(yt-dlp + youtubei.js) through `YOUTUBE_PROXY`; TikTok, Twitch and lyrics keep the server IP.

## Always on (no config)

- `--js-runtimes node`: since yt-dlp 2025.11, YouTube's n/sig challenges need a JS
  runtime. Only Deno is enabled by default, so without this flag yt-dlp gets few or no formats.
- The Docker image installs `yt-dlp[default]`, which brings `yt-dlp-ejs` (the solver scripts).

## Turning it on and off

Everything is opt-in. Without `YOUTUBE_PROXY`, nothing goes through a proxy; the
WARP and bgutil containers only start with `--profile youtube`. Remove the variable
and restart to go back to the server IP.

**Fallback:** the proxy is probed (TCP) every 30 s. If it is unreachable (e.g. the
WARP container is down), YouTube requests go out through the server IP and a warning
is logged; they switch back once the proxy answers again. youtubei.js calls also retry
directly on a proxy connection error. Set `YOUTUBE_PROXY_FALLBACK=false` to fail
instead. The fallback only covers a proxy that is _down_, not a proxy whose IP is
flagged by YouTube.

## Pick an egress, cheapest first

| Option | Cost | Notes |
| --- | --- | --- |
| **Direct IP + tight quotas** (no `YOUTUBE_PROXY`, low `YOUTUBE_QUOTA_GLOBAL_PER_HOUR`) | Free | Only if the server IP is not flagged (test below). Fewer downloads per hour lowers the odds of a new flag, but does not rule it out. |
| **Cloudflare WARP** sidecar (`docker compose --profile youtube up -d`, `YOUTUBE_PROXY=http://warp:1080`) | Free | WARP exit IPs are shared by many users and are often already blocked by YouTube: in a December 2026 test, every attempt through WARP was blocked (with or without cookies) while the direct connection worked. Test before relying on it. |
| **Home connection** over WireGuard/Tailscale (when hosted on a VPS: run a small HTTP/SOCKS proxy at home, `YOUTUBE_PROXY=socks5://<home-tailscale-ip>:1080`) | Free | Residential IP, rarely flagged. Bandwidth = your home upload speed. Useless if the server is already at home. |
| **Residential proxy** (pay per GB) | ~€2–8/GB | Most reliable. Videos are heavy, so watch the bill (cap `MAX_FILESIZE`, maybe limit 4K). |
| **IPv6 rotation** (host with a routed /64 or /56, typical of home ISPs) | Free | Needs network setup; YouTube may score the whole /64. |

## Recommended stack

1. `BGUTIL_BASE_URL=http://bgutil:4416` (PO tokens, sidecar in `docker-compose.yml`).
2. Direct IP with tight quotas if it works; otherwise `YOUTUBE_PROXY` pointing at an
   egress that passed the test below.
3. Optional `COOKIES_PATH` from a **throwaway** Google account (never a personal one: it can be locked).
4. Keep yt-dlp current (`watch_ytdlp.yml` already bumps it).

## Checking it works

```bash
docker compose exec stroygetter sh -c \
  'node_modules/youtube-dl-exec/bin/yt-dlp --js-runtimes node --proxy "$YOUTUBE_PROXY" -F https://www.youtube.com/watch?v=dQw4w9WgXcQ'
```

A format table means the egress works. "Sign in to confirm" means that IP is flagged too.

## Troubleshooting

- **Is the PO token plugin loaded?** `yt-dlp -v` must list
  `[pot] PO Token Providers: bgutil:http-2.0.2 (external)`. The image build fails if the
  plugin can't be imported; keep `BGUTIL_VERSION` (Dockerfile) and the `bgutil` image tag equal.
- **Few "Generating POT" lines in the bgutil logs is not a bug on its own:** yt-dlp only
  asks for a token for clients that need one (web clients). Clients like `tv` don't.
- **"Requested format is not available"**: if the log also has _"Only images are available
  for download"_, YouTube served no playable stream at all. That is the bot block (the shape
  it takes when cookies are sent) and is reported as `YOUTUBE_BLOCKED`. Without that warning,
  the itag listed earlier is no longer offered (another client, or info cached up to
  `YOUTUBE_INFO_TTL_HOURS`); downloads fall back to the best stream of the same height or lower.
- **Warnings are logged:** YouTube yt-dlp calls no longer pass `--no-warnings`, so alerts
  such as "cookies are no longer valid" show up in the logs.
- **No fake user agent:** the old `user-agent:googlebot` header was removed; announcing
  Googlebot from a non-Google IP (WARP, home) is a red flag for YouTube.
- **What users see when YouTube blocks the server:** the download routes answer
  `503 {"error":"YOUTUBE_BLOCKED"}` and the page shows a "YouTube is blocking our server"
  message with a link to the desktop app, instead of the raw yt-dlp error.
