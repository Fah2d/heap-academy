"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";
import { switchLocalePath } from "@/messages/routing";
import { LanguageSwitch } from "@/ui";

/**
 * The header's language switch (docs/spec/10-redesign-plan.md section 3): the
 * other language's name in its own script, to the same page in that language.
 * The address carries the locale prefix, also for English, so the proxy
 * records the choice in the NEXT_LOCALE cookie on the way. A plain link: the
 * document reloads, because the root layout sets the page's language and
 * direction.
 */
export function LanguageSwitchLink() {
  const locale = useLocale();
  const t = useTranslations("shell");
  const pathname = usePathname();
  const query = useSearchParams().toString();
  const other = locale === "ar" ? "en" : "ar";
  return (
    <LanguageSwitch
      href={switchLocalePath(pathname, query === "" ? "" : `?${query}`, other)}
      label={t("languageSwitch")}
      locale={other}
    />
  );
}
