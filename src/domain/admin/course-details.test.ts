import { describe, expect, it } from "vitest";
import { checkCourseFields, courseDetails } from "./course-details";

// The details check the editor runs before it sends (FR-ADM-03,
// docs/spec/04-content-system.md section 1.1).

const fields = {
  title: "Python basics",
  slug: "python-basics",
  summary: "Write your first programs.",
  outcomes: ["Print a line", "", "", "", ""],
  titleAr: "",
  summaryAr: "",
  outcomesAr: ["", "", "", "", ""],
  track: "python" as const,
  level: "beginner" as const,
  announced: false,
};
const sent = {
  title: "Python basics",
  slug: "python-basics",
  summary: "Write your first programs.",
  outcomes: ["Print a line"],
  titleAr: null,
  summaryAr: null,
  outcomesAr: null,
  track: "python",
  level: "beginner",
  announced: false,
};

describe("checkCourseFields [FR-ADM-03]", () => {
  it("trims, drops empty outcome lines, and returns what the action accepts", () => {
    const checked = checkCourseFields({ ...fields, title: "  Python basics " });
    expect(checked).toEqual({ ok: true, details: sent });
    expect(checked.ok && courseDetails.safeParse(checked.details).success).toBe(true);
  });

  it("checks only the course's own fields when handed a whole course", () => {
    const course = { ...fields, id: "c1", status: "draft", loadedAt: "2026-11-21", chapters: [] };
    expect(checkCourseFields(course)).toEqual({ ok: true, details: sent });
  });

  it("names every field that is wrong, with the outcome's line", () => {
    expect(
      checkCourseFields({
        title: " ",
        slug: "Python Basics",
        summary: "x".repeat(141),
        outcomes: ["fine", "y".repeat(141), "", "", ""],
        titleAr: "",
        summaryAr: "",
        outcomesAr: ["", "", "", "", ""],
        track: "python",
        level: "beginner",
        announced: false,
      }),
    ).toEqual({
      ok: false,
      invalid: [
        { field: "title" },
        { field: "slug" },
        { field: "summary" },
        { field: "outcome", index: 1 },
      ],
    });
  });

  it("accepts the limits and refuses one past them", () => {
    expect(checkCourseFields({ ...fields, title: "t".repeat(60) }).ok).toBe(true);
    expect(checkCourseFields({ ...fields, title: "t".repeat(61) }).ok).toBe(false);
    expect(checkCourseFields({ ...fields, slug: "a".repeat(60) }).ok).toBe(true);
    expect(checkCourseFields({ ...fields, slug: "a".repeat(61) }).ok).toBe(false);
    expect(checkCourseFields({ ...fields, slug: "a--b" }).ok).toBe(false);
    expect(checkCourseFields({ ...fields, slug: "-a" }).ok).toBe(false);
    expect(checkCourseFields({ ...fields, summary: "s".repeat(140) }).ok).toBe(true);
  });

  it("refuses a sixth outcome", () => {
    expect(checkCourseFields({ ...fields, outcomes: ["a", "b", "c", "d", "e", "f"] })).toEqual({
      ok: false,
      invalid: [{ field: "outcome", index: 5 }],
    });
  });
});

describe("checkCourseFields in Arabic [NFR-I18N-04]", () => {
  it("sends the Arabic trimmed, matched to the English outcomes by place", () => {
    const checked = checkCourseFields({
      ...fields,
      outcomes: ["Print a line", "", "Read input", "", ""],
      titleAr: " أساسيات بايثون ",
      summaryAr: "اكتب برامجك الأولى.",
      outcomesAr: ["", "", "اقرأ مدخلًا", "", ""],
      level: "intermediate",
    });
    expect(checked).toEqual({
      ok: true,
      details: {
        ...sent,
        outcomes: ["Print a line", "Read input"],
        titleAr: "أساسيات بايثون",
        summaryAr: "اكتب برامجك الأولى.",
        outcomesAr: ["", "اقرأ مدخلًا"],
        level: "intermediate",
      },
    });
  });

  it("names an Arabic outcome with no English line, and Arabic texts past their limits", () => {
    expect(
      checkCourseFields({
        ...fields,
        titleAr: "ع".repeat(61),
        summaryAr: "ع".repeat(141),
        outcomesAr: ["", "ب", "", "", ""],
      }),
    ).toEqual({
      ok: false,
      invalid: [{ field: "titleAr" }, { field: "summaryAr" }, { field: "outcomeAr", index: 1 }],
    });
  });

  it("refuses an Arabic outcome list longer than the English one", () => {
    expect(courseDetails.safeParse({ ...sent, outcomesAr: ["أ", "ب"] }).success).toBe(false);
  });

  it("[FR-CAT-01] accepts the Machine Learning and Java tracks", () => {
    expect(checkCourseFields({ ...fields, track: "machine-learning" })).toMatchObject({
      ok: true,
      details: { track: "machine-learning" },
    });
    expect(checkCourseFields({ ...fields, track: "java" })).toMatchObject({
      ok: true,
      details: { track: "java" },
    });
  });

  it("[FR-ADM-03] sends whether the course shows as soon on the catalog, and only as true or false", () => {
    expect(checkCourseFields({ ...fields, announced: true })).toEqual({
      ok: true,
      details: { ...sent, announced: true },
    });
    expect(courseDetails.safeParse({ ...sent, announced: "true" }).success).toBe(false);
    const { announced: _left, ...without } = sent;
    expect(courseDetails.safeParse(without).success).toBe(false);
  });

  it("refuses a track or level the database does not know", () => {
    expect(courseDetails.safeParse({ ...sent, track: "javascript" }).success).toBe(false);
    expect(courseDetails.safeParse({ ...sent, level: "expert" }).success).toBe(false);
  });
});
