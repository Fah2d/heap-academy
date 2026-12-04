import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOCALE,
  documentAttributes,
  formatNumber,
  isLocale,
  MESSAGE_FORMATS,
} from "./locale";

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

describe("digits in the Arabic catalog", () => {
  const leaves = (value: unknown): string[] =>
    typeof value === "string"
      ? [value]
      : Object.values(value as Record<string, unknown>).flatMap(leaves);

  it("[NFR-I18N-03] writes every number in ar.json with the latn format, never the locale default", async () => {
    const { default: ar } = await import("./ar.json");
    for (const message of leaves(ar)) {
      expect(message, message).not.toMatch(/#|\{\w+, number\}/);
    }
  });

  it("[NFR-I18N-03] shows Western digits even where the browser's Arabic default is another system", async () => {
    // An engine with locale data older than CLDR 42 formats plain "ar" in
    // Arabic-Indic digits; this stands in for one.
    const RealNumberFormat = Intl.NumberFormat;
    const olderEngine = vi
      .spyOn(Intl, "NumberFormat")
      .mockImplementation(function (locales, options) {
        return new RealNumberFormat(locales, { numberingSystem: "arab", ...options });
      });
    try {
      expect(new Intl.NumberFormat("ar").format(12)).toBe("١٢");
      const { createTranslator } = await import("next-intl");
      const { default: ar } = await import("./ar.json");
      const t = createTranslator({ locale: "ar", messages: ar, formats: MESSAGE_FORMATS });
      expect(t("catalog.common.lessonCount", { count: 12 })).toBe("12 درسًا");
      expect(t("catalog.common.progress", { completed: 3, total: 12 })).toBe(
        "الدروس المكتملة: 3 من 12",
      );
    } finally {
      olderEngine.mockRestore();
    }
  });
});
