import type en from "./en.json";
import type { Locale, MESSAGE_FORMATS } from "./locale";

// English is the reference catalog: a key that code names and en.json lacks
// fails the type check, and scripts/check-messages.mjs keeps ar.json to the
// same keys (docs/spec/10-redesign-plan.md section 4.1).
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof en;
    Formats: typeof MESSAGE_FORMATS;
  }
}
