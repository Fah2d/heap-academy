import "server-only";
import { z } from "zod";
import type { SessionClient } from "@/infrastructure/db/session-client";
import { LEVELS, TRACKS } from "@/domain/admin/course-details";
import type {
  AdminCourses,
  ContentTree,
  EditorCourseResult,
  LearnerCounts,
  LearnerCourse,
} from "../types";

// The dashboard's course list (docs/spec/03-experience.md section 7.2). It
// reads through the admin's own session, so row level security decides: an
// admin at aal2 sees every course and lesson, anyone else only what is
// published (docs/spec/02-architecture.md section 8.2).

const status = z.enum(["draft", "published", "archived"]);

const courseRow = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  status,
  lessons: z.array(z.object({ status })),
});

export function summarizeCourses(rows: unknown): AdminCourses {
  const parsed = z.array(courseRow).safeParse(rows);
  if (!parsed.success) return { ok: false };
  return {
    ok: true,
    courses: parsed.data.map((row) => ({
      id: row.id,
      slug: row.slug,
      title: row.title,
      status: row.status,
      publishedLessons: row.lessons.filter((lesson) => lesson.status === "published").length,
      draftLessons: row.lessons.filter((lesson) => lesson.status === "draft").length,
    })),
  };
}

/** Every course in the admin's order, with its lesson counts. */
export async function listCoursesForAdmin(db: SessionClient): Promise<AdminCourses> {
  const { data, error } = await db
    .from("courses")
    .select("id, slug, title, status, lessons(status)")
    .order("position")
    .order("title");
  if (error !== null) return { ok: false };
  return summarizeCourses(data);
}

const lessonRow = z.object({ id: z.uuid(), title: z.string(), status, position: z.number().int() });
const editorRow = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  summary: z.string(),
  outcomes: z.array(z.string()),
  title_ar: z.string().nullable(),
  summary_ar: z.string().nullable(),
  outcomes_ar: z.array(z.string()).nullable(),
  track: z.enum(TRACKS),
  level: z.enum(LEVELS),
  announced: z.boolean(),
  status,
  updated_at: z.string(),
  chapters: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      summary: z.string(),
      title_ar: z.string().nullable(),
      summary_ar: z.string().nullable(),
      position: z.number().int(),
      updated_at: z.string(),
      lessons: z.array(lessonRow),
    }),
  ),
});

/** In position order; two rows that share a position stay in one order, by ID, as the moves read them. */
const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** What `public.lesson_completion_counts()` returns: lessons with no completion have no row. */
const completionCounts = z.array(
  z.object({ lesson_id: z.uuid(), completions: z.number().int().nonnegative() }),
);

/**
 * The course as the editor shows it, each lesson with its completion count
 * (FR-ADM-13). Counts that cannot be read fail the whole read, so the editor
 * never shows a number the database did not give.
 */
export function editorCourse(row: unknown, counts: unknown): EditorCourseResult {
  if (row === null) return { ok: true, course: null };
  const parsed = editorRow.safeParse(row);
  const countRows = completionCounts.safeParse(counts);
  if (!parsed.success || !countRows.success) return { ok: false };
  const completed = new Map(countRows.data.map((count) => [count.lesson_id, count.completions]));
  const course = parsed.data;
  return {
    ok: true,
    course: {
      id: course.id,
      slug: course.slug,
      title: course.title,
      summary: course.summary,
      outcomes: course.outcomes,
      titleAr: course.title_ar,
      summaryAr: course.summary_ar,
      outcomesAr: course.outcomes_ar,
      track: course.track,
      level: course.level,
      announced: course.announced,
      status: course.status,
      loadedAt: course.updated_at,
      chapters: [...course.chapters].sort(byPosition).map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        summary: chapter.summary,
        titleAr: chapter.title_ar,
        summaryAr: chapter.summary_ar,
        loadedAt: chapter.updated_at,
        lessons: [...chapter.lessons].sort(byPosition).map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          status: lesson.status,
          completions: completed.get(lesson.id) ?? 0,
        })),
      })),
    },
  };
}

/** One course with its chapters and lessons in order, as the editor shows it. */
export async function courseForEditor(db: SessionClient, id: string): Promise<EditorCourseResult> {
  const [course, counts] = await Promise.all([
    db
      .from("courses")
      .select(
        "id, slug, title, summary, outcomes, title_ar, summary_ar, outcomes_ar, track, level, announced, status, updated_at, chapters(id, title, summary, title_ar, summary_ar, position, updated_at, lessons(id, title, status, position))",
      )
      .eq("id", id)
      .maybeSingle(),
    // Admin only inside the function (02-architecture.md, its table of
    // functions), so the database decides who may read the counts.
    db.rpc("lesson_completion_counts"),
  ]);
  if (course.error !== null || counts.error !== null) return { ok: false };
  return editorCourse(course.data, counts.data);
}

const treeRow = z.object({
  id: z.uuid(),
  title: z.string(),
  status,
  chapters: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      position: z.number().int(),
      lessons: z.array(lessonRow),
    }),
  ),
});

/**
 * Every course with its chapters and lessons in order, for the content tree
 * (docs/spec/10-redesign-plan.md section 5.1). Courses come in the catalog's
 * order, as the course list reads them.
 */
export function contentTree(rows: unknown): ContentTree {
  const parsed = z.array(treeRow).safeParse(rows);
  if (!parsed.success) return { ok: false };
  return {
    ok: true,
    courses: parsed.data.map((course) => ({
      id: course.id,
      title: course.title,
      status: course.status,
      chapters: [...course.chapters].sort(byPosition).map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        lessons: [...chapter.lessons]
          .sort(byPosition)
          .map((lesson) => ({ id: lesson.id, title: lesson.title, status: lesson.status })),
      })),
    })),
  };
}

const TREE_COLUMNS =
  "id, title, status, chapters(id, title, position, lessons(id, title, status, position))";

export async function readContentTree(db: SessionClient): Promise<ContentTree> {
  const { data, error } = await db
    .from("courses")
    .select(TREE_COLUMNS)
    .order("position")
    .order("title");
  if (error !== null) return { ok: false };
  return contentTree(data);
}

/** The Learners page's window: completions in the last seven days (section 5.3). */
export const RECENT_DAYS = 7;

const windowCounts = z.array(
  z.object({
    lesson_id: z.uuid(),
    completions: z.number().int().nonnegative(),
    recent_completions: z.number().int().nonnegative(),
  }),
);

/**
 * Per lesson, how many learners completed it in all and in the window, with
 * each course's totals (FR-ADM-13). Counts that cannot be read fail the whole
 * page, so it never shows a number the database did not give.
 */
export function learnerCounts(tree: unknown, counts: unknown, days: number): LearnerCounts {
  const courses = contentTree(tree);
  const rows = windowCounts.safeParse(counts);
  if (!courses.ok || !rows.success) return { ok: false };
  const byLesson = new Map(rows.data.map((row) => [row.lesson_id, row]));
  return {
    ok: true,
    days,
    courses: courses.courses.map((course): LearnerCourse => {
      const chapters = course.chapters.map((chapter) => ({
        id: chapter.id,
        title: chapter.title,
        lessons: chapter.lessons.map((lesson) => ({
          ...lesson,
          completions: byLesson.get(lesson.id)?.completions ?? 0,
          recent: byLesson.get(lesson.id)?.recent_completions ?? 0,
        })),
      }));
      const lessons = chapters.flatMap((chapter) => chapter.lessons);
      return {
        id: course.id,
        title: course.title,
        status: course.status,
        completions: lessons.reduce((sum, lesson) => sum + lesson.completions, 0),
        recent: lessons.reduce((sum, lesson) => sum + lesson.recent, 0),
        chapters,
      };
    }),
  };
}

export async function readLearnerCounts(db: SessionClient): Promise<LearnerCounts> {
  const [tree, counts] = await Promise.all([
    db.from("courses").select(TREE_COLUMNS).order("position").order("title"),
    // Admin only inside the function, so the database decides who may read them.
    db.rpc("lesson_completion_counts", { p_days: RECENT_DAYS }),
  ]);
  if (tree.error !== null || counts.error !== null) return { ok: false };
  return learnerCounts(tree.data, counts.data, RECENT_DAYS);
}
