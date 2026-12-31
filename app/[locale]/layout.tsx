import type { Metadata } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations, setRequestLocale } from "next-intl/server";
import { JsonLd } from "@/components/custom/JsonLd";
import { NewsBanner } from "@/components/custom/NewsBanner";
import { SiteFooter } from "@/components/custom/SiteFooter";
import { SiteHeader } from "@/components/custom/SiteHeader";
import { pickClientMessages } from "@/i18n/client-messages";
import { routing } from "@/i18n/routing";
import { siteConfig } from "@/lib/site-config";
import "../globals.css";

const satoshi = localFont({
  src: [
    { path: "../fonts/Satoshi-Variable.woff2", weight: "300 900", style: "normal" },
    { path: "../fonts/Satoshi-VariableItalic.woff2", weight: "300 900", style: "italic" },
  ],
  variable: "--font-satoshi",
});

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const tMeta = await getTranslations({ locale, namespace: "meta" });
  return {
    metadataBase: new URL(siteConfig.url),
    title: {
      default: tMeta("homeTitle"),
      template: `%s — StroyGetter`,
    },
    description: tMeta("homeDesc"),
    keywords: [
      "youtube to mp3 with album art",
      "youtube to mp3 id3 tags",
      "youtube to mp3 with cover art",
      "youtube mp3 with lyrics",
      "library ready mp3",
      "youtube downloader free",
      "télécharger vidéo youtube mp4",
      "youtube to mp3",
      "download youtube video",
      "stroygetter",
      "free video downloader",
      "youtube mp4 download",
      "youtube mp3 converter",
      "twitch downloader",
      "download twitch clip",
      "instagram downloader",
      "download instagram reels",
      "soundcloud downloader",
      "soundcloud to mp3",
      "twitter video downloader",
      "download x video",
    ],
    publisher: "StroyCo",
    openGraph: {
      type: "website",
      locale: "en_US",
      title: tMeta("homeTitle"),
      siteName: "StroyGetter",
      description: tMeta("homeDesc"),
      url: `${siteConfig.url}/`,
      images: [{ url: "/og-image.png", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: tMeta("homeTitle"),
      description: tMeta("homeDesc"),
      images: [`${siteConfig.url}/twitter-image.png`],
    },
    verification: {
      google: siteConfig.googleVerification || undefined,
      yandex: siteConfig.yandexVerification || undefined,
    },
    other: siteConfig.bingVerification ? { "msvalidate.01": siteConfig.bingVerification } : {},
  };
}

const webAppJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "StroyGetter",
  url: siteConfig.url,
  description:
    "Free online YouTube video downloader. Download YouTube videos as MP4 (up to 4K) or MP3 audio (190 kbps), or as Library Ready MP3 with cover art, ID3 tags and synced lyrics. No signup, no ads, no install.",
  applicationCategory: "MultimediaApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires a modern browser (Chrome, Firefox, Safari, Edge 2023+)",
  featureList: [
    "Download YouTube videos as MP4",
    "Download YouTube audio as MP3",
    "Library Ready MP3 with ID3 tags and synced lyrics",
    "No signup required",
    "No ads",
    "Open source",
  ],
  offers: { "@type": "Offer", price: "0", priceCurrency: "EUR" },
  author: {
    "@type": "Organization",
    name: "StroyCo",
    url: siteConfig.stroycoUrl,
  },
};

export default async function RootLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const messages = pickClientMessages(await getMessages());

  return (
    <html lang={locale} data-scroll-behavior="smooth">
      <body className={`${satoshi.variable} font-satoshi antialiased flex min-h-dvh flex-col`}>
        <NextIntlClientProvider messages={messages}>
          <JsonLd data={webAppJsonLd} />
          <NewsBanner />
          <SiteHeader />
          <main className="flex flex-1 flex-col">{children}</main>
          <SiteFooter />
        </NextIntlClientProvider>
      </body>
      {siteConfig.umamiUrl && (
        <>
          <Script
            src={`${siteConfig.umamiUrl}/script.js`}
            data-website-id={siteConfig.umamiWebsiteId}
            data-performance="true"
            strategy="afterInteractive"
          />
          <Script
            src={`${siteConfig.umamiUrl}/recorder.js`}
            data-website-id={siteConfig.umamiWebsiteId}
            data-sample-rate="0.15"
            data-mask-level="moderate"
            data-max-duration="300000"
            strategy="afterInteractive"
          />
        </>
      )}
    </html>
  );
}
