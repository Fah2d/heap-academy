import type { Locale } from "./locale";

export type LanguageSwitchProps = {
  /** The same page in the other language. */
  href: string;
  /** The other language's name in its own script: "عربي", "English" (docs/spec/10-redesign-plan.md section 3). */
  label: string;
  /** The other language, for `hreflang` and `lang`. */
  locale: Locale;
};

/**
 * A plain anchor, not a client-side link: the root layout sets `<html lang
 * dir>`, so changing language must load a new document. `lang` lets a screen
 * reader read the name in its own language; `hreflang` says where it leads.
 */
export function LanguageSwitch({ href, label, locale }: LanguageSwitchProps) {
  return (
    <a
      href={href}
      hrefLang={locale}
      lang={locale}
      className="inline-flex min-h-target min-w-target items-center justify-center text-sm text-text-muted no-underline transition-colors hover:text-text"
    >
      {label}
    </a>
  );
}
