import { defineRouting } from "next-intl/routing";
import { DEFAULT_LOCALE, LOCALES } from "./locale";

// Locale routing (docs/spec/10-redesign-plan.md section 4.1). English keeps
// its addresses unprefixed; Arabic lives under /ar. The locale comes from the
// address, then the NEXT_LOCALE cookie the language switch sets, then the
// browser's Accept-Language, then English.
export const routing = defineRouting({
  locales: LOCALES,
  defaultLocale: DEFAULT_LOCALE,
  localePrefix: "as-needed",
  // A year, so a learner who picked a language finds it again next time.
  // next-intl writes it only when the address's locale differs from what the
  // browser asks for (WP-10.1 decision; the privacy page needs a line, see
  // the pull request's "Needs the owner").
  localeCookie: { maxAge: 60 * 60 * 24 * 365 },
  // No `Link` header: next-intl builds it from the request's forwarded host.
  // Each page's metadata names its other language from the site's own origin
  // (WP-10.1 security review, minor 2).
  alternateLinks: false,
});

/**
 * The paths that live outside the locale segment: the admin area (English
 * only), route handlers, the sign-in callback, the development pages, and
 * files: the crawler files, the third-party files in `public/`, and any path
 * whose last segment has a dot, which no page's address has (slugs are
 * letters, digits and hyphens). The proxy does no locale work for them, so a
 * file is served as it is, still with the page policy.
 */
const UNLOCALIZED = /^\/(?:admin|api|auth|dev|third-party)(?:\/|$)|\.[^/]*$/;

export function isLocalizedPath(pathname: string): boolean {
  return !UNLOCALIZED.test(pathname);
}

/** The path without a leading locale segment: "/ar/courses" is "/courses", "/ar" is "/". */
export function pathWithoutLocale(pathname: string): string {
  const match = /^\/(en|ar)(\/.*)?$/.exec(pathname);
  if (match === null) return pathname;
  return match[2] ?? "/";
}

/**
 * The address of the same page in another language. Always prefixed, also
 * for English: /en/... redirects to the unprefixed address and records the
 * choice in the cookie on the way, so the switch sticks (next-intl's
 * as-needed routing).
 */
export function switchLocalePath(pathname: string, search: string, target: string): string {
  const path = pathWithoutLocale(pathname);
  return `/${target}${path === "/" ? "" : path}${search}`;
}

/**
 * An address inside the locale segment, in the given locale: unchanged for
 * English, under /ar for Arabic. For links between learner pages, so a page
 * in Arabic links to pages in Arabic.
 */
export function localizedPath(locale: string, path: string): string {
  if (locale === DEFAULT_LOCALE) return path;
  return path === "/" ? `/${locale}` : `/${locale}${path}`;
}
