// Content in two languages (docs/spec/10-redesign-plan.md section 4.2;
// ADR-0035). The public queries read the English and Arabic columns and give
// pages one resolved text for the page's language, so no page reads an `_ar`
// field. English is the fallback for anything not written in Arabic.
//
// The language of each resolved text goes with it (`lang`), so a page can put
// English inside an Arabic page in its own left-to-right block.

export const CONTENT_LOCALES = ["en", "ar"] as const;
export type ContentLocale = (typeof CONTENT_LOCALES)[number];

/** Arabic counts as written when it has a character that is not whitespace. */
export function written(text: string | null | undefined): text is string {
  return typeof text === "string" && text.trim() !== "";
}

/** A text and the language it is in. */
export type Localized = { text: string; lang: ContentLocale };

/**
 * A lesson has Arabic content when its title and its instructions are both
 * written in Arabic. Partial Arabic is treated as missing (section 4.2).
 */
export function lessonHasArabic(row: {
  title_ar: string | null;
  instructions_md_ar: string | null;
}): boolean {
  return written(row.title_ar) && written(row.instructions_md_ar);
}

/**
 * The language a course's title and summary are shown in: Arabic on an
 * Arabic page when both are written in Arabic, English otherwise, so a card
 * never mixes an Arabic title with an English summary.
 */
export function courseLanguage(
  locale: ContentLocale,
  row: { title_ar: string | null; summary_ar: string | null },
): ContentLocale {
  return locale === "ar" && written(row.title_ar) && written(row.summary_ar) ? "ar" : "en";
}

/**
 * The language a chapter's title and summary are shown in. An English
 * chapter may have no summary; then the Arabic title alone is enough.
 */
export function chapterLanguage(
  locale: ContentLocale,
  row: { title_ar: string | null; summary: string; summary_ar: string | null },
): ContentLocale {
  if (locale !== "ar" || !written(row.title_ar)) return "en";
  return row.summary.trim() === "" || written(row.summary_ar) ? "ar" : "en";
}

/**
 * A list shown in Arabic place by place beside its English list: an Arabic
 * item where one is written, the English item where it is not. The English
 * list decides how many items there are.
 */
export function localizedList(
  english: readonly string[],
  arabic: readonly string[] | null,
  inArabic: boolean,
): Localized[] {
  return english.map((text, place) => {
    const translated = arabic?.[place];
    return inArabic && written(translated)
      ? { text: translated, lang: "ar" }
      : { text, lang: "en" };
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * A lesson's test cases as a page in this language shows them: in a lesson
 * shown in Arabic, each name and hint is the Arabic one where it is written
 * and the English one where it is not. The Arabic fields are taken out
 * either way. Every other field is left as stored: expected output, input
 * and code are never translated, and the grader's parser still reads each
 * test case whole.
 */
export function localizedTests(tests: readonly unknown[], inArabic: boolean): unknown[] {
  return tests.map((test) => {
    if (!isRecord(test)) return test;
    const { name_ar: nameAr, hint_ar: hintAr, ...rest } = test;
    if (!inArabic) return rest;
    return {
      ...rest,
      ...(typeof nameAr === "string" && written(nameAr) ? { name: nameAr } : {}),
      ...(typeof hintAr === "string" && written(hintAr) ? { hint: hintAr } : {}),
    };
  });
}

/** The language of one test case's name and hint as a page shows them. */
export type TestLanguages = { name: ContentLocale; hint: ContentLocale };

/**
 * The language of each test case's name and hint, by test case ID, on the
 * same rule as `localizedTests`, so a page can mark an English name inside an
 * Arabic lesson as English. A value that is not a test case with an ID has no
 * entry; the grader's parser refuses it.
 */
export function testLanguages(
  tests: readonly unknown[],
  inArabic: boolean,
): Record<string, TestLanguages> {
  const languages: Record<string, TestLanguages> = {};
  for (const test of tests) {
    if (!isRecord(test) || typeof test["id"] !== "string") continue;
    const nameAr = test["name_ar"];
    const hintAr = test["hint_ar"];
    languages[test["id"]] = {
      name: inArabic && typeof nameAr === "string" && written(nameAr) ? "ar" : "en",
      hint: inArabic && typeof hintAr === "string" && written(hintAr) ? "ar" : "en",
    };
  }
  return languages;
}
