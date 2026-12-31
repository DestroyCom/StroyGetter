import type { Metadata } from "next";
import { setRequestLocale } from "next-intl/server";
import { buildGuideMetadata, GuideArticle } from "@/components/custom/GuideArticle";
import { routing } from "@/i18n/routing";
import { twitchGuide } from "@/lib/guides";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  return buildGuideMetadata(twitchGuide, locale);
}

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export default async function HowToDownloadTwitchPage({ params }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  return <GuideArticle guide={twitchGuide} locale={locale} />;
}
