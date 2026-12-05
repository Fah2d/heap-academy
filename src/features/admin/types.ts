// What the admin views need to know about the admin actions' answers. Kept
// outside server/, so client views can import it.

import type { Level, Track } from "@/domain/admin/course-details";
import type { TestCase } from "@/grader/test-case";

export type SecondStepFailure = "code_rejected" | "rate_limited" | "setup_replaced" | "unavailable";

/** An action's answer as the view reads it: its value, or a failure code. */
export type ActionOutcome<Value> = { ok: true; value: Value } | { ok: false; error: string };

/** A server action as a client view calls it. */
export type AdminAction<Input, Value> = (input: Input) => Promise<ActionOutcome<Value>>;

export type MoveDirection = "up" | "down";

/** Up or down a place (the Move buttons), or to a place from 0 (a drop in the tree). */
export type Move = { direction: MoveDirection } | { to: number };

export type ReorderInput =
  | ({ kind: "course"; id: string } & Move)
  | ({ kind: "chapter"; courseId: string; id: string } & Move)
  | ({ kind: "lesson"; chapterId: string; id: string } & Move);

export type CourseStatus = "draft" | "published" | "archived";

/** A row of the dashboard's course list (docs/spec/03-experience.md section 7.2). */
export type AdminCourse = {
  id: string;
  slug: string;
  title: string;
  status: CourseStatus;
  publishedLessons: number;
  draftLessons: number;
};

export type AdminCourses = { ok: true; courses: AdminCourse[] } | { ok: false };

export type EditorLesson = {
  id: string;
  title: string;
  status: CourseStatus;
  /** How many learners have completed it, from the database (FR-ADM-13). */
  completions: number;
};
export type EditorChapter = {
  id: string;
  title: string;
  summary: string;
  titleAr: string | null;
  summaryAr: string | null;
  /** The chapter's version: a rename names it, and is refused if the chapter is newer (FR-ADM-10). */
  loadedAt: string;
  lessons: EditorLesson[];
};

/** One course as its editor shows it (docs/spec/03-experience.md section 7.3). */
export type EditorCourse = {
  id: string;
  slug: string;
  title: string;
  summary: string;
  outcomes: string[];
  titleAr: string | null;
  summaryAr: string | null;
  /** Beside the English outcomes by place; an empty item shows the English one. */
  outcomesAr: string[] | null;
  track: Track;
  level: Level;
  /** Shown on the catalog as a "Soon" card; only ever true for a draft. */
  announced: boolean;
  status: CourseStatus;
  /** The row's version: a save names it, and is refused if the row is newer (FR-ADM-10). */
  loadedAt: string;
  chapters: EditorChapter[];
};

export type EditorCourseResult = { ok: true; course: EditorCourse | null } | { ok: false };

/** A chapter the lesson may sit in: one of its course's. */
export type LessonChapterOption = { id: string; title: string };

/** One lesson as the lesson editor shows it (docs/spec/03-experience.md section 7.4). */
export type EditorLessonDetail = {
  id: string;
  courseId: string;
  courseTitle: string;
  chapterId: string;
  chapters: LessonChapterOption[];
  title: string;
  slug: string;
  xp: number;
  status: CourseStatus;
  instructionsMd: string;
  hints: string[];
  titleAr: string | null;
  instructionsMdAr: string | null;
  /** Beside the English hints by place; an empty item shows the English one. */
  hintsAr: string[] | null;
  starterCode: string;
  solutionCode: string;
  wrongAnswers: { label: string; code: string }[];
  /** In the order learners see them; a draft may have none. */
  testCases: TestCase[];
  /** The row's version: a save names it, and is refused if the row is newer (FR-ADM-10). */
  loadedAt: string;
  /** When the last passing validation was saved; null when the content changed since, or never. */
  validatedAt: string | null;
  /** How many learners completed it: Delete is offered only for a draft with none (FR-ADM-09). */
  completions: number;
  /** Its place in its chapter, from 0, and how many lessons the chapter has, for Move up and down. */
  place: { index: number; count: number };
};

export type EditorLessonResult = { ok: true; lesson: EditorLessonDetail | null } | { ok: false };

/** A lesson in the content tree (docs/spec/10-redesign-plan.md section 5.1). */
export type TreeLesson = { id: string; title: string; status: CourseStatus };
export type TreeChapter = { id: string; title: string; lessons: TreeLesson[] };
export type TreeCourse = {
  id: string;
  title: string;
  status: CourseStatus;
  chapters: TreeChapter[];
};
export type ContentTree = { ok: true; courses: TreeCourse[] } | { ok: false };

/** One lesson's completions on the Learners page (section 5.3; FR-ADM-13). */
export type LearnerLesson = {
  id: string;
  title: string;
  status: CourseStatus;
  completions: number;
  recent: number;
};
export type LearnerChapter = { id: string; title: string; lessons: LearnerLesson[] };
export type LearnerCourse = {
  id: string;
  title: string;
  status: CourseStatus;
  completions: number;
  recent: number;
  chapters: LearnerChapter[];
};
export type LearnerCounts = { ok: true; days: number; courses: LearnerCourse[] } | { ok: false };
