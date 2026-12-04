import "server-only";
import { z } from "zod";
import { parseTestCases } from "@/grader/test-case";
import type { SessionClient } from "@/infrastructure/db/session-client";
import type { EditorLessonResult } from "../types";

// One lesson for the lesson editor (docs/spec/03-experience.md section 7.4),
// read through the admin's own session: row level security returns a draft
// and the solution only to an admin at aal2 (docs/spec/02-architecture.md
// section 7.3), so anyone else gets no row, and the page answers not-found.

const status = z.enum(["draft", "published", "archived"]);
const wrongAnswers = z.array(z.object({ label: z.string(), code: z.string() }));
const solution = z.object({ solution_code: z.string(), wrong_answers: wrongAnswers });

const lessonRow = z.object({
  id: z.uuid(),
  course_id: z.uuid(),
  chapter_id: z.uuid(),
  title: z.string(),
  slug: z.string(),
  xp: z.number().int(),
  status,
  instructions_md: z.string(),
  hints: z.array(z.string()),
  title_ar: z.string().nullable(),
  instructions_md_ar: z.string().nullable(),
  hints_ar: z.array(z.string()).nullable(),
  starter_code: z.string(),
  tests: z.array(z.unknown()),
  updated_at: z.string(),
  validated_at: z.string().nullable(),
  gradable_changed_at: z.string(),
  // One row or none; the client may give either an object or a list.
  lesson_solutions: z.union([solution, z.array(solution).max(1), z.null()]),
  courses: z.object({
    title: z.string(),
    chapters: z.array(
      z.object({
        id: z.uuid(),
        title: z.string(),
        position: z.number().int(),
        lessons: z.array(z.object({ id: z.uuid(), position: z.number().int() })),
      }),
    ),
  }),
});

/** What `public.lesson_completion_counts()` returns: lessons with no completion have no row. */
const completionCounts = z.array(
  z.object({ lesson_id: z.uuid(), completions: z.number().int().nonnegative() }),
);

/** In position order, then by ID, as the moves read them. */
const byPosition = (a: { position: number; id: string }, b: { position: number; id: string }) =>
  a.position - b.position || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * A validation counts while nothing gradable changed after it (the publish
 * rule of docs/spec/02-architecture.md section 7.2), so the editor says
 * "Validated" only then.
 */
function currentValidation(validatedAt: string | null, gradableChangedAt: string): string | null {
  if (validatedAt === null) return null;
  return Date.parse(validatedAt) >= Date.parse(gradableChangedAt) ? validatedAt : null;
}

export function editorLesson(row: unknown, counts: unknown = []): EditorLessonResult {
  if (row === null) return { ok: true, lesson: null };
  const parsed = lessonRow.safeParse(row);
  const countRows = completionCounts.safeParse(counts);
  if (!parsed.success || !countRows.success) return { ok: false };
  const lesson = parsed.data;
  // The database checks every test case on write; a draft may have none.
  const tests =
    lesson.tests.length === 0 ? { ok: true as const, value: [] } : parseTestCases(lesson.tests);
  if (!tests.ok) return { ok: false };
  const stored = Array.isArray(lesson.lesson_solutions)
    ? lesson.lesson_solutions[0]
    : lesson.lesson_solutions;
  const siblings = [
    ...(lesson.courses.chapters.find((chapter) => chapter.id === lesson.chapter_id)?.lessons ?? []),
  ].sort(byPosition);
  return {
    ok: true,
    lesson: {
      id: lesson.id,
      courseId: lesson.course_id,
      courseTitle: lesson.courses.title,
      chapterId: lesson.chapter_id,
      chapters: [...lesson.courses.chapters]
        .sort((a, b) => a.position - b.position)
        .map((chapter) => ({ id: chapter.id, title: chapter.title })),
      title: lesson.title,
      slug: lesson.slug,
      xp: lesson.xp,
      status: lesson.status,
      instructionsMd: lesson.instructions_md,
      hints: lesson.hints,
      titleAr: lesson.title_ar,
      instructionsMdAr: lesson.instructions_md_ar,
      hintsAr: lesson.hints_ar,
      starterCode: lesson.starter_code,
      solutionCode: stored?.solution_code ?? "",
      wrongAnswers: stored?.wrong_answers ?? [],
      testCases: tests.value,
      loadedAt: lesson.updated_at,
      validatedAt: currentValidation(lesson.validated_at, lesson.gradable_changed_at),
      completions: countRows.data.find((count) => count.lesson_id === lesson.id)?.completions ?? 0,
      place: {
        index: Math.max(
          0,
          siblings.findIndex((sibling) => sibling.id === lesson.id),
        ),
        count: siblings.length,
      },
    },
  };
}

export async function lessonForEditor(db: SessionClient, id: string): Promise<EditorLessonResult> {
  const [lesson, counts] = await Promise.all([
    db
      .from("lessons")
      .select(
        "id, course_id, chapter_id, title, slug, xp, status, instructions_md, hints, title_ar, instructions_md_ar, hints_ar, starter_code, tests, updated_at, validated_at, gradable_changed_at, lesson_solutions(solution_code, wrong_answers), courses(title, chapters(id, title, position, lessons(id, position)))",
      )
      .eq("id", id)
      .maybeSingle(),
    // Admin only inside the function (02-architecture.md, its table of functions).
    db.rpc("lesson_completion_counts"),
  ]);
  if (lesson.error !== null) return { ok: false };
  // A visitor the counts refuse is not an admin; the lesson's own read decides what they see.
  if (counts.error !== null) return lesson.data === null ? editorLesson(null) : { ok: false };
  return editorLesson(lesson.data, counts.data);
}
