import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEFAULT_LOCALE, documentAttributes, formatNumber, isLocale } from "./locale";

describe("document language and direction", () => {
  it("[NFR-I18N-03] derives the language and the direction from the locale, English by default", () => {
    expect(documentAttributes(DEFAULT_LOCALE)).toEqual({ lang: "en", dir: "ltr" });
  });

  it("[NFR-I18N-03] sets right to left for Arabic", () => {
    expect(documentAttributes("ar")).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("[NFR-I18N-03] keeps code left to right whatever the interface direction", () => {
    const base = readFileSync(new URL("../ui/base.css", import.meta.url), "utf8");
    const rule = /code,\s*kbd,\s*pre,\s*samp\s*\{([^}]*)\}/.exec(base);
    expect(rule?.[1]).toContain("direction: ltr;");
  });

  it("[NFR-I18N-03] knows the two interface languages and nothing else", () => {
    expect(["en", "ar"].every(isLocale)).toBe(true);
    expect(["fr", "EN", "", undefined, "ar-EG"].some(isLocale)).toBe(false);
  });

  it("[NFR-I18N-03] writes numbers in Western digits in Arabic too", () => {
    expect(formatNumber("ar", 64000)).toBe("64,000");
    expect(formatNumber("en", 2.75, { maximumFractionDigits: 1 })).toBe("2.8");
    // Even where the language's own default is another digit system.
    expect(new Intl.NumberFormat("ar-EG").format(5)).not.toBe("5");
    expect(formatNumber("ar", 5)).toBe("5");
  });
});
