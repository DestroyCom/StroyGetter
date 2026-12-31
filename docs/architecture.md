## Architecture

```text
app/
  [locale]/
    page.tsx          # Home — URL input
    fetch/page.tsx    # Quality selection after URL submitted
    tiktok/page.tsx   # TikTok downloader page
    youtube/page.tsx  # YouTube-specific landing
    legal/            # DMCA, privacy, ToS pages
    updates/page.tsx  # Changelog
    youtube-to-mp3/, youtube-to-wav/, twitch/, twitter/, library-ready/, app/  # Landing pages
  api/
    download/video/            # YouTube MP4 (download + merge + cache)
    download/audio/            # YouTube MP3 / WAV (streamed)
    download/audio-library-ready/  # Tagged MP3 (cover, ID3, synced lyrics)
    download/tiktok-{video,audio,image}/  # TikTok (image = CDN stream-through proxy)
    download/twitch-{video,audio}/        # Twitch clips
    download/twitter-{video,audio}/       # X (Twitter) videos and GIFs
    download/twitter-media/               # Photos and GIFs of X posts with photos (stream-through)
    health/                    # Health check
components/custom/    # GetterInput, VideoSelect, VideoLoading, etc.
functions/            # Server actions: fetchVideoinfos, fetchTiktokInfos, fetchTiktokPhotoInfos, fetchTwitchInfos, fetchTwitterInfos, getYoutubeUrl, resolveVideoUrl
lib/
  serverUtils.ts      # initializeConf, selectYtDlpPath, sanitizeFilename, yt_validate
  video-download.ts   # YouTube download + merge
  media-route.ts      # GET handler shared by the TikTok / Twitch / X download routes
  media-ref.ts        # Pasted link → post ID and cache key (follows TikTok short links)
  media-info.ts       # TikTok / Twitch / X metadata cache (memory → SQLite → yt-dlp)
  media-download.ts   # TikTok / Twitch / X file cache, shared in-flight downloads, yt-dlp + ffmpeg
  media-limits.ts     # Per-source queue and quotas (download-gate.ts, shared with YouTube)
  media-errors.ts     # yt-dlp output → error codes the UI translates
  twitter.ts          # X (Twitter): post URL parsing, format list, yt-dlp restrictions
  twitter-media.ts    # X (Twitter): photos of a post, allowlist for the media route
  route-utils.ts      # Shared route helpers (streaming, headers)
  rate-limiter.ts     # Per-IP rate limiting
  ytdlp-binary.ts     # yt-dlp binary selection
  ytdlp-cookies.ts    # Cookie file injection
  server-conf.ts      # Runtime config (env var parsing)
  metadata/, lyrics/  # Library Ready: YouTube Music metadata, LRClib / lyrics.ovh lyrics
  types.ts
scripts/cleanup.ts    # Cron job: deletes old cached files + DB records
prisma/schema.prisma  # SQLite: Video (url unique) → File (hash unique)
```
