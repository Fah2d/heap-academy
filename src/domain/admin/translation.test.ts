import { describe, expect, it } from "vitest";
import {
  alignedLines,
  arabicLines,
  hasCourseTranslation,
  hasLessonTranslation,
  optionalMarkdown,
  optionalText,
  orphanLines,
} from "./translation";

// Arabic beside English in the editors (NFR-I18N-04;
// docs/spec/10-redesign-plan.md sections 4.2 and 5.1).

describe("optionalText and optionalMarkdown [NFR-I18N-04]", () => {
  it("trims a text, makes an empty one null, and refuses one past the limit", () => {
    const text = optionalText(5);
    expect(text.parse("  نعم ")).toBe("نعم");
    expect(text.parse("   ")).toBeNull();
    expect(text.parse(null)).toBeNull();
    expect(text.safeParse("ععععععع").success).toBe(false);
  });

  it("keeps Markdown as written, and makes whitespace alone null", () => {
    const markdown = optionalMarkdown(100);
    expect(markdown.parse("  ## عنوان\n")).toBe("  ## عنوان\n");
    expect(markdown.parse(" \n ")).toBeNull();
  });
});

describe("hasLessonTranslation and hasCourseTranslation [NFR-I18N-04]", () => {
  it("needs both texts: partial Arabic is missing", () => {
    expect(hasLessonTranslation({ titleAr: "عنوان", instructionsMdAr: "نص" })).toBe(true);
    expect(hasLessonTranslation({ titleAr: "عنوان", instructionsMdAr: null })).toBe(false);
    expect(hasLessonTranslation({ titleAr: " ", instructionsMdAr: "نص" })).toBe(false);
    expect(hasCourseTranslation({ titleAr: "عنوان", summaryAr: "ملخص" })).toBe(true);
    expect(hasCourseTranslation({ titleAr: null, summaryAr: "ملخص" })).toBe(false);
  });
});

describe("alignedLines [NFR-I18N-04]", () => {
  it("drops the Arabic of an empty English line, keeps places, and ends at the last Arabic", () => {
    expect(alignedLines(["a", "", "c", "d", ""], ["أ", "", "", "د", ""])).toEqual(["أ", "", "د"]);
  });

  it("is null when no Arabic is written", () => {
    expect(alignedLines(["a", "b", "", "", ""], ["", " ", "", "", ""])).toBeNull();
    expect(alignedLines([], [])).toBeNull();
  });

  it("trims each Arabic line", () => {
    expect(alignedLines(["a"], ["  أ "])).toEqual(["أ"]);
  });
});

describe("orphanLines and arabicLines [NFR-I18N-04]", () => {
  it("names the Arabic lines that have no English line", () => {
    expect(orphanLines(["a", "", "c"], ["أ", "ب", ""])).toEqual([1]);
    expect(orphanLines(["a"], ["", "ب"])).toEqual([1]);
  });

  it("fills the form's lines from a stored list", () => {
    expect(arabicLines(["أ", ""], 3)).toEqual(["أ", "", ""]);
    expect(arabicLines(null, 2)).toEqual(["", ""]);
  });
});
