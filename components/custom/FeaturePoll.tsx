"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { track } from "@/lib/analytics";
import { cn } from "@/lib/utils";

type PollAnswer = {
  /** Sent to Umami: keep it short, stable and in English. */
  value: string;
  /** Shown on the button, already translated. */
  label: string;
};

type FeaturePollProps = {
  /** Identifies the poll in Umami, e.g. "twitch_h264". Never reuse one for another question. */
  poll: string;
  /** Already translated. */
  question: string;
  /** Yes / no by default. */
  answers?: PollAnswer[];
  className?: string;
};

const UMAMI_CHECK_MS = 500;
const UMAMI_MAX_CHECKS = 20;

// Kept until the page reloads: the site promises to store nothing in the browser.
const answeredPolls = new Set<string>();

/** One-question poll, answered as the Umami event `feature_poll`: `{ poll, answer }`. */
export function FeaturePoll({ poll, question, answers, className }: FeaturePollProps) {
  const t = useTranslations("featurePoll");
  const [canAsk, setCanAsk] = useState(false);
  const [answered, setAnswered] = useState(false);

  useEffect(() => {
    setAnswered(answeredPolls.has(poll));
  }, [poll]);

  // Without Umami (not configured, or blocked) an answer would be lost: don't ask.
  // Its script can load after this component, so look for it for a few seconds.
  useEffect(() => {
    if (window.umami) {
      setCanAsk(true);
      return;
    }
    let checks = 0;
    const timer = setInterval(() => {
      checks++;
      if (window.umami) setCanAsk(true);
      if (window.umami || checks >= UMAMI_MAX_CHECKS) clearInterval(timer);
    }, UMAMI_CHECK_MS);
    return () => clearInterval(timer);
  }, []);

  if (!canAsk) return null;

  const options = answers ?? [
    { value: "yes", label: t("yes") },
    { value: "no", label: t("no") },
  ];

  const answer = (value: string) => {
    track("feature_poll", { poll, answer: value });
    answeredPolls.add(poll);
    setAnswered(true);
  };

  return (
    <div
      aria-live="polite"
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 text-xs leading-snug", className)}
    >
      {answered ? (
        <p className="font-bold text-white">{t("thanks")}</p>
      ) : (
        <>
          <p className="min-w-48 flex-1 font-bold text-white">{question}</p>
          <div className="flex flex-wrap gap-2">
            {options.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                onClick={() => answer(value)}
                className="rounded-lg border border-white/10 bg-white/6 px-4 py-2 font-bold text-white transition-colors hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
