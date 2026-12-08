import { describe, expect, it } from "vitest";
import { afterPass } from "./after-pass";

// What the completion block offers after a pass, one test per row of
// docs/spec/14-launch-gaps-plan.md section 2.2.

const LESSONS = [
  { id: "a", slug: "first" },
  { id: "b", slug: "second" },
  { id: "c", slug: "third" },
];
const SECOND = { slug: "second", title: "Second" };
const THIRD = { slug: "third", title: "Third" };

describe("afterPass", () => {
  it("[FR-WSP-06] [FR-WSP-25] offers the next lesson while lessons remain and one follows", () => {
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(),
        passedId: "a",
        next: SECOND,
        preview: false,
      }),
    ).toEqual({ kind: "next", lesson: SECOND });
  });

  it("[FR-WSP-25] offers the first lesson not completed, and how many are left, after the last lesson in order", () => {
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(["b"]),
        passedId: "c",
        next: null,
        preview: false,
      }),
    ).toEqual({ kind: "lessonsLeft", left: 1, target: { id: "a", slug: "first" } });
  });

  it("[FR-WSP-25] offers the first lesson not completed, not the last, and counts every lesson left", () => {
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(),
        passedId: "c",
        next: null,
        preview: false,
      }),
    ).toEqual({ kind: "lessonsLeft", left: 2, target: { id: "a", slug: "first" } });
  });

  it("[FR-WSP-25] completes the course when every lesson is completed, wherever the lesson sits", () => {
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(["b", "c"]),
        passedId: "a",
        next: SECOND,
        preview: false,
      }),
    ).toEqual({ kind: "courseComplete", total: 3 });
  });

  it("[FR-WSP-25] counts the lesson just passed, before its completion reaches the list", () => {
    // The list read before the pass holds the other two lessons only: the
    // block says the course is complete, not "1 lesson left".
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(["a", "b"]),
        passedId: "c",
        next: null,
        preview: false,
      }),
    ).toEqual({ kind: "courseComplete", total: 3 });
  });

  it("[FR-WSP-25] completes the course again at a later pass of a completed course", () => {
    expect(
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(["a", "b", "c"]),
        passedId: "b",
        next: THIRD,
        preview: false,
      }),
    ).toEqual({ kind: "courseComplete", total: 3 });
  });

  it("[FR-ADM-08] shows the preview's line only, whatever the course holds", () => {
    expect(
      afterPass({
        lessons: [],
        completedIds: new Set(),
        passedId: "a",
        next: null,
        preview: true,
      }),
    ).toEqual({ kind: "preview" });
  });

  it("throws for a lesson its course does not hold", () => {
    expect(() =>
      afterPass({
        lessons: LESSONS,
        completedIds: new Set(),
        passedId: "z",
        next: null,
        preview: false,
      }),
    ).toThrow(/does not hold/);
  });
});
