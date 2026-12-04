import {
  createTranslator,
  type Messages,
  type NamespaceKeys,
  type NestedKeyOf,
  NextIntlClientProvider,
} from "next-intl";
import type { ReactNode } from "react";
import ar from "./ar.json";
import en from "./en.json";
import { type Locale, MESSAGE_FORMATS, MESSAGE_TIME_ZONE } from "./locale";

// For tests only: the catalogs as the app loads them, so a component test
// renders and asserts the real words.

export const catalogs = { en, ar } as const;

/** Wraps a component under test in the messages of one locale (English by default). */
export function MessagesProvider({
  locale = "en",
  children,
}: {
  locale?: Locale;
  children: ReactNode;
}) {
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={catalogs[locale]}
      timeZone={MESSAGE_TIME_ZONE}
      formats={MESSAGE_FORMATS}
    >
      {children}
    </NextIntlClientProvider>
  );
}

/** The translator a component gets, for building the words a test expects. */
export function translator(locale: Locale = "en") {
  return createTranslator({ locale, messages: catalogs[locale], formats: MESSAGE_FORMATS });
}

/**
 * What next-intl's server functions give a page of one locale, for
 * `vi.mock("next-intl/server", ...)`.
 */
export function serverMessages(locale: () => Locale = () => "en") {
  return {
    getLocale: () => Promise.resolve(locale()),
    getTranslations: (namespace?: NamespaceKeys<Messages, NestedKeyOf<Messages>>) =>
      Promise.resolve(
        createTranslator({
          locale: locale(),
          messages: catalogs[locale()],
          formats: MESSAGE_FORMATS,
          ...(namespace === undefined ? {} : { namespace }),
        }),
      ),
  };
}
