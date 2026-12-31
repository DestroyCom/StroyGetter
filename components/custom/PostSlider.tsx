"use client";

import useEmblaCarousel from "embla-carousel-react";
import { ChevronLeft, ChevronRight, Download, ImageIcon, Play } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { imageExtension } from "@/lib/post-filename";

export type SliderItem = {
  kind: "photo" | "video";
  /** Without extension. Videos: their route sets the name. */
  fileName: string;
  previewUrl: string;
  /** Photos: URL of the file. Videos: URL that prepares the file and returns `{ downloadUrl }`. */
  downloadUrl: string;
};

interface Props {
  source: "tiktok" | "instagram";
  title: string;
  author: string;
  items: SliderItem[];
  /** Text for an error code returned by the download route, if it has one. */
  errorText?: (code: string) => string | null;
}

/** Hands a file to the browser's download manager. */
function saveAs(href: string, filename: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Post made of several photos and/or videos, each downloaded on its own. */
export function PostSlider({ source, title, author, items, errorText }: Props) {
  const t = useTranslations("postSlider");
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [downloadingIndex, setDownloadingIndex] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const scrollPrev = useCallback(() => emblaApi?.scrollPrev(), [emblaApi]);
  const scrollNext = useCallback(() => emblaApi?.scrollNext(), [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    const onSelect = () => setSelectedIndex(emblaApi.selectedScrollSnap());
    emblaApi.on("select", onSelect);
    return () => {
      emblaApi.off("select", onSelect);
    };
  }, [emblaApi]);

  const handleDownload = async (item: SliderItem, index: number) => {
    const format = `${source}-${item.kind}`;
    setDownloadError(null);
    setDownloadingIndex(index);
    const downloadStartMs = Date.now();
    track("download_started", { source, format, title, quality: `${item.kind}-${index}` });
    try {
      const res = await fetch(item.downloadUrl);
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
          reason?: string;
        } | null;
        // "DOWNLOAD_QUOTA:personal"
        const code = [body?.error, body?.reason].filter(Boolean).join(":");
        throw new Error(code || "Download failed");
      }

      if (item.kind === "video") {
        const { downloadUrl } = (await res.json()) as { downloadUrl?: string };
        if (!downloadUrl) throw new Error("Download failed");
        saveAs(downloadUrl, "");
      } else {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        saveAs(url, `${item.fileName}.${imageExtension(blob.type)}`);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      track("download_completed", {
        source,
        format,
        title,
        download_duration_ms: Date.now() - downloadStartMs,
      });
    } catch (err) {
      const reason = err instanceof Error ? err.message : "unknown";
      track("download_failed", { source, format, reason });
      track("error_displayed", {
        source,
        type: source === "instagram" ? "instagram_error" : "download_error",
        message: reason,
      });
      setDownloadError(errorText?.(reason) ?? t("errorDownload"));
    }
    setDownloadingIndex(null);
  };

  const currentItem = items[selectedIndex];
  const isDownloadingCurrent = downloadingIndex === selectedIndex + 1;
  const total = items.length;
  const hasVideo = items.some((item) => item.kind === "video");

  return (
    <div className="mx-auto max-w-270">
      <div className="overflow-hidden rounded-2xl border border-white/6 bg-stroy-800">
        {/* ── Header ── */}
        <div className="flex items-center gap-4 border-b border-white/6 p-6">
          <div className="flex size-10 items-center justify-center rounded-xl border border-white/6 bg-stroy-950 text-stroy-200">
            <ImageIcon size={18} />
          </div>
          <div>
            <h2 className="text-lg font-bold leading-snug tracking-tight line-clamp-1">
              {title || t("untitled")}
            </h2>
            <p className="text-sm text-white/60">
              {author && <span className="mr-2 font-medium">{author}</span>}
              {t(hasVideo ? "itemCount" : "photoCount", { count: total })}
            </p>
          </div>
        </div>

        {/* ── Carousel ── */}
        <div className="relative bg-stroy-900">
          <div ref={emblaRef} className="overflow-hidden">
            <div className="flex">
              {items.map((item, i) => (
                <div
                  key={item.previewUrl}
                  className="relative min-w-0 flex-[0_0_100%]"
                  aria-hidden={i !== selectedIndex ? "true" : "false"}
                >
                  <div className="flex max-h-[70vh] min-h-72 items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {/* biome-ignore lint/performance/noImgElement: external image URLs are not compatible with next/image */}
                    <img
                      src={item.previewUrl}
                      alt={`${i + 1} of ${total}`}
                      className="max-h-[70vh] w-full object-contain"
                      loading={i === 0 ? "eager" : "lazy"}
                    />
                    {item.kind === "video" && (
                      <span className="absolute flex size-16 items-center justify-center rounded-full bg-black/60 text-white">
                        <Play size={28} aria-hidden="true" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Nav arrows */}
          {total > 1 && (
            <>
              <button
                type="button"
                onClick={scrollPrev}
                disabled={selectedIndex === 0}
                aria-label={t("previous")}
                className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft size={20} />
              </button>
              <button
                type="button"
                onClick={scrollNext}
                disabled={selectedIndex === total - 1}
                aria-label={t("next")}
                className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition-colors hover:bg-black/80 disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronRight size={20} />
              </button>
            </>
          )}

          {/* Counter badge */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 font-mono text-xs text-white">
            {t("photoCounter", { current: selectedIndex + 1, total: total })}
          </div>
        </div>

        {/* ── Download current photo ── */}
        <div className="flex flex-col gap-3 p-6">
          {downloadError && (
            <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-white/90">
              {downloadError}
            </p>
          )}
          <button
            type="button"
            onClick={() => handleDownload(currentItem, selectedIndex + 1)}
            disabled={downloadingIndex !== null}
            className="flex w-full items-center justify-center gap-3 rounded-xl bg-stroy-500 px-6 py-4 text-[15px] font-bold text-white transition-colors hover:bg-stroy-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download size={18} />
            {isDownloadingCurrent
              ? t("downloading")
              : t(currentItem.kind === "video" ? "downloadVideo" : "downloadPhoto", {
                  n: selectedIndex + 1,
                })}
          </button>
        </div>

        {/* ── Thumbnail strip ── */}
        {total > 1 && (
          <div className="flex gap-2 overflow-x-auto px-6 pb-6 pt-0">
            {items.map((item, i) => (
              <button
                key={item.previewUrl}
                type="button"
                onClick={() => {
                  emblaApi?.scrollTo(i);
                  setSelectedIndex(i);
                }}
                aria-label={t("goTo", { n: i + 1 })}
                className={`relative aspect-square h-14 shrink-0 overflow-hidden rounded-lg border-2 transition-all ${
                  i === selectedIndex ? "border-stroy-300" : "border-white/10 hover:border-white/30"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {/* biome-ignore lint/performance/noImgElement: external image URLs are not compatible with next/image */}
                <img
                  src={item.previewUrl}
                  alt={`Thumbnail ${i + 1}`}
                  className="h-full w-full object-cover"
                  loading="lazy"
                />
                {item.kind === "video" && (
                  <Play
                    size={14}
                    aria-hidden="true"
                    className="absolute right-1 top-1 text-white drop-shadow"
                  />
                )}
                {downloadingIndex === i + 1 && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/50">
                    <div className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                  </div>
                )}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
