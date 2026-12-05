import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ar from "./ar.json";
import en from "./en.json";
import { bare, CUT, DIACRITICS, FATHATAN, NEVER, SHADDA } from "../../scripts/testing/arabic-style";

// The Arabic style rules of docs/spec/11-arabic-and-catalog-plan.md section 2
// (scripts/testing/arabic-style.ts), held for every Arabic string the
// interface ships: the catalog and the Arabic half of the sign-in email.

const leaves = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : Object.values(value as Record<string, unknown>).flatMap(leaves);

const emailArabic = (() => {
  const html = readFileSync(
    new URL("../../supabase/templates/sign-in-code.html", import.meta.url),
    "utf8",
  );
  const block = /<div lang="ar" dir="rtl">([\s\S]*?)<\/div>/.exec(html)?.[1];
  if (block === undefined) throw new Error("The sign-in email has no Arabic block.");
  return block.replaceAll(/<[^>]+>/g, " ").trim();
})();

const texts = [...leaves(ar), emailArabic];

describe("Arabic interface style (docs/spec/11-arabic-and-catalog-plan.md section 2)", () => {
  it("[NFR-I18N-01] reads the Arabic of the catalog and the sign-in email", () => {
    expect(texts.length).toBeGreaterThan(300);
    expect(emailArabic).toContain("Heap Academy");
  });

  describe.each([
    ["never uses", NEVER],
    ["cuts", CUT],
  ] as const)("%s", (_, list) => {
    it.each(list)("[NFR-I18N-01] $label, and its rule tells it apart", ({ pattern, bad, good }) => {
      expect(bare(bad)).toMatch(pattern);
      expect(bare(good)).not.toMatch(pattern);
    });

    it.each(list)("[NFR-I18N-01] $label, in no string", ({ pattern }) => {
      expect(texts.filter((text) => pattern.test(bare(text)))).toEqual([]);
    });
  });

  it("[NFR-I18N-01] has no exclamation mark and no em dash", () => {
    expect(texts.filter((text) => /[!\u2014]/u.test(text))).toEqual([]);
  });

  it("[NFR-I18N-01] writes no diacritic but a shadda or the alif's tanween", () => {
    const marked = texts.filter((text) =>
      [...text.matchAll(DIACRITICS)].some(([mark]) => mark !== SHADDA && mark !== FATHATAN),
    );
    expect(marked).toEqual([]);
  });

  // Commit 001e70da: a number stays on the same line as its XP. The WP-11.2
  // rewrite lost the no-break space in Arabic once; the design review caught it.
  it.each([
    ["en", en],
    ["ar", ar],
  ] as const)("[NFR-I18N-01] keeps every number on the line of its XP in %s", (_, catalog) => {
    const loose = leaves(catalog).filter((text) =>
      [...text.matchAll(/\}(\s)XP/gu)].some(([, space]) => space !== "\u00A0"),
    );
    expect(loose).toEqual([]);
    expect(leaves(catalog).some((text) => text.includes("}\u00A0XP"))).toBe(true);
  });

  it("[NFR-I18N-01] writes Python in Latin letters", () => {
    expect(texts.some((text) => text.includes("Python"))).toBe(true);
  });
});
