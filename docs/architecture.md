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
    how-to-download-*/  # Guides. YouTube: copy in the page (English only). Other platforms: lib/guides + GuideArticle, all locales
    youtube-to-mp3/, youtube-to-wav/, twitch/, library-ready/, app/  # Landing pages
  api/
    download/video/            # YouTube MP4 (download + merge + cache)
    download/audio/            # YouTube MP3 / WAV (streamed)
    download/audio-library-ready/  # Tagged MP3 (cover, ID3, synced lyrics)
    download/tiktok-{video,audio,image}/  # TikTok (image = CDN stream-through proxy)
    download/twitch-{video,audio}/        # Twitch clips
    health/                    # Health check
components/custom/    # GetterInput, VideoSelect, VideoLoading, etc.
functions/            # Server actions: fetchVideoinfos, fetchTiktokInfos, fetchTiktokPhotoInfos, fetchTwitchInfos, getYoutubeUrl, resolveVideoUrl
lib/
  serverUtils.ts      # initializeConf, selectYtDlpPath, sanitizeFilename, yt_validate
  video-download.ts   # Core download orchestration
  route-utils.ts      # Shared route helpers (streaming, headers)
  rate-limiter.ts     # Per-IP rate limiting
  ytdlp-binary.ts     # yt-dlp binary selection
  ytdlp-cookies.ts    # Cookie file injection
  server-conf.ts      # Runtime config (env var parsing)
  metadata/, lyrics/  # Library Ready: YouTube Music metadata, LRClib / lyrics.ovh lyrics
  guides/             # Copy of the platform guides, one file per platform, every locale
  updates.ts          # News posts (English only), newest first
  types.ts
scripts/cleanup.ts    # Cron job: deletes old cached files + DB records
prisma/schema.prisma  # SQLite: Video (url unique) → File (hash unique)
```
