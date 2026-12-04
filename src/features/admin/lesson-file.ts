import { z } from "@/domain/schema";
import { LESSON_LIMITS, lessonDraft } from "@/domain/admin/lesson-details";
import { CHECK_TEST_LIMIT, parseTestCases, type TestCase } from "@/grader/test-case";

// The export and import format of docs/spec/04-content-system.md section 8
// (FR-ADM-12). A lesson is one JSON object; a course wraps its fields and its
// chapters, each with its lessons in the same shape, so one lesson can be cut
// out of a course file and imported. The dashboard parses an imported file
// with this module to name the field that is wrong, and the server action
// parses it again. Test cases go through the grader's one parser.
//
// Version 2 (docs/spec/10-redesign-plan.md section 4.2) adds every Arabic
// field, and a course's track and level. An export writes version 2, with
// null for Arabic that was not written; an import reads version 1 or 2, and
// a version 1 lesson reads as one with no Arabic.

export const LESSON_FILE_FORMAT = "heap-academy.lesson";
export const COURSE_FILE_FORMAT = "heap-academy.course";
export const FILE_VERSION = 2 as const;

/** A file larger than this is refused before it is read. A full lesson is far smaller. */
export const LESSON_FILE_MAX_BYTES = 1024 * 1024;

/**
 * The most an import may send, as the action wrapper measures it: the UTF-8
 * bytes of the input as JSON. Under the 1 MB body Next.js accepts for a
 * server action, and above a full lesson of plain text.
 */
export const LESSON_IMPORT_MAX_BYTES = 700 * 1024;

/** The bytes of an input as the action wrapper counts them. */
export function jsonByteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).length;
}

/** A field name from the file is shown cut to this many characters. */
const FIELD_NAME_LIMIT = 60;

export type LessonFile = {
  format: typeof LESSON_FILE_FORMAT;
  version: typeof FILE_VERSION;
  title: string;
  title_ar: string | null;
  slug: string;
  xp: number;
  instructions_md: string;
  instructions_md_ar: string | null;
  hints: string[];
  /** Place by place beside `hints`; an empty item stands for the English hint. */
  hints_ar: string[] | null;
  starter_code: string;
  solution_code: string;
  wrong_answers: { label: string; code: string }[];
  tests: TestCase[];
};

export type CourseFile = {
  format: typeof COURSE_FILE_FORMAT;
  version: typeof FILE_VERSION;
  title: string;
  title_ar: string | null;
  slug: string;
  summary: string;
  summary_ar: string | null;
  outcomes: string[];
  outcomes_ar: string[] | null;
  track: string;
  level: string;
  chapters: {
    title: string;
    title_ar: string | null;
    summary: string;
    summary_ar: string | null;
    lessons: LessonFile[];
  }[];
};

/** A lesson as it is stored, which is what an export writes. */
export type ExportedLesson = {
  title: string;
  titleAr: string | null;
  slug: string;
  xp: number;
  instructionsMd: string;
  instructionsMdAr: string | null;
  hints: readonly string[];
  hintsAr: readonly string[] | null;
  starterCode: string;
  solutionCode: string;
  wrongAnswers: readonly { label: string; code: string }[];
  testCases: readonly TestCase[];
};

export function lessonFile(lesson: ExportedLesson): LessonFile {
  return {
    format: LESSON_FILE_FORMAT,
    version: FILE_VERSION,
    title: lesson.title,
    title_ar: lesson.titleAr,
    slug: lesson.slug,
    xp: lesson.xp,
    instructions_md: lesson.instructionsMd,
    instructions_md_ar: lesson.instructionsMdAr,
    hints: [...lesson.hints],
    hints_ar: lesson.hintsAr === null ? null : [...lesson.hintsAr],
    starter_code: lesson.starterCode,
    solution_code: lesson.solutionCode,
    wrong_answers: lesson.wrongAnswers.map(({ label, code }) => ({ label, code })),
    tests: lesson.testCases.map((test) => ({ ...test })),
  };
}

export function courseFile(course: {
  title: string;
  titleAr: string | null;
  slug: string;
  summary: string;
  summaryAr: string | null;
  outcomes: readonly string[];
  outcomesAr: readonly string[] | null;
  track: string;
  level: string;
  chapters: readonly {
    title: string;
    titleAr: string | null;
    summary: string;
    summaryAr: string | null;
    lessons: readonly ExportedLesson[];
  }[];
}): CourseFile {
  return {
    format: COURSE_FILE_FORMAT,
    version: FILE_VERSION,
    title: course.title,
    title_ar: course.titleAr,
    slug: course.slug,
    summary: course.summary,
    summary_ar: course.summaryAr,
    outcomes: [...course.outcomes],
    outcomes_ar: course.outcomesAr === null ? null : [...course.outcomesAr],
    track: course.track,
    level: course.level,
    chapters: course.chapters.map((chapter) => ({
      title: chapter.title,
      title_ar: chapter.titleAr,
      summary: chapter.summary,
      summary_ar: chapter.summaryAr,
      lessons: chapter.lessons.map(lessonFile),
    })),
  };
}

/** The file's text: indented, so it reads and compares well in a text editor. */
export function fileText(file: LessonFile | CourseFile): string {
  return `${JSON.stringify(file, null, 2)}\n`;
}

export function courseFileName(slug: string): string {
  return `${slug}.json`;
}

/** A lesson's file: its address, marked so it is not taken for a course. */
export function lessonFileName(slug: string): string {
  return `${slug}.lesson.json`;
}

const draft = lessonDraft.shape;
const englishFields = {
  format: z.literal(LESSON_FILE_FORMAT),
  title: draft.title,
  slug: draft.slug,
  xp: draft.xp,
  instructions_md: draft.instructionsMd,
  hints: draft.hints,
  starter_code: draft.starterCode,
  solution_code: draft.solutionCode,
  wrong_answers: draft.wrongAnswers,
  tests: z.array(z.unknown()).max(CHECK_TEST_LIMIT),
};
const lessonShapeV1 = z.strictObject({ ...englishFields, version: z.literal(1) });
// The database's limits for the Arabic columns (migration
// 20261204010000_arabic_content.sql): null when not written, never empty.
const lessonShapeV2 = z.strictObject({
  ...englishFields,
  version: z.literal(FILE_VERSION),
  title_ar: draft.title.nullable(),
  instructions_md_ar: z.string().min(1).max(LESSON_LIMITS.instructions).nullable(),
  hints_ar: z.array(z.string().max(LESSON_LIMITS.hint)).max(LESSON_LIMITS.hints).nullable(),
});

/** Version 1 files have no Arabic; any other version is read, and refused, as version 2. */
function parseShape(value: unknown) {
  const isV1 =
    typeof value === "object" && value !== null && "version" in value && value.version === 1;
  if (!isV1) return lessonShapeV2.safeParse(value);
  const parsed = lessonShapeV1.safeParse(value);
  if (!parsed.success) return parsed;
  return {
    success: true as const,
    data: {
      ...parsed.data,
      version: FILE_VERSION,
      title_ar: null,
      instructions_md_ar: null,
      hints_ar: null,
    },
  };
}

export type LessonFileResult =
  | { ok: true; lesson: LessonFile }
  | { ok: false; problem: "not_json" }
  /** `field` is where the file is wrong, as a path into it: `tests[0].expected`. */
  | { ok: false; problem: "invalid_field"; field: string };

function fieldPath(path: readonly PropertyKey[]): string {
  const name = path
    .map((key, index) =>
      typeof key === "number" ? `[${String(key)}]` : `${index === 0 ? "" : "."}${String(key)}`,
    )
    .join("");
  // An unknown key comes from the file and may be any length.
  const characters = [...name];
  return characters.length <= FIELD_NAME_LIMIT
    ? name
    : `${characters.slice(0, FIELD_NAME_LIMIT).join("")}…`;
}

/** Parses a lesson file that is already JSON, naming the first field that is wrong. */
export function parseLessonFile(value: unknown): LessonFileResult {
  const parsed = parseShape(value);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue === undefined) return { ok: false, problem: "invalid_field", field: "format" };
    const path = [...issue.path];
    // A key the format does not have is named itself.
    if (issue.code === "unrecognized_keys" && issue.keys[0] !== undefined) path.push(issue.keys[0]);
    // A value that is not an object at all is wrong from its first field.
    return {
      ok: false,
      problem: "invalid_field",
      field: path.length === 0 ? "format" : fieldPath(path),
    };
  }
  const { tests, ...fields } = parsed.data;
  // The file's own key order, so an export reads back equal key for key.
  const rest = {
    format: fields.format,
    version: fields.version,
    title: fields.title,
    title_ar: fields.title_ar,
    slug: fields.slug,
    xp: fields.xp,
    instructions_md: fields.instructions_md,
    instructions_md_ar: fields.instructions_md_ar,
    hints: fields.hints,
    hints_ar: fields.hints_ar,
    starter_code: fields.starter_code,
    solution_code: fields.solution_code,
    wrong_answers: fields.wrong_answers,
  };
  if (tests.length === 0) return { ok: true, lesson: { ...rest, tests: [] } };
  const cases = parseTestCases(tests);
  if (!cases.ok) {
    const { index, field } = cases.error;
    const at = index === undefined ? "tests" : `tests[${String(index)}]`;
    return {
      ok: false,
      problem: "invalid_field",
      field: field === "testCase" ? at : `${at}.${field}`,
    };
  }
  return { ok: true, lesson: { ...rest, tests: cases.value } };
}

/** Parses the text of a lesson file. */
export function parseLessonFileText(text: string): LessonFileResult {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, problem: "not_json" };
  }
  return parseLessonFile(value);
}
