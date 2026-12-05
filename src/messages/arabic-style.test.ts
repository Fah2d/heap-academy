import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import ar from "./ar.json";

// The Arabic style rules in docs/spec/11-arabic-and-catalog-plan.md section 2,
// held for every Arabic string the interface ships: the catalog and the
// Arabic half of the sign-in email.

/** Section 2.1, the "Never" column, written without diacritics. */
const NEVER = [
  "الشيفرة",
  "شيفرة",
  "الشفرة",
  "شفرة",
  "الرماز",
  "رماز",
  "نفذ",
  "قم بالتشغيل",
  "المخرجات",
  "مخرجات",
  "افحص",
  "حالة اختبار",
  "حالات اختبار",
  "حالات الاختبار",
  "بايثون",
];

/** Section 2.2, the words that mark translated or generated Arabic. "من خلال" is allowed where "بـ" does not fit, so it is left to review. */
const CUT = [
  "قم ب",
  "يرجى",
  "عملية",
  "حيث أن",
  "كما أن",
  "بالإضافة إلى ذلك",
  "يتيح لك",
  "رحلتك",
  "استكشف",
  "انطلق",
  "عالم البرمجة",
];

/** Arabic harakat and the superscript alif, U+064B to U+0652 and U+0670. */
const DIACRITICS = /[ً-ْٰ]/g;
const SHADDA = "ّ";
const FATHATAN = "ً";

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
const bare = (text: string) => text.replaceAll(DIACRITICS, "");

describe("Arabic interface style", () => {
  it("[NFR-I18N-01] reads the Arabic of the catalog and the sign-in email", () => {
    expect(texts.length).toBeGreaterThan(300);
    expect(emailArabic).toContain("Heap Academy");
  });

  it.each(NEVER)("[NFR-I18N-01] never uses %s", (word) => {
    expect(texts.filter((text) => bare(text).includes(word))).toEqual([]);
  });

  it.each(CUT)("[NFR-I18N-01] cuts %s", (word) => {
    expect(texts.filter((text) => bare(text).includes(word))).toEqual([]);
  });

  it("[NFR-I18N-01] has no exclamation mark and no em dash", () => {
    expect(texts.filter((text) => /[!—]/.test(text))).toEqual([]);
  });

  it("[NFR-I18N-01] writes no diacritic but a shadda or the alif's tanween", () => {
    const marked = texts.filter((text) =>
      [...text.matchAll(DIACRITICS)].some(([mark]) => mark !== SHADDA && mark !== FATHATAN),
    );
    expect(marked).toEqual([]);
  });

  it("[NFR-I18N-01] keeps Python and the product's name in Latin letters", () => {
    expect(texts.filter((text) => /بايثون|هيب/.test(bare(text)))).toEqual([]);
    expect(texts.some((text) => text.includes("Python"))).toBe(true);
  });
});
