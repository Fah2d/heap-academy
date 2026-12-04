// The interface languages (ADR-0035, NFR-I18N-03). The document's `lang` and
// `dir` come from the locale; nothing else names a direction.
export const LOCALES = ["en", "ar"] as const;

export type Locale = (typeof LOCALES)[number];

/** English is the default and has no prefix in the address (`/courses`). */
export const DEFAULT_LOCALE: Locale = "en";

const DIRECTIONS = { en: "ltr", ar: "rtl" } as const satisfies Record<Locale, "ltr" | "rtl">;

export function isLocale(value: unknown): value is Locale {
  return typeof value === "string" && (LOCALES as readonly string[]).includes(value);
}

export function documentAttributes(locale: Locale): { lang: Locale; dir: "ltr" | "rtl" } {
  return { lang: locale, dir: DIRECTIONS[locale] };
}

/**
 * A number as the interface shows it: grouped for the locale, always in
 * Western digits, in Arabic too (docs/spec/10-redesign-plan.md section 0).
 */
export function formatNumber(
  locale: Locale,
  value: number,
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(locale, { ...options, numberingSystem: "latn" }).format(value);
}

/**
 * The time zone next-intl formats dates in. The interface formats no date
 * through the catalog (a learner's own dates use their profile's time zone,
 * in the clock helpers), so one fixed zone keeps server and browser equal.
 */
export const MESSAGE_TIME_ZONE = "UTC";

/**
 * The named formats messages may use. Every number in ar.json is written
 * `{n, number, latn}`, never `{n, number}` or a plural's `#`, so Western
 * digits never depend on how recent the browser's locale data is: CLDR made
 * them the default for Arabic only in version 42 (WP-10.1 code review).
 */
export const MESSAGE_FORMATS = {
  number: { latn: { numberingSystem: "latn" } },
} as const;
