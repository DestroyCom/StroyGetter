import { BookOpen } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Guide, GuideLocale } from "@/lib/guides/types";

/** Link from a platform landing page to its step-by-step guide. */
export async function GuideCard({ guide, locale }: { guide: Guide; locale: string }) {
  const t = await getTranslations("guide");
  return (
    <Link
      href={`/${guide.slug}`}
      className="flex items-center gap-4 rounded-2xl border border-white/10 p-5 transition-colors hover:border-white/20 hover:bg-white/2"
    >
      <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-stroy-700">
        <BookOpen size={18} />
      </div>
      <div className="flex-1">
        <p className="text-sm font-bold">{t("cardTitle")}</p>
        <p className="text-xs text-white/65">{guide.content[locale as GuideLocale].title}</p>
      </div>
      <span className="text-white/60">→</span>
    </Link>
  );
}
