import { AlertTriangle, ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { JsonLd } from "@/components/custom/JsonLd";
import { buildAlternates } from "@/i18n/metadata";
import { Link } from "@/i18n/navigation";
import { guides } from "@/lib/guides";
import type { Guide, GuideLocale } from "@/lib/guides/types";
import { siteConfig } from "@/lib/site-config";

const H2_CLASS = "mt-12 scroll-mt-6 text-2xl font-bold tracking-tight";

export function buildGuideMetadata(guide: Guide, locale: string): Metadata {
  const { metaTitle, metaDescription } = guide.content[locale as GuideLocale];
  const path = `/${guide.slug}`;
  return {
    title: metaTitle,
    description: metaDescription,
    alternates: buildAlternates(locale, path),
    openGraph: {
      type: "article",
      title: metaTitle,
      description: metaDescription,
      url: `${siteConfig.url}/${locale}${path}`,
      images: [{ url: "/og-image.png", width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title: metaTitle,
      description: metaDescription,
      images: ["/og-image.png"],
    },
  };
}

/**
 * Shared layout of the platform guides (/how-to-download-…). The copy lives in
 * lib/guides, in every locale; only the labels around it come from `messages`.
 */
export async function GuideArticle({ guide, locale }: { guide: Guide; locale: string }) {
  const t = await getTranslations("guide");
  const content = guide.content[locale as GuideLocale];
  const url = `${siteConfig.url}/${locale}/${guide.slug}`;
  const organization = { "@type": "Organization", name: "StroyCo", url: siteConfig.stroycoUrl };

  const steps = content.steps.map((step, i) => ({
    ...step,
    id: `step-${i + 1}`,
    heading: t("stepHeading", { number: i + 1, title: step.title }),
  }));

  const toc = [
    { id: "needs", label: t("needsTitle") },
    ...steps.map((s) => ({ id: s.id, label: s.heading })),
    { id: "legal", label: t("legalTitle") },
    { id: "troubleshooting", label: t("troubleshootingTitle") },
    { id: "faq", label: t("faqTitle") },
  ];

  const updatedLabel = new Date(guide.updated).toLocaleDateString(locale, {
    year: "numeric",
    month: "long",
    timeZone: "UTC",
  });

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "Article",
          headline: content.title,
          description: content.metaDescription,
          inLanguage: locale,
          author: organization,
          publisher: organization,
          datePublished: guide.updated,
          dateModified: guide.updated,
          mainEntityOfPage: { "@type": "WebPage", "@id": url },
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: content.title,
          description: content.metaDescription,
          inLanguage: locale,
          step: steps.map((s) => ({
            "@type": "HowToStep",
            name: s.title,
            text: s.body,
            url: `${url}#${s.id}`,
          })),
        }}
      />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          inLanguage: locale,
          mainEntity: content.faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        }}
      />

      <article className="bg-stroy-500 px-4 py-16 md:px-14">
        <div className="mx-auto max-w-3xl">
          <div className="mb-5 flex flex-wrap items-center gap-3 text-[12px] font-bold uppercase tracking-[0.1em] text-stroy-300">
            <span>{t("label")}</span>
            <span>·</span>
            <span>{guide.source}</span>
            <span>·</span>
            <span>{t("updated", { date: updatedLabel })}</span>
          </div>

          <h1 className="mb-6 text-balance text-4xl font-bold leading-[1.05] tracking-tight md:text-[52px]">
            {content.title}
          </h1>

          <p className="mb-10 text-lg leading-relaxed text-white/82">{content.intro}</p>

          <nav
            className="mb-12 rounded-2xl border border-white/6 bg-black/20 p-7"
            aria-label={t("contents")}
          >
            <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">
              {t("contents")}
            </p>
            <ol className="grid gap-2 sm:grid-cols-2">
              {toc.map((item, i) => (
                <li key={item.id} className="flex gap-3 text-sm text-white/85">
                  <span className="font-mono text-[12px] leading-5 text-stroy-300">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <a href={`#${item.id}`} className="transition-colors hover:text-white">
                    {item.label}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="space-y-6 text-base leading-[1.75] text-white/88">
            <h2 id="needs" className={H2_CLASS}>
              {t("needsTitle")}
            </h2>
            <ul className="space-y-2">
              {content.needs.map((item) => (
                <li key={item} className="flex gap-3">
                  <span className="shrink-0 font-bold text-stroy-300">→</span>
                  {item}
                </li>
              ))}
            </ul>

            {steps.map((s) => (
              <section key={s.id} className="space-y-6">
                <h2 id={s.id} className={H2_CLASS}>
                  {s.heading}
                </h2>
                <p>{s.body}</p>
              </section>
            ))}

            <div className="my-8 grid grid-cols-[32px_1fr] gap-4 rounded-2xl border border-amber-500/30 bg-amber-500/8 p-6">
              <div className="flex size-8 items-center justify-center rounded-lg bg-amber-500/20 text-amber-400">
                <AlertTriangle size={16} />
              </div>
              <div className="text-sm leading-relaxed">
                <strong className="mb-1 block text-white">{content.note.title}</strong>
                <span className="text-white/85">{content.note.body}</span>
              </div>
            </div>

            <h2 id="legal" className={H2_CLASS}>
              {t("legalTitle")}
            </h2>
            <p>{t("legalBody", { source: guide.source })}</p>

            <h2 id="troubleshooting" className={H2_CLASS}>
              {t("troubleshootingTitle")}
            </h2>
            <ul className="space-y-3">
              {content.troubleshooting.map(({ problem, solution }) => (
                <li key={problem} className="flex gap-3">
                  <span className="shrink-0 font-bold text-stroy-300">→</span>
                  <span>
                    <strong className="block">{problem}</strong>
                    {solution}
                  </span>
                </li>
              ))}
            </ul>

            <h2 id="faq" className={H2_CLASS}>
              {t("faqTitle")}
            </h2>
            <div className="space-y-6">
              {content.faqs.map((f) => (
                <div key={f.q}>
                  <h3 className="mb-2 text-lg font-bold">{f.q}</h3>
                  <p className="text-white/80">{f.a}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-16 rounded-2xl border border-white/10 bg-stroy-800 p-10 text-center">
            <h2 className="mb-3 text-2xl font-bold tracking-tight">{t("ctaTitle")}</h2>
            <p className="mb-6 text-white/75">{t("ctaDesc", { source: guide.source })}</p>
            <Link
              href={guide.landingPath}
              className="inline-flex items-center gap-2.5 rounded-2xl bg-stroy-500 px-8 py-4 text-base font-bold text-white transition-colors hover:bg-stroy-600"
            >
              {t("ctaButton", { source: guide.source })}
              <ArrowRight size={18} />
            </Link>
          </div>

          <nav className="mt-12" aria-label={t("moreGuides")}>
            <h2 className="mb-4 text-lg font-bold tracking-tight">{t("moreGuides")}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {guides
                .filter((g) => g.slug !== guide.slug)
                .map((g) => (
                  <li key={g.slug}>
                    <Link
                      href={`/${g.slug}`}
                      className="block h-full rounded-2xl border border-white/8 bg-black/20 p-5 text-sm font-semibold leading-snug text-white/85 transition-colors hover:border-white/20 hover:text-white"
                    >
                      {g.content[locale as GuideLocale].title}
                    </Link>
                  </li>
                ))}
            </ul>
          </nav>
        </div>
      </article>
    </>
  );
}
