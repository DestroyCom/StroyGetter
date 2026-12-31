"use client";

import { AudioWaveform, Disc3, Download, Film, Music } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useDownloadState } from "@/components/custom/FetchPageShell";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getVideoInfos } from "@/functions/fetchVideoinfos";
import { Link, useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { postItemName } from "@/lib/post-filename";
import type { InstagramPostData, TikTokPhotoData, VideoData, VideoSource } from "@/lib/types";
import { TIKTOK_ITAG } from "@/lib/types";
import { cn } from "@/lib/utils";
import { PostSlider } from "./PostSlider";
import { TikTokPhotoSlider } from "./TikTokPhotoSlider";
import { TwitchCodecNote } from "./TwitchCodecNote";
import { VideoLoading } from "./VideoLoading";

const extractYtId = (url: string): string => url.match(/[?&]v=([^&]+)/)?.[1] ?? "";

/** Error codes with their own message; anything else shows a generic one. */
const INSTAGRAM_ERROR_KEYS = {
  INSTAGRAM_BLOCKED: "errorInstagramBlocked",
  INSTAGRAM_BUSY: "errorInstagramBusy",
  INSTAGRAM_UNAVAILABLE: "errorInstagramUnavailable",
  INSTAGRAM_UNSUPPORTED: "errorInstagramUnsupported",
  INSTAGRAM_STORY: "errorInstagramStory",
  INSTAGRAM_FAILED: "errorFetch",
} as const;

const instagramErrorKey = (code: string) =>
  code in INSTAGRAM_ERROR_KEYS
    ? INSTAGRAM_ERROR_KEYS[code as keyof typeof INSTAGRAM_ERROR_KEYS]
    : null;

const instagramDownloadUrl = (
  url: string,
  item: number,
  format: "mp4" | "mp3",
  title: string,
  name: string
): string =>
  `/api/download/instagram?${new URLSearchParams({ url, item: `${item}`, format, title, name })}`;

type QuotaReason = "global" | "personal" | "busy";

/** Thrown when YouTube's anti-bot check blocks the server. */
class YoutubeBlockedError extends Error {
  constructor() {
    super("YOUTUBE_BLOCKED");
  }
}

/** Thrown when the Instagram route answers with an error code. */
class InstagramDownloadError extends Error {}

/** Failures of the source itself, reported by the TikTok, Twitch and X routes. */
const MEDIA_ERROR_KEYS = {
  MEDIA_PRIVATE: "errorMediaPrivate",
  MEDIA_UNAVAILABLE: "errorMediaUnavailable",
  MEDIA_MISSING_OR_BLOCKED: "errorMediaMissingOrBlocked",
  SOURCE_BLOCKED: "errorSourceBlocked",
  MEDIA_NO_VIDEO: "errorTwitterNoVideo",
} as const;
type MediaErrorCode = keyof typeof MEDIA_ERROR_KEYS;

const isMediaErrorCode = (code: unknown): code is MediaErrorCode =>
  typeof code === "string" && Object.hasOwn(MEDIA_ERROR_KEYS, code);

class SourceError extends Error {
  constructor(readonly code: MediaErrorCode) {
    super(code);
  }
}

async function readMediaErrorCode(res: Response): Promise<MediaErrorCode | null> {
  try {
    const body = (await res.json()) as { error?: string };
    return isMediaErrorCode(body.error) ? body.error : null;
  } catch {
    return null;
  }
}

/** Thrown when the server refuses a download because a limit is reached. */
class QuotaError extends Error {
  constructor(readonly reason: QuotaReason) {
    super(`QUOTA:${reason}`);
  }
}

/** Error codes returned for SoundCloud tracks, with their message. */
const SOUNDCLOUD_ERROR_KEYS = {
  SOUNDCLOUD_NOT_TRACK: "errorSoundcloudNotTrack",
  SOUNDCLOUD_PROTECTED: "errorSoundcloudProtected",
  SOUNDCLOUD_NOT_FOUND: "errorSoundcloudNotFound",
  SOUNDCLOUD_FAILED: "errorFetch",
} as const;

type SoundcloudCode = keyof typeof SOUNDCLOUD_ERROR_KEYS;

const isSoundcloudCode = (code: unknown): code is SoundcloudCode =>
  typeof code === "string" && Object.hasOwn(SOUNDCLOUD_ERROR_KEYS, code);

const soundcloudErrorKey = (code: unknown) =>
  isSoundcloudCode(code) ? SOUNDCLOUD_ERROR_KEYS[code] : undefined;

class SoundcloudRefusedError extends Error {
  constructor(readonly code: SoundcloudCode) {
    super(code);
  }
}

async function readSoundcloudCode(res: Response): Promise<SoundcloudCode | null> {
  if (res.status !== 422) return null;
  try {
    const body = (await res.json()) as { error?: string };
    return isSoundcloudCode(body.error) ? body.error : null;
  } catch {
    return null;
  }
}

async function readQuotaReason(res: Response): Promise<QuotaReason | null> {
  if (res.status !== 429 && res.status !== 503) return null;
  try {
    const body = (await res.json()) as { error?: string; reason?: QuotaReason };
    const isQuota = body.error === "YOUTUBE_QUOTA" || body.error === "DOWNLOAD_QUOTA";
    return isQuota && body.reason ? body.reason : null;
  } catch {
    return null;
  }
}

async function isYoutubeBlockedResponse(res: Response): Promise<boolean> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error === "YOUTUBE_BLOCKED";
  } catch {
    return false;
  }
}

type YoutubeFmt = "mp4" | "mp3" | "wav" | "library-ready";
type TikTokFmt = "tiktok-watermark" | "tiktok-no-watermark" | "tiktok-audio";
type TwitchFmt = "twitch-video" | "twitch-audio";
type InstagramFmt = "instagram-video" | "instagram-audio";
type TwitterFmt = "twitter-video" | "twitter-audio";
type Fmt = YoutubeFmt | TikTokFmt | TwitchFmt | InstagramFmt | TwitterFmt;

interface Props {
  source: VideoSource;
}

const SOURCE_NAMES: Record<Props["source"], string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  twitch: "Twitch",
  instagram: "Instagram",
  soundcloud: "SoundCloud",
  twitter: "X",
};

export const VideoSelect = ({ source }: Props) => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const videoUrl = searchParams.get("videoUrl");
  const t = useTranslations("videoSelect");
  const [hasAudio, setHasAudio] = useState(true);

  const YOUTUBE_TABS: { id: YoutubeFmt; label: string; sub: string; Icon: typeof Film }[] = [
    {
      id: "library-ready",
      label: t("formatLibraryReady"),
      sub: t("formatLibraryReadySub"),
      Icon: Disc3,
    },
    { id: "mp4", label: t("formatMp4"), sub: t("formatMp4Sub"), Icon: Film },
    { id: "mp3", label: t("formatMp3"), sub: t("formatMp3Sub"), Icon: Music },
    { id: "wav", label: t("formatWav"), sub: t("formatWavSub"), Icon: AudioWaveform },
  ];

  const TIKTOK_TABS: { id: TikTokFmt; label: string; sub: string; Icon: typeof Film }[] = [
    {
      id: "tiktok-no-watermark",
      label: t("formatTiktokNoWatermark"),
      sub: t("formatTiktokNoWatermarkSub"),
      Icon: Film,
    },
    {
      id: "tiktok-watermark",
      label: t("formatTiktokWatermark"),
      sub: t("formatTiktokWatermarkSub"),
      Icon: Film,
    },
    {
      id: "tiktok-audio",
      label: t("formatTiktokAudio"),
      sub: t("formatTiktokAudioSub"),
      Icon: Music,
    },
  ];

  const TWITCH_TABS: { id: TwitchFmt; label: string; sub: string; Icon: typeof Film }[] = [
    {
      id: "twitch-video",
      label: t("formatTwitchVideo"),
      sub: t("formatTwitchVideoSub"),
      Icon: Film,
    },
    {
      id: "twitch-audio",
      label: t("formatTwitchAudio"),
      sub: t("formatTwitchAudioSub"),
      Icon: Music,
    },
  ];

  const INSTAGRAM_TABS: { id: InstagramFmt; label: string; sub: string; Icon: typeof Film }[] = [
    {
      id: "instagram-video",
      label: t("formatInstagramVideo"),
      sub: t("formatInstagramVideoSub"),
      Icon: Film,
    },
    {
      id: "instagram-audio",
      label: t("formatInstagramAudio"),
      sub: t("formatInstagramAudioSub"),
      Icon: Music,
    },
  ];

  const TWITTER_TABS: { id: TwitterFmt; label: string; sub: string; Icon: typeof Film }[] = [
    {
      id: "twitter-video",
      label: t("formatTwitterVideo"),
      sub: t("formatTwitterVideoSub"),
      Icon: Film,
    },
    {
      id: "twitter-audio",
      label: t("formatTwitterAudio"),
      sub: t("formatTwitterAudioSub"),
      Icon: Music,
    },
  ];

  // SoundCloud is audio only: same outputs as YouTube, minus the video
  const SOUNDCLOUD_TABS = YOUTUBE_TABS.filter((tab) => tab.id !== "mp4");

  const EDU_CARDS =
    source === "tiktok"
      ? [
          { title: t("eduCardTiktok1Title"), desc: t("eduCardTiktok1Desc") },
          { title: t("eduCardTiktok2Title"), desc: t("eduCardTiktok2Desc") },
          { title: t("eduCardTiktok3Title"), desc: t("eduCardTiktok3Desc") },
        ]
      : source === "twitch"
        ? [
            { title: t("eduCardTwitch1Title"), desc: t("eduCardTwitch1Desc") },
            { title: t("eduCardTwitch2Title"), desc: t("eduCardTwitch2Desc") },
            { title: t("eduCardTwitch3Title"), desc: t("eduCardTwitch3Desc") },
          ]
        : source === "twitter"
          ? [
              { title: t("eduCardTwitter1Title"), desc: t("eduCardTwitter1Desc") },
              { title: t("eduCardTwitter2Title"), desc: t("eduCardTwitter2Desc") },
              { title: t("eduCardTwitter3Title"), desc: t("eduCardTwitter3Desc") },
            ]
          : source === "instagram"
            ? [
                { title: t("eduCardInstagram1Title"), desc: t("eduCardInstagram1Desc") },
                { title: t("eduCardInstagram2Title"), desc: t("eduCardInstagram2Desc") },
                { title: t("eduCardInstagram3Title"), desc: t("eduCardInstagram3Desc") },
              ]
            : source === "soundcloud"
              ? [
                  { title: t("eduCard1Title"), desc: t("eduCard1Desc") },
                  { title: t("eduCardSoundcloud2Title"), desc: t("eduCardSoundcloud2Desc") },
                  { title: t("eduCardSoundcloud3Title"), desc: t("eduCardSoundcloud3Desc") },
                ]
              : [
                  { title: t("eduCard1Title"), desc: t("eduCard1Desc") },
                  { title: t("eduCard2Title"), desc: t("eduCard2Desc") },
                  { title: t("eduCard3Title"), desc: t("eduCard3Desc") },
                ];

  // Landing pages (/youtube-to-mp3, /youtube-to-wav) forward their format via ?format=
  const requestedFmt = (source === "soundcloud" ? SOUNDCLOUD_TABS : YOUTUBE_TABS).find(
    (tab) => tab.id === searchParams.get("format")
  )?.id;
  const defaultFmt: Fmt =
    source === "tiktok"
      ? "tiktok-no-watermark"
      : source === "twitch"
        ? "twitch-video"
        : source === "instagram"
          ? "instagram-video"
          : source === "twitter"
            ? "twitter-video"
            : (requestedFmt ?? "library-ready");

  const [videoData, setVideoData] = useState<VideoData["video_details"] | null>(null);
  const [formats, setFormats] = useState<VideoData["format"] | null>(null);
  const [fmt, setFmt] = useState<Fmt>(defaultFmt);
  const [selectedItag, setSelectedItag] = useState<string>("");

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isStoryLink, setIsStoryLink] = useState(false);
  const { isDownloading, setIsDownloading } = useDownloadState();
  const [loadProgress, setLoadProgress] = useState(0);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [showNativeCta, setShowNativeCta] = useState(false);
  const [photoData, setPhotoData] = useState<TikTokPhotoData | null>(null);
  const [instagramPost, setInstagramPost] = useState<InstagramPostData | null>(null);

  const FORMAT_TABS =
    source === "tiktok"
      ? TIKTOK_TABS
      : source === "twitch"
        ? TWITCH_TABS
        : source === "instagram"
          ? // Silent videos have no audio track to extract
            INSTAGRAM_TABS.filter(
              (tab) => tab.id !== "instagram-audio" || instagramPost?.items[0].hasAudio
            )
          : source === "soundcloud"
            ? SOUNDCLOUD_TABS
            : source === "twitter"
              ? TWITTER_TABS.filter((tab) => tab.id !== "twitter-audio" || hasAudio)
              : YOUTUBE_TABS;

  useEffect(() => {
    if (!videoUrl) router.push("/");
  }, [videoUrl, router]);

  useEffect(() => {
    if (!videoUrl) return;
    setError(null);
    setIsStoryLink(false);
    setDownloadError(null);
    setShowNativeCta(false);
    setPhotoData(null);
    setInstagramPost(null);
    setIsLoading(true);
    setFmt(defaultFmt);

    getVideoInfos(videoUrl)
      .then((value) => {
        // Photo post — render slider instead of format picker
        if ("type" in value && value.type === "photo") {
          setPhotoData(value);
          setIsLoading(false);
          track("video_loaded", {
            source,
            title: value.video_details.title,
            author: value.video_details.author,
            duration_s: 0,
            format_count: value.images.length,
          });
          return;
        }
        if ("type" in value && value.type === "instagram") {
          setInstagramPost(value);
          // A single video uses the format picker below, everything else the slider
          setVideoData({
            ...value.video_details,
            description: "",
            // Instagram often leaves it out: an empty string hides the badge
            duration: value.items[0].duration ? String(Math.round(value.items[0].duration)) : "",
          });
          setIsLoading(false);
          track("video_loaded", {
            source,
            title: value.video_details.title,
            author: value.video_details.author,
            duration_s: value.items[0].duration,
            format_count: value.items.length,
          });
          return;
        }
        if (value.error) {
          const instagramKey = instagramErrorKey(value.error);
          const soundcloudKey = soundcloudErrorKey(value.error);
          const errorMessage = instagramKey
            ? t(instagramKey)
            : value.error === "AGE_RESTRICTED"
              ? t("errorAgeRestricted")
              : value.error === "TWITCH_VOD_DISABLED"
                ? t("errorTwitchVodDisabled")
                : value.error === "SOURCE_DISABLED"
                  ? t("errorSourceDisabled", { source: SOURCE_NAMES[source] })
                  : value.error === "YOUTUBE_BLOCKED"
                    ? t("errorYoutubeBlocked")
                    : soundcloudKey
                      ? t(soundcloudKey)
                      : isMediaErrorCode(value.error)
                        ? t(MEDIA_ERROR_KEYS[value.error as MediaErrorCode], {
                            source: SOURCE_NAMES[source],
                          })
                        : value.error === "TWITTER_UNSUPPORTED_URL"
                          ? t("errorTwitterUnsupportedUrl")
                          : value.error === "FETCH_FAILED"
                            ? t("errorFetch")
                            : value.error;
          track("error_displayed", { source, type: "video_load_error", message: value.error });
          setError(errorMessage);
          setIsStoryLink(value.error === "INSTAGRAM_STORY");
          setIsLoading(false);
          return;
        }
        setVideoData(value.video_details);
        setFormats(value.format);
        setHasAudio(value.hasAudio !== false);
        if (source === "youtube" && value.format?.[0]?.itag) {
          setSelectedItag(value.format[0].itag.toString());
        }
        if ((source === "twitch" || source === "twitter") && value.format?.[0]?.formatId) {
          setSelectedItag(value.format[0].formatId);
        }
        setIsLoading(false);
        track("video_loaded", {
          source,
          title: value.video_details.title,
          author: value.video_details.author,
          duration_s: Number(value.video_details.duration),
          format_count: value.format?.length ?? 0,
          ...(source === "youtube" && { video_id: extractYtId(videoUrl as string) }),
        });
      })
      .catch((e: unknown) => {
        const message = e instanceof Error ? e.message : "fetch_failed";
        track("error_displayed", { source, type: "fetch_error", message });
        setError(t("errorFetch"));
        setIsLoading(false);
      });
  }, [videoUrl, t, source, defaultFmt]);

  useEffect(() => {
    if (!isDownloading) return;
    const start = Date.now();
    const iv = setInterval(() => {
      const elapsed = Date.now() - start;
      setLoadProgress(90 * (1 - Math.exp(-elapsed / 10000)));
    }, 25);
    return () => clearInterval(iv);
  }, [isDownloading]);

  const handleFmtChange = (next: Fmt) => {
    if (next === fmt) return;
    track("format_changed", { from: fmt, to: next, source });
    setFmt(next);
  };

  const quotaMessage = (reason: QuotaReason): string => {
    const values = { source: SOURCE_NAMES[source] };
    if (reason === "personal") return t("errorQuotaPersonal", values);
    if (reason === "global") return t("errorQuotaGlobal", values);
    return t("errorQuotaBusy", values);
  };

  const handleDownload = async () => {
    if (!videoUrl || !videoData) return;
    setDownloadError(null);
    setShowNativeCta(false);
    setIsDownloading(true);
    setLoadProgress(0);
    const downloadStartMs = Date.now();

    const videoId = source === "youtube" ? extractYtId(videoUrl) : undefined;
    const quality =
      fmt === "mp4"
        ? (formats?.find((f) => f.itag.toString() === selectedItag)?.qualityLabel ?? selectedItag)
        : fmt === "twitch-video" || fmt === "twitter-video"
          ? (formats?.find((f) => f.formatId === selectedItag)?.qualityLabel ?? selectedItag)
          : fmt;

    track("download_started", {
      ...(videoId !== undefined && { video_id: videoId }),
      title: videoData.title,
      format: fmt,
      quality,
      source,
    });

    if (fmt === "library-ready") {
      track("library_ready_used", { video_id: videoId, title: videoData.title, source });
    }

    try {
      const encoded = encodeURIComponent(videoUrl);
      let apiUrl: string;

      if (source === "soundcloud") apiUrl = `/api/download/soundcloud?url=${encoded}&format=${fmt}`;
      else if (fmt === "mp3") apiUrl = `/api/download/audio?url=${encoded}`;
      else if (fmt === "wav") apiUrl = `/api/download/audio?url=${encoded}&format=wav`;
      else if (fmt === "library-ready") apiUrl = `/api/download/audio-library-ready?url=${encoded}`;
      else if (fmt === "mp4") apiUrl = `/api/download/video?url=${encoded}&quality=${selectedItag}`;
      else if (fmt === "tiktok-watermark")
        apiUrl = `/api/download/tiktok-video?url=${encoded}&quality=${TIKTOK_ITAG.WATERMARK}&title=${encodeURIComponent(videoData.title)}`;
      else if (fmt === "tiktok-no-watermark")
        apiUrl = `/api/download/tiktok-video?url=${encoded}&quality=${TIKTOK_ITAG.NO_WATERMARK}&title=${encodeURIComponent(videoData.title)}`;
      else if (fmt === "twitch-video")
        apiUrl = `/api/download/twitch-video?url=${encoded}&quality=${encodeURIComponent(selectedItag)}&title=${encodeURIComponent(videoData.title)}`;
      else if (fmt === "twitch-audio")
        apiUrl = `/api/download/twitch-audio?url=${encoded}&title=${encodeURIComponent(videoData.title)}`;
      else if (fmt === "instagram-video" || fmt === "instagram-audio")
        apiUrl = instagramDownloadUrl(
          videoUrl,
          1,
          fmt === "instagram-audio" ? "mp3" : "mp4",
          videoData.title,
          instagramPost?.fileName ?? videoData.title
        );
      else if (fmt === "twitter-video")
        apiUrl = `/api/download/twitter-video?url=${encoded}&quality=${encodeURIComponent(selectedItag)}&title=${encodeURIComponent(videoData.title)}`;
      else if (fmt === "twitter-audio")
        apiUrl = `/api/download/twitter-audio?url=${encoded}&title=${encodeURIComponent(videoData.title)}`;
      else
        apiUrl = `/api/download/tiktok-audio?url=${encoded}&title=${encodeURIComponent(videoData.title)}`;

      // Step 1: the server prepares the file (yt-dlp/ffmpeg) and returns a short-lived link.
      // Errors still surface here as HTTP errors.
      const res = await fetch(`${apiUrl}&prepare=1`);
      if (!res.ok) {
        if (res.status === 503 && (await isYoutubeBlockedResponse(res.clone()))) {
          throw new YoutubeBlockedError();
        }
        const soundcloudCode = await readSoundcloudCode(res.clone());
        if (soundcloudCode) throw new SoundcloudRefusedError(soundcloudCode);
        const mediaError = await readMediaErrorCode(res.clone());
        if (mediaError) throw new SourceError(mediaError);
        const quotaReason = await readQuotaReason(res.clone());
        if (quotaReason) throw new QuotaError(quotaReason);
        if (source === "instagram") {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new InstagramDownloadError(body?.error ?? "Download failed");
        }
        throw new Error("Download failed");
      }
      const { downloadUrl } = (await res.json()) as { downloadUrl?: string };
      if (!downloadUrl) throw new Error("Download failed");

      setLoadProgress(100);

      // Step 2: hand the file to the browser's download manager. It streams straight to
      // disk with real progress, instead of buffering the whole file in memory as a Blob.
      // The filename comes from the server's Content-Disposition header.
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = "";
      document.body.appendChild(a);
      a.click();
      a.remove();

      track("download_completed", {
        ...(videoId !== undefined && { video_id: videoId }),
        title: videoData.title,
        format: fmt,
        quality,
        source,
        duration_s: Number(videoData.duration ?? 0),
        download_duration_ms: Date.now() - downloadStartMs,
      });
    } catch (e) {
      const reason = e instanceof Error ? e.message : "unknown";
      track("download_failed", {
        ...(videoId !== undefined && { video_id: videoId }),
        format: fmt,
        reason,
        source,
      });
      if (e instanceof QuotaError) {
        const message = quotaMessage(e.reason);
        track("error_displayed", { source, type: "quota_error", message: e.reason });
        setDownloadError(message);
        setShowNativeCta(true);
      } else if (e instanceof InstagramDownloadError) {
        const key = instagramErrorKey(e.message);
        track("error_displayed", { source, type: "instagram_error", message: e.message });
        setDownloadError(key ? t(key) : t("errorDownload"));
        setShowNativeCta(e.message === "INSTAGRAM_BLOCKED" || e.message === "INSTAGRAM_BUSY");
      } else if (e instanceof YoutubeBlockedError) {
        track("error_displayed", { source, type: "youtube_blocked", message: "YOUTUBE_BLOCKED" });
        setDownloadError(t("errorYoutubeBlocked"));
        setShowNativeCta(true);
      } else if (e instanceof SoundcloudRefusedError) {
        track("error_displayed", { source, type: "source_error", message: e.code });
        setDownloadError(t(SOUNDCLOUD_ERROR_KEYS[e.code]));
      } else if (e instanceof SourceError) {
        track("error_displayed", { source, type: "source_error", message: e.code });
        setDownloadError(t(MEDIA_ERROR_KEYS[e.code], { source: SOURCE_NAMES[source] }));
        setShowNativeCta(e.code === "SOURCE_BLOCKED" || e.code === "MEDIA_MISSING_OR_BLOCKED");
      } else {
        track("error_displayed", { source, type: "download_error", message: t("errorDownload") });
        setDownloadError(t("errorDownload"));
      }
    }
    setIsDownloading(false);
  };

  if (isLoading) return <VideoLoading />;
  if (photoData) return <TikTokPhotoSlider data={photoData} />;
  if (
    instagramPost &&
    videoUrl &&
    (instagramPost.items.length > 1 || instagramPost.items[0].kind === "photo")
  ) {
    const { title, author } = instagramPost.video_details;
    return (
      <PostSlider
        source="instagram"
        title={title}
        author={author}
        items={instagramPost.items.map((item) => {
          const fileName = postItemName(
            instagramPost.fileName,
            item.index,
            instagramPost.items.length
          );
          return {
            kind: item.kind,
            fileName,
            previewUrl: item.previewUrl,
            downloadUrl:
              item.kind === "video"
                ? `${instagramDownloadUrl(videoUrl, item.index, "mp4", title, fileName)}&prepare=1`
                : item.imageUrl,
          };
        })}
        errorText={(code) => {
          const quotaReason = code.match(/^DOWNLOAD_QUOTA:(personal|global|busy)$/)?.[1];
          if (quotaReason) return quotaMessage(quotaReason as QuotaReason);
          const key = instagramErrorKey(code);
          return key ? t(key) : null;
        }}
      />
    );
  }

  if (error || !videoData) {
    return (
      <div className="mx-auto flex min-h-48 w-full max-w-5xl items-center justify-center rounded-2xl border-2 border-dashed border-stroy-800">
        {isStoryLink ? (
          <p className="px-4 text-center font-bold text-white">
            {error}{" "}
            <Link
              href="/app"
              className="underline underline-offset-2 hover:text-stroy-200"
              onClick={() => track("story_native_cta_clicked", { source: "instagram" })}
            >
              {t("instagramStoryCta")}
            </Link>
          </p>
        ) : (
          <p className="text-center font-bold text-white">ERROR: {error ?? "An error occurred"}</p>
        )}
      </div>
    );
  }

  const currentFmt = FORMAT_TABS.find((tab) => tab.id === fmt) ?? FORMAT_TABS[0];

  return (
    <div className="mx-auto max-w-270">
      {/* ── Result card ── */}
      <div className="overflow-hidden rounded-2xl border border-white/6 bg-stroy-800 lg:grid lg:grid-cols-[440px_minmax(0,1fr)]">
        {/* Thumbnail */}
        <div className="relative flex min-h-40 items-center justify-center bg-stroy-900 lg:min-h-70">
          <div className="absolute inset-0 bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.025)_0_14px,transparent_14px_28px)]" />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {videoData.thumbnail ? (
            <img
              src={videoData.thumbnail}
              alt={t("thumbnailAlt", { title: videoData.title })}
              className="relative z-10 h-full max-h-[max(60vh,56.25vw)] w-full object-cover lg:max-h-none"
            />
          ) : (
            <Film size={48} className="relative z-10 text-stroy-400" />
          )}
          {videoData.author && (
            <div className="absolute left-3.5 top-3.5 z-20 flex items-center gap-2 rounded-full bg-black/55 px-2.5 py-1.5 text-[11px]">
              <span className="size-4.5 rounded-full bg-white/20" />
              <span>{videoData.author}</span>
            </div>
          )}
          {videoData.duration && (
            <div className="absolute bottom-3.5 right-3.5 z-20 rounded bg-black/70 px-2 py-1 font-mono text-xs tracking-wider">
              {videoData.duration}s
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex flex-col gap-6 p-5 sm:p-8">
          <div>
            <h2 className="mb-2 text-xl font-bold leading-snug tracking-tight line-clamp-2">
              {videoData.title}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-sm text-white/60">
              <span className="font-medium">{videoData.author}</span>
            </div>
          </div>

          <div className="h-px bg-white/8" />

          {/* Format picker: two columns until its container can fit every tab on one row */}
          <div className="@container">
            <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">
              {t("chooseFormat")}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl border border-white/6 bg-stroy-950 p-1.5 @lg:flex">
              {FORMAT_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleFmtChange(tab.id)}
                  className={cn(
                    "flex flex-1 flex-col items-start justify-center gap-1 rounded-xl px-2 py-2.5 text-left transition-all last:odd:col-span-2 sm:px-3.5 sm:py-3",
                    fmt === tab.id
                      ? "bg-stroy-500 text-white"
                      : "text-white/65 hover:bg-white/4 hover:text-white"
                  )}
                >
                  <span className="flex items-center gap-1.5 text-[12px] font-bold sm:gap-2 sm:text-[13px]">
                    <tab.Icon size={13} className="shrink-0" />
                    {tab.label}
                  </span>
                  <span className="hidden font-mono text-[11px] opacity-75 sm:block">
                    {tab.sub}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* MP4 quality selector — YouTube only */}
          {fmt === "mp4" && formats && formats.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">
                {t("videoQuality")}
              </p>
              <Select
                value={selectedItag}
                onValueChange={(value) => {
                  const label =
                    formats?.find((f) => f.itag.toString() === value)?.qualityLabel ?? value;
                  track("quality_changed", { source, quality_label: label });
                  setSelectedItag(value);
                }}
                disabled={isDownloading}
              >
                <SelectTrigger className="w-full border-white/10 bg-stroy-950 text-white">
                  <SelectValue placeholder={t("selectQuality")} />
                </SelectTrigger>
                <SelectContent>
                  {formats
                    .filter((f) => f.qualityLabel && f.itag)
                    .map((f) => (
                      <SelectItem key={f.itag} value={f.itag.toString()}>
                        {f.qualityLabel}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Twitch / X quality selector */}
          {(fmt === "twitch-video" || fmt === "twitter-video") && formats && formats.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">
                {t("videoQuality")}
              </p>
              <Select
                value={selectedItag}
                onValueChange={(value) => {
                  const label = formats?.find((f) => f.formatId === value)?.qualityLabel ?? value;
                  track("quality_changed", { source, quality_label: label });
                  setSelectedItag(value);
                }}
                disabled={isDownloading}
              >
                <SelectTrigger className="w-full border-white/10 bg-stroy-950 text-white">
                  <SelectValue placeholder={t("selectQuality")} />
                </SelectTrigger>
                <SelectContent>
                  {formats
                    .filter((f) => f.qualityLabel && f.formatId)
                    .map((f) => (
                      <SelectItem key={f.formatId} value={f.formatId ?? ""}>
                        {f.qualityLabel}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {fmt === "twitch-video" && <TwitchCodecNote />}

          {/* Library Ready callout */}
          {fmt === "library-ready" && (
            <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-stroy-700 p-4 sm:grid sm:grid-cols-[56px_1fr_auto] sm:items-center sm:gap-4">
              <div className="hidden size-14 items-center justify-center rounded-lg border border-white/10 bg-stroy-900 text-2xl text-white/40 sm:flex">
                ♪
              </div>
              <div>
                <p className="mb-1 text-sm font-bold">
                  {t(
                    source === "soundcloud"
                      ? "soundcloudLibraryReadyTitle"
                      : "libraryReadyCalloutTitle"
                  )}
                </p>
                <p className="text-xs leading-snug text-white/70">
                  {t(
                    source === "soundcloud"
                      ? "soundcloudLibraryReadyDesc"
                      : "libraryReadyCalloutDesc"
                  )}
                </p>
              </div>
              <div className="flex flex-row gap-3 font-mono text-[10px] text-white/55 sm:flex-col sm:gap-1 sm:whitespace-nowrap">
                <span className="before:mr-1 before:text-stroy-200 before:content-['✓']">
                  {t("libraryReadyCoverArt")}
                </span>
                <span className="before:mr-1 before:text-stroy-200 before:content-['✓']">
                  {t("libraryReadyId3")}
                </span>
                <span className="before:mr-1 before:text-stroy-200 before:content-['✓']">
                  {t("libraryReadyLyrics")}
                </span>
              </div>
            </div>
          )}

          {/* Download button / progress */}
          {isDownloading ? (
            <div className="flex flex-col gap-3">
              <Progress value={loadProgress} className="h-2" />
              <p className="text-center text-xs text-white/55 italic">
                {loadProgress < 100 ? t("converting") : t("saving")}
              </p>
            </div>
          ) : downloadError ? (
            <div className="flex flex-col gap-3">
              <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-white/90">
                {downloadError}
                {showNativeCta && (
                  <>
                    {" "}
                    <Link
                      href="/app"
                      className="font-bold underline underline-offset-2 hover:text-white"
                      onClick={() => track("quota_native_cta_clicked", { source })}
                    >
                      {t("quotaNativeCta")}
                    </Link>
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={handleDownload}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/6 px-6 py-3.5 text-[15px] font-bold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                <Download size={18} className="shrink-0" />
                {t("retryButton", { format: currentFmt.label })}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleDownload}
              className="flex w-full items-center justify-center gap-3 rounded-xl bg-stroy-500 px-6 py-4 text-[15px] font-bold text-white transition-colors hover:bg-stroy-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            >
              <Download size={18} className="shrink-0" />
              {t("downloadButton", { format: currentFmt.label })}
            </button>
          )}

          <p className="text-center text-xs italic text-white/50">{t("disclaimer")}</p>
        </div>
      </div>

      {/* ── Educational cards ── */}
      <div className="mt-10 grid max-w-270 gap-4 md:grid-cols-3">
        {EDU_CARDS.map((c) => (
          <div key={c.title} className="rounded-2xl border border-white/8 bg-white/[0.025] p-6">
            <h4 className="mb-2 text-sm font-bold tracking-tight">{c.title}</h4>
            <p className="text-sm leading-relaxed text-white/70">{c.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
};
