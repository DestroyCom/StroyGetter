# StroyGetter Native — pointer

The native app lives in its own repository:
[DestroyCom/Stroygetter-Native](https://github.com/DestroyCom/Stroygetter-Native).

Its up-to-date AI/project context is
[`docs/ai-context.md`](https://github.com/DestroyCom/Stroygetter-Native/blob/main/docs/ai-context.md)
in that repo. This file used to hold the original bootstrap spec (Tauri v2, Android target,
no Twitch); that spec is obsolete and was removed to avoid conflicting context.

Current state, in short:

- Tauri v2 + Rust backend, React + Vite frontend, SQLite via rusqlite.
- Sidecars: `yt-dlp`, `ffmpeg`, `bgutil-pot`.
- Targets: Windows (NSIS), macOS Apple Silicon (dmg), Linux (AppImage, deb). Android was dropped.
- Sources: YouTube (video, MP3, WAV, Library Ready), TikTok video/audio, Twitch clips, SoundCloud tracks (MP3, WAV, Library Ready), X (Twitter) videos and GIFs.
- Download page: https://stroygetter.fr/app
