"use client";

import { ArrowRight, Clipboard, Loader2, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { useDownloadState } from "@/components/custom/FetchPageShell";
import { type ResolveErrorCode, resolveVideoUrl } from "@/functions/resolveVideoUrl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { track } from "@/lib/analytics";
import { isTwitterHost } from "@/lib/twitter";

type DisabledMessage = { text: string; href?: string };

type DisabledMessages = {
  youtube?: DisabledMessage;
  tiktok?: DisabledMessage;
  twitch?: DisabledMessage;
  instagram?: DisabledMessage;
  soundcloud?: DisabledMessage;
  twitter?: DisabledMessage;
};

const isKnownVideoUrl = (v: string): boolean =>
  ["youtube.com", "youtu.be", "tiktok.com", "instagram.com", "soundcloud.com"].some((host) =>
    v.includes(host)
  ) || isTwitterHost(v);

/** Dark box: red text straight on the blue page background is unreadable. */
const ERROR_BOX =
  "mb-4 rounded-xl border border-red-400/50 bg-stroy-950 px-4 py-3 text-center text-sm font-semibold text-red-200";

export const GetterInput = ({
  disabledMessages,
  defaultFormat,
}: {
  disabledMessages?: DisabledMessages;
  /** Format preselected on /fetch (e.g. "wav" from the /youtube-to-wav landing page). */
  defaultFormat?: string;
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const videoUrl = searchParams.get("videoUrl");
  const t = useTranslations("getterInput");

  const landingPage = [
    "/youtube",
    "/youtube-to-mp3",
    "/youtube-to-wav",
    "/tiktok",
    "/twitch",
    "/instagram",
    "/soundcloud",
    "/twitter",
    "/",
  ].includes(pathname)
    ? pathname
    : null;

  const { isDownloading } = useDownloadState();

  const [url, setUrl] = useState(videoUrl || "");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<DisabledMessage | null>(null);
  const [pasteError, setPasteError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset loading state when navigation completes (videoUrl changes in searchParams).
  // Without this, isLoading stays true after router.push() succeeds because the
  // component stays mounted across same-route navigations and the success path
  // never calls setIsLoading(false).
  useEffect(() => {
    setIsLoading(false);
    if (videoUrl) setUrl(videoUrl);
  }, [videoUrl]);

  const messageFor = (code?: ResolveErrorCode): DisabledMessage => {
    const disabled = { text: t("errorPlatformDisabled") };
    switch (code) {
      case "EMPTY_QUERY":
        return { text: t("errorEmpty") };
      case "TWITCH_VOD_DISABLED":
        return { text: t("errorTwitchVodDisabled") };
      case "SOUNDCLOUD_NOT_TRACK":
        return { text: t("errorSoundcloudNotTrack") };
      case "YOUTUBE_DISABLED":
        return disabledMessages?.youtube ?? disabled;
      case "TIKTOK_DISABLED":
        return disabledMessages?.tiktok ?? disabled;
      case "TWITCH_DISABLED":
        return disabledMessages?.twitch ?? disabled;
      case "INSTAGRAM_DISABLED":
        return disabledMessages?.instagram ?? disabled;
      case "SOUNDCLOUD_DISABLED":
        return disabledMessages?.soundcloud ?? disabled;
      case "TWITTER_DISABLED":
        return disabledMessages?.twitter ?? disabled;
      case "TWITTER_UNSUPPORTED_URL":
        return { text: t("errorTwitterUnsupportedUrl") };
      default:
        return { text: t("errorNotFound") };
    }
  };

  const submitUrl = async (value: string, source: "typed" | "pasted" = "typed") => {
    // e.g. pasting an empty clipboard: nothing to resolve, don't call the server
    if (!value.trim()) {
      setError({ text: t("errorEmpty") });
      return;
    }
    setError(null);
    setIsLoading(true);
    track("search", {
      query: value,
      is_url: isKnownVideoUrl(value),
      source,
      ...(landingPage && { landing_page: landingPage }),
    });
    const fail = (errorType: string, code?: ResolveErrorCode) => {
      track("search_error", { query: value, error_type: errorType });
      setError(messageFor(code));
      setIsLoading(false);
    };
    try {
      const result = await resolveVideoUrl(value);
      if ("error" in result) {
        fail(result.error, result.error);
        return;
      }
      router.push(
        `/fetch?videoUrl=${result.url}${defaultFormat ? `&format=${defaultFormat}` : ""}`
      );
    } catch (err) {
      fail(err instanceof Error ? err.message : "unknown");
    }
  };

  const handlePaste = async (e: React.MouseEvent) => {
    e.stopPropagation();
    let clipText: string;
    try {
      clipText = await navigator.clipboard.readText();
    } catch {
      setPasteError(t("errorClipboard"));
      inputRef.current?.focus();
      setTimeout(() => setPasteError(""), 4000);
      return;
    }
    setUrl(clipText);
    track("url_pasted");
    await submitUrl(clipText, "pasted");
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const v = (e.currentTarget.elements.namedItem("video-url") as HTMLInputElement).value;
        return submitUrl(v, "typed");
      }}
      className="mx-auto w-full max-w-2xl"
    >
      <label
        htmlFor="video-url"
        className="mb-4 flex cursor-text items-center gap-3 rounded-2xl border border-white/16 bg-stroy-950 px-4 py-3.5 transition-colors focus-within:border-white/35"
      >
        <Search size={18} className="shrink-0 text-white/50" />
        <input
          ref={inputRef}
          type="text"
          placeholder={t("placeholder")}
          id="video-url"
          name="video-url"
          autoComplete="off"
          className="flex-1 bg-transparent font-mono text-sm text-white/55 outline-none placeholder:text-white/35 focus:text-white"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            if (error) setError(null);
          }}
        />
        <button
          type="button"
          title={t("pasteTitle")}
          disabled={isLoading}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/6 px-2.5 py-1.5 text-xs font-semibold text-white/70 transition-all hover:border-white/20 hover:bg-white/10 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
          onClick={handlePaste}
        >
          <Clipboard size={12} />
          {t("pasteButton")}
        </button>
      </label>

      {pasteError && (
        <p role="alert" className={ERROR_BOX}>
          {pasteError}
        </p>
      )}
      {error && (
        <p role="alert" className={ERROR_BOX}>
          {error.href ? (
            <a href={error.href} className="underline underline-offset-2 hover:text-white">
              {error.text}
            </a>
          ) : (
            error.text
          )}
        </p>
      )}

      <button
        type="submit"
        id="search-button"
        disabled={!url.trim() || isLoading || isDownloading}
        className="flex w-full items-center justify-center gap-2.5 rounded-2xl bg-stroy-900 px-8 py-4 text-base font-bold text-white shadow-md transition-all duration-200 hover:bg-stroy-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {isLoading ? (
          <>
            <Loader2 size={18} className="animate-spin" />
            {t("searching")}
          </>
        ) : (
          <>
            {t("searchButton")}
            <ArrowRight size={18} />
          </>
        )}
      </button>
    </form>
  );
};
