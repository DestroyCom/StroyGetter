# YouTube on the web version: getting past the bot wall

YouTube flags datacenter IPs and answers with _"Sign in to confirm you're not a bot"_.
Once the server IP is flagged, cookies and PO tokens alone stop being enough: the
YouTube traffic has to leave through another IP. StroyGetter routes **only YouTube**
(yt-dlp + youtubei.js) through `YOUTUBE_PROXY`; TikTok, Twitch and lyrics keep the server IP.

## Always on (no config)

- `--js-runtimes node`: since yt-dlp 2025.11, YouTube's n/sig challenges need a JS
  runtime. Only Deno is enabled by default, so without this flag yt-dlp gets few or no formats.
- The Docker image installs `yt-dlp[default]`, which brings `yt-dlp-ejs` (the solver scripts).

## Pick an egress, cheapest first

| Option | Cost | Notes |
| --- | --- | --- |
| **Cloudflare WARP** sidecar (`docker compose --profile youtube up -d`, `YOUTUBE_PROXY=http://warp:1080`) | Free | 5 minutes to try. WARP IPs are shared, so some get flagged too: restart the `warp` container to get another one. |
| **Home connection** over WireGuard/Tailscale (run a small HTTP/SOCKS proxy at home, `YOUTUBE_PROXY=socks5://<home-tailscale-ip>:1080`) | Free | Residential IP, rarely flagged. Bandwidth = your home upload speed; the home box must stay on. |
| **Residential proxy** (pay per GB) | ~€2–8/GB | Most reliable. Videos are heavy, so watch the bill (cap `MAX_FILESIZE`, maybe limit 4K). |
| **IPv6 rotation** (host with a routed /64) | Free | Only if the host gives a /64; YouTube may score the whole /64. |

## Recommended stack

1. `BGUTIL_BASE_URL=http://bgutil:4416` (PO tokens, sidecar in `docker-compose.yml`).
2. `YOUTUBE_PROXY` pointing at one of the egresses above.
3. Optional `COOKIES_PATH` from a **throwaway** Google account (never a personal one: it can be locked).
4. Keep yt-dlp current (`watch_ytdlp.yml` already bumps it).

## Checking it works

```bash
docker compose exec stroygetter sh -c \
  'node_modules/youtube-dl-exec/bin/yt-dlp --js-runtimes node --proxy "$YOUTUBE_PROXY" -F https://www.youtube.com/watch?v=dQw4w9WgXcQ'
```

A format table means the egress works. "Sign in to confirm" means that IP is flagged too.
