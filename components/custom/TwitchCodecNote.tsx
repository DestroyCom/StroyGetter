"use client";

import { useTranslations } from "next-intl";
import { FeaturePoll } from "./FeaturePoll";

/** Recent clips are H.265, which some devices can't play. The poll measures the interest in H.264. */
export function TwitchCodecNote() {
  const t = useTranslations("videoSelect");

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-stroy-700 p-4 text-xs leading-snug text-white/70">
      <p>{t("twitchCodecNote")}</p>
      <FeaturePoll
        poll="twitch_h264"
        question={t("twitchPollQuestion")}
        className="border-t border-white/10 pt-3"
      />
    </div>
  );
}
