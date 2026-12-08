// What the completion block offers after a pass (FR-WSP-06, FR-WSP-25;
// docs/spec/14-launch-gaps-plan.md section 2.2). Pure: the caller passes the
// course's published lessons in order, the IDs of the lessons completed as
// last read, the lesson just passed, and its next neighbour.
//
// The lesson just passed counts as completed whether or not the list has
// caught up with it: the block appears once the pass is kept, and the list is
// read again a moment later, so without this a pass that completes a course
// would first say "1 lesson left".

import { type CourseStanding, courseStanding } from "../course-progress";
import type { LessonLink } from "./neighbours";

export type AfterPass<Lesson> =
  /** The admin's preview: its own line, no action (FR-ADM-08). */
  | { kind: "preview" }
  /** Lessons remain and one follows this: the next lesson, as before. */
  | { kind: "next"; lesson: LessonLink }
  /** Lessons remain, none follows this: how many, and the first not completed. */
  | { kind: "lessonsLeft"; left: number; target: Lesson }
  /** Every lesson is completed: back to the course, wherever this lesson sits. */
  | { kind: "courseComplete"; total: number };

export function afterPass<Lesson extends { id: string }>({
  lessons,
  completedIds,
  passedId,
  next,
  preview,
}: {
  lessons: readonly Lesson[];
  completedIds: ReadonlySet<string>;
  passedId: string;
  next: LessonLink | null;
  preview: boolean;
}): AfterPass<Lesson> {
  if (preview) return { kind: "preview" };
  if (!lessons.some((lesson) => lesson.id === passedId)) {
    throw new Error("afterPass: the course does not hold the lesson that passed");
  }
  const standing: CourseStanding<Lesson> = courseStanding(
    lessons,
    new Set([...completedIds, passedId]),
  );
  if (standing.action === "review") return { kind: "courseComplete", total: standing.total };
  if (next !== null) return { kind: "next", lesson: next };
  // Not every lesson is completed, so the standing names one that is not.
  if (standing.target === undefined) {
    throw new Error("afterPass: an incomplete course has no lesson to continue to");
  }
  return {
    kind: "lessonsLeft",
    left: standing.total - standing.completed,
    target: standing.target,
  };
}
