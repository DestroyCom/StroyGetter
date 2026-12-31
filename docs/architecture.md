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
    youtube-to-mp3/, youtube-to-wav/, twitch/, soundcloud/, instagram/, twitter/, library-ready/, app/  # Landing pages
  api/
    download/video/            # YouTube MP4 (download + merge + cache)
    download/audio/            # YouTube MP3 / WAV (streamed)
    download/audio-library-ready/  # Tagged MP3 (cover, ID3, synced lyrics)
    download/tiktok-{video,audio,image}/  # TikTok (image = CDN stream-through proxy)
    download/twitch-{video,audio}/        # Twitch clips
    download/instagram/                   # Instagram MP4 / MP3 (cached)
    download/instagram-image/             # Instagram images (signed CDN stream-through proxy)
    download/soundcloud/       # SoundCloud tracks: ?format=mp3|wav|library-ready
    download/twitter-{video,audio}/       # X (Twitter) videos and GIFs
    health/                    # Health check
components/custom/    # GetterInput, VideoSelect, VideoLoading, etc.
functions/            # Server actions: fetchVideoinfos, fetchTiktokInfos, fetchTiktokPhotoInfos, fetchTwitchInfos, fetchSoundcloudInfos, fetchInstagramInfos, fetchTwitterInfos, getYoutubeUrl, resolveVideoUrl
lib/
  serverUtils.ts      # initializeConf, selectYtDlpPath, sanitizeFilename, yt_validate
  video-download.ts   # YouTube download + merge
  media-route.ts      # GET handler shared by the TikTok / Twitch / X download routes
  media-ref.ts        # Pasted link → post ID and cache key (follows TikTok short links)
  media-info.ts       # TikTok / Twitch / X metadata cache (memory → SQLite → yt-dlp)
  media-download.ts   # TikTok / Twitch / X file cache, shared in-flight downloads, yt-dlp + ffmpeg
  media-limits.ts     # Per-source queue and quotas (download-gate.ts, shared with YouTube)
  media-errors.ts     # yt-dlp output → error codes the UI translates
  instagram-client.ts # All yt-dlp calls to Instagram (info cache, hourly limit, cooldown)
  instagram-post.ts   # Instagram JSON parsing, signed image URLs, error classification
  twitter.ts          # X (Twitter): post URL parsing, format list, yt-dlp restrictions
  route-utils.ts      # Shared route helpers (streaming, headers)
  rate-limiter.ts     # Per-IP rate limiting
  ytdlp-binary.ts     # yt-dlp binary selection
  ytdlp-cookies.ts    # Cookie file injection
  soundcloud-{url,info,download}.ts  # SoundCloud: URL parsing, track info, download + conversion
  server-conf.ts      # Runtime config (env var parsing)
  metadata/, lyrics/  # Library Ready: YouTube Music metadata, LRClib / lyrics.ovh lyrics
  guides/             # Copy of the platform guides, one file per platform, every locale
  updates.ts          # News posts (English only), newest first
  types.ts
scripts/cleanup.ts    # Cron job: deletes old cached files + DB records
prisma/schema.prisma  # SQLite: Video (url unique) → File (hash unique)
```
