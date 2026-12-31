# Instagram

Downloads public Instagram posts without an account, with yt-dlp.

## What works

| Content | Supported |
| --- | --- |
| Reels and videos (`/reel/`, `/reels/`, `/p/`, `/tv/`) | MP4, MP3 |
| Photos | Largest size Instagram provides |
| Carousels (photos, videos, or both) | Each item on its own |
| App share links (`/share/reel/…`) | Yes, yt-dlp follows the redirect |
| Stories | No: login required. The page points to the desktop app, which uses the browser cookies of the user |
| Highlights, profiles, sound pages | No: login required, or not a post |
| Private or age-restricted posts | No: login required |

## How it works

1. `functions/fetchInstagramInfos.ts` runs `yt-dlp -J --ignore-no-formats-error`. The flag makes yt-dlp return photo entries too: they have no `formats`, only `thumbnails`, which are the photo itself in several sizes.
2. The JSON is kept in memory for 30 min. Downloads reuse it with `--load-info-json`, so they contact Instagram's CDN only, never the site.
3. MP4 and MP3 files are cached on disk like the other sources. Photos are streamed through `/api/download/instagram-image`.

Instagram's CDN sends `Cross-Origin-Resource-Policy: same-origin`, so browsers refuse to display its images on another site. Previews use the same proxy. Its URLs are signed: it only serves images of posts the server looked up.

## Browser impersonation is required

For anonymous access, yt-dlp must look like a browser, which needs the `curl_cffi` Python package. The Docker image installs it (`yt-dlp[default,curl-cffi]`). For local development, check with:

```bash
node_modules/youtube-dl-exec/bin/yt-dlp --list-impersonate-targets
```

If every target is listed as unavailable, install yt-dlp with `pip install "yt-dlp[default,curl-cffi]"` and copy it over that binary.

## When Instagram blocks the server

Instagram limits anonymous views per IP and then answers with a login page. The app then shows a message that points to the desktop app, and stops contacting Instagram for `INSTAGRAM_COOLDOWN_S`. If it keeps happening, lower `INSTAGRAM_MAX_PER_HOUR` or set `ENABLE_INSTAGRAM=false`. See [env-vars.md](env-vars.md).

## Testing against the real site

```bash
pnpm test __tests__/integration/instagram-fetch.test.ts
```
