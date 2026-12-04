"use client";

import { NextIntlClientProvider } from "next-intl";
import { usePathname } from "next/navigation";
import { fontVariables, GlobalErrorBody } from "@/features/shell";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { documentAttributes, MESSAGE_FORMATS, MESSAGE_TIME_ZONE } from "@/messages/locale";
import "@/ui/styles.css";

// Replaces the root layout when the layout itself fails, so it brings its own
// document, styles, fonts and messages. The locale comes from the address,
// because the layout that would have read it is what failed.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const pathname = usePathname();
  const locale = /^\/ar(?:\/|$)/.test(pathname) ? "ar" : "en";
  const { lang, dir } = documentAttributes(locale);
  const messages = locale === "ar" ? ar : en;
  return (
    <html lang={lang} dir={dir} className={fontVariables(lang)}>
      <body className="flex flex-col">
        <NextIntlClientProvider
          locale={locale}
          messages={{ shell: messages.shell, system: messages.system }}
          timeZone={MESSAGE_TIME_ZONE}
          formats={MESSAGE_FORMATS}
        >
          <GlobalErrorBody error={error} retry={retry} />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
