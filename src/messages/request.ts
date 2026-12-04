import { hasLocale } from "next-intl";
import { getRequestConfig } from "next-intl/server";
import ar from "./ar.json";
import en from "./en.json";
import { DEFAULT_LOCALE, LOCALES, MESSAGE_FORMATS, MESSAGE_TIME_ZONE } from "./locale";

const MESSAGES = { en, ar } as const;

// The locale and messages for one request. The proxy puts the locale on the
// request for every localized address; any other address (the admin area,
// development pages) is English.
export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale;
  const locale = hasLocale(LOCALES, requested) ? requested : DEFAULT_LOCALE;
  return {
    locale,
    messages: MESSAGES[locale],
    timeZone: MESSAGE_TIME_ZONE,
    formats: MESSAGE_FORMATS,
  };
});
