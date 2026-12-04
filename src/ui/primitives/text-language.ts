import type { Locale } from "./locale";

/**
 * The attributes a text needs when its language is not the page's: English
 * content on an Arabic page, where Arabic was not written
 * (docs/spec/10-redesign-plan.md section 4.2). Screen readers then read it
 * in its own language (WCAG 3.1.2), and it runs left to right with its full
 * stop at the end. On a page in the text's own language it needs nothing.
 */
export function textLanguage(
  lang: Locale,
  pageLocale: string,
): { lang?: Locale; dir?: "ltr" | "rtl" } {
  if (lang === pageLocale) return {};
  return { lang, dir: lang === "ar" ? "rtl" : "ltr" };
}
