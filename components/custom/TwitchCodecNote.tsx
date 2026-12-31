"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { track } from "@/lib/analytics";

const ANSWERS = ["yes", "no"] as const;

// Kept until the page reloads: the site promises to store nothing in the browser.
let answeredBefore = false;

/**
 * Recent clips are H.265, which some devices can't play. The poll measures the interest in an
 * H.264 conversion: Umami event `feature_poll`, `{ poll: "twitch_h264", answer: "yes" | "no" }`.
 */
export function TwitchCodecNote() {
  const t = useTranslations("videoSelect");
  const [answered, setAnswered] = useState(answeredBefore);
  // Only mounted once a clip has loaded, so never rendered on the server.
  // Without Umami (not configured, or blocked) an answer would be lost: don't ask.
  const canAsk = typeof window !== "undefined" && !!window.umami;

  const answer = (value: (typeof ANSWERS)[number]) => {
    track("feature_poll", { poll: "twitch_h264", answer: value });
    answeredBefore = true;
    setAnswered(true);
  };

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-stroy-700 p-4 text-xs leading-snug text-white/70">
      <p>{t("twitchCodecNote")}</p>
      {canAsk && (
        <div
          aria-live="polite"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/10 pt-3"
        >
          {answered ? (
            <p className="font-bold text-white">{t("twitchPollThanks")}</p>
          ) : (
            <>
              <p className="min-w-48 flex-1 font-bold text-white">{t("twitchPollQuestion")}</p>
              <div className="flex gap-2">
                {ANSWERS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => answer(value)}
                    className="rounded-lg border border-white/10 bg-white/6 px-4 py-2 font-bold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
                  >
                    {t(value === "yes" ? "twitchPollYes" : "twitchPollNo")}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
