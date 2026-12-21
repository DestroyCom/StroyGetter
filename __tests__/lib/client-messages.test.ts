import * as fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { CLIENT_MESSAGE_NAMESPACES, pickClientMessages } from "@/i18n/client-messages";

const ROOT = path.resolve(__dirname, "../..");

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listSourceFiles(p));
    else if (/\.tsx?$/.test(entry.name)) out.push(p);
  }
  return out;
}

describe("client messages", () => {
  it("covers every namespace used by a client component", () => {
    const used = new Set<string>();
    for (const dir of ["app", "components"]) {
      for (const file of listSourceFiles(path.join(ROOT, dir))) {
        const src = fs.readFileSync(file, "utf8");
        if (!/^\s*["']use client["']/m.test(src)) continue;
        for (const m of src.matchAll(/useTranslations\(\s*["']([^"'.]+)/g)) used.add(m[1]);
        // A bare useTranslations() needs the whole catalog: this list would be wrong
        expect(src, `${file} calls useTranslations() without a namespace`).not.toMatch(
          /useTranslations\(\s*\)/
        );
      }
    }
    expect(used.size).toBeGreaterThan(0);
    for (const ns of used) expect(CLIENT_MESSAGE_NAMESPACES).toContain(ns);
  });

  it("every listed namespace exists in each locale", () => {
    const dir = path.join(ROOT, "messages");
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const messages = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
      for (const ns of CLIENT_MESSAGE_NAMESPACES) expect(messages, file).toHaveProperty(ns);
    }
  });

  it("keeps only the client namespaces", () => {
    const picked = pickClientMessages({ nav: { a: "A" }, faq: { q: "Q" }, videoSelect: {} });
    expect(picked).toEqual({ nav: { a: "A" }, videoSelect: {} });
  });
});
