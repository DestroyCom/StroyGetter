import * as fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { routing } from "@/i18n/routing";
import { guides } from "@/lib/guides";

const APP_DIR = path.resolve(__dirname, "../../app/[locale]");

describe("platform guides", () => {
  it.each(guides.map((g) => [g.slug, g] as const))(
    "%s has its routes and sitemap entries",
    (slug, guide) => {
      expect(fs.existsSync(path.join(APP_DIR, slug, "page.tsx"))).toBe(true);
      // The guide sends readers to the landing page: it must not go live before it
      expect(fs.existsSync(path.join(APP_DIR, guide.landingPath, "page.tsx"))).toBe(true);

      const urls = sitemap().map((entry) => entry.url);
      for (const locale of routing.locales) {
        expect(urls.some((url) => url.endsWith(`/${locale}/${slug}`))).toBe(true);
      }
    }
  );

  it("keeps the same structure and search-friendly lengths in every locale", () => {
    for (const { slug, content } of guides) {
      for (const locale of routing.locales) {
        const c = content[locale];
        const where = `${slug} (${locale})`;
        expect(c.steps, where).toHaveLength(content.en.steps.length);
        expect(c.faqs, where).toHaveLength(content.en.faqs.length);
        expect(c.troubleshooting, where).toHaveLength(content.en.troubleshooting.length);
        expect(c.metaTitle.length, where).toBeLessThanOrEqual(55);
        expect(c.metaDescription.length, where).toBeLessThanOrEqual(165);
      }
    }
  });
});
