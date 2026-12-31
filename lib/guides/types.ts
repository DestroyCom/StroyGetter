import type { routing } from "@/i18n/routing";

export type GuideLocale = (typeof routing.locales)[number];

type GuideContent = {
  /** Page heading, also used as the link text to this guide. */
  title: string;
  /** <title> tag. The layout appends " — StroyGetter": keep it short. */
  metaTitle: string;
  metaDescription: string;
  intro: string;
  /** What the reader needs before starting. */
  needs: string[];
  steps: { title: string; body: string }[];
  /** Highlighted box shown after the steps. */
  note: { title: string; body: string };
  troubleshooting: { problem: string; solution: string }[];
  faqs: { q: string; a: string }[];
};

export type Guide = {
  slug: string;
  /** Platform name, never translated. */
  source: string;
  /** Landing page of the platform, where the reader can paste a link. */
  landingPath: string;
  /** ISO date of the last content change. */
  updated: string;
  /** Typed by locale: a missing translation is a compile error. */
  content: Record<GuideLocale, GuideContent>;
};
