import { describe, expect, it } from "vitest";
import { textLanguage } from "./text-language";

describe("textLanguage", () => {
  it("[NFR-I18N-03] marks English on an Arabic page as English, left to right", () => {
    expect(textLanguage("en", "ar")).toEqual({ lang: "en", dir: "ltr" });
  });

  it("[NFR-I18N-03] marks Arabic on an English page as Arabic, right to left", () => {
    expect(textLanguage("ar", "en")).toEqual({ lang: "ar", dir: "rtl" });
  });

  it("[NFR-I18N-03] adds nothing to a text in the page's own language", () => {
    expect(textLanguage("en", "en")).toEqual({});
    expect(textLanguage("ar", "ar")).toEqual({});
  });
});
