import { describe, expect, it } from "vitest";
import {
  chapterLanguage,
  courseLanguage,
  lessonHasArabic,
  localizedList,
  localizedTests,
  testLanguages,
  written,
} from "./localize";

// Which language each public text is shown in (docs/spec/10-redesign-plan.md
// section 4.2): Arabic where it is written, English as the fallback, and a
// lesson with partial Arabic treated as having none.

describe("written", () => {
  it("[NFR-I18N-04] counts text with a visible character, and not null, empty or blank text", () => {
    expect(written("مرحبا")).toBe(true);
    expect(written(null)).toBe(false);
    expect(written(undefined)).toBe(false);
    expect(written("")).toBe(false);
    expect(written(" \n\t ")).toBe(false);
  });
});

describe("lessonHasArabic", () => {
  it("[NFR-I18N-04] needs both the Arabic title and the Arabic instructions", () => {
    expect(lessonHasArabic({ title_ar: "عنوان", instructions_md_ar: "نص" })).toBe(true);
    expect(lessonHasArabic({ title_ar: "عنوان", instructions_md_ar: null })).toBe(false);
    expect(lessonHasArabic({ title_ar: null, instructions_md_ar: "نص" })).toBe(false);
    expect(lessonHasArabic({ title_ar: "   ", instructions_md_ar: "نص" })).toBe(false);
  });
});

describe("courseLanguage", () => {
  const both = { title_ar: "عنوان", summary_ar: "ملخص" };

  it("[NFR-I18N-04] is Arabic on an Arabic page when the title and summary are both written", () => {
    expect(courseLanguage("ar", both)).toBe("ar");
  });

  it("[NFR-I18N-04] is English on an English page whatever is written", () => {
    expect(courseLanguage("en", both)).toBe("en");
  });

  it("[NFR-I18N-04] is English when either Arabic text is missing, so a card never mixes", () => {
    expect(courseLanguage("ar", { ...both, summary_ar: null })).toBe("en");
    expect(courseLanguage("ar", { ...both, title_ar: null })).toBe("en");
  });
});

describe("chapterLanguage", () => {
  it("[NFR-I18N-04] is Arabic with an Arabic title and summary, or an Arabic title and no summary at all", () => {
    expect(chapterLanguage("ar", { title_ar: "ع", summary: "S", summary_ar: "م" })).toBe("ar");
    expect(chapterLanguage("ar", { title_ar: "ع", summary: "", summary_ar: null })).toBe("ar");
  });

  it("[NFR-I18N-04] is English when the English summary has no Arabic, or there is no Arabic title", () => {
    expect(chapterLanguage("ar", { title_ar: "ع", summary: "S", summary_ar: null })).toBe("en");
    expect(chapterLanguage("ar", { title_ar: null, summary: "", summary_ar: null })).toBe("en");
    expect(chapterLanguage("en", { title_ar: "ع", summary: "", summary_ar: null })).toBe("en");
  });
});

describe("localizedList", () => {
  it("[NFR-I18N-04] takes each Arabic item where it is written and the English one where it is not", () => {
    expect(localizedList(["One", "Two", "Three"], ["واحد", ""], true)).toEqual([
      { text: "واحد", lang: "ar" },
      { text: "Two", lang: "en" },
      { text: "Three", lang: "en" },
    ]);
  });

  it("[NFR-I18N-04] keeps the English count: a shorter Arabic list falls back, a longer one is cut", () => {
    expect(localizedList(["One", "Two"], ["واحد"], true).map((item) => item.lang)).toEqual([
      "ar",
      "en",
    ]);
    expect(localizedList(["One"], ["واحد", "اثنان"], true)).toEqual([{ text: "واحد", lang: "ar" }]);
  });

  it("[NFR-I18N-04] is all English when the list is not shown in Arabic, or has no Arabic", () => {
    expect(localizedList(["One"], ["واحد"], false)).toEqual([{ text: "One", lang: "en" }]);
    expect(localizedList(["One"], null, true)).toEqual([{ text: "One", lang: "en" }]);
  });
});

describe("localizedTests", () => {
  const test = {
    id: "t1",
    name: "Greets Sara",
    stdin: "Sara",
    expected: "Hello, Sara!",
    hint: "Use +",
    name_ar: "يحيّي سارة",
    hint_ar: "استخدم +",
  };

  it("[NFR-I18N-04] shows the Arabic name and hint in an Arabic lesson and never translates the rest", () => {
    expect(localizedTests([test], true)).toEqual([
      { id: "t1", name: "يحيّي سارة", stdin: "Sara", expected: "Hello, Sara!", hint: "استخدم +" },
    ]);
  });

  it("[NFR-I18N-04] falls back to the English name and hint one by one", () => {
    const { hint_ar: _hint, ...nameOnly } = test;
    expect(localizedTests([nameOnly, { ...test, name_ar: " " }], true)).toEqual([
      { id: "t1", name: "يحيّي سارة", stdin: "Sara", expected: "Hello, Sara!", hint: "Use +" },
      { id: "t1", name: "Greets Sara", stdin: "Sara", expected: "Hello, Sara!", hint: "استخدم +" },
    ]);
  });

  it("[NFR-I18N-04] takes the Arabic fields out of an English lesson, so a page never reads them", () => {
    expect(localizedTests([test], false)).toEqual([
      { id: "t1", name: "Greets Sara", stdin: "Sara", expected: "Hello, Sara!", hint: "Use +" },
    ]);
  });

  it("[NFR-I18N-04] leaves a value that is not a test case for the grader's parser to refuse", () => {
    expect(localizedTests(["x", null], true)).toEqual(["x", null]);
  });
});

describe("testLanguages", () => {
  const test = { id: "t1", name: "Greets Sara", hint: "Use +", name_ar: "يحيّي سارة", hint_ar: "" };

  it("[NFR-I18N-04] marks each name and hint Arabic where it is written in an Arabic lesson, English where not", () => {
    expect(testLanguages([test, { id: "t2", name: "Other" }], true)).toEqual({
      t1: { name: "ar", hint: "en" },
      t2: { name: "en", hint: "en" },
    });
  });

  it("[NFR-I18N-04] marks everything English in a lesson not shown in Arabic, and skips what is not a test case", () => {
    expect(testLanguages([test, "x", null, { name: "no id" }], false)).toEqual({
      t1: { name: "en", hint: "en" },
    });
  });
});
