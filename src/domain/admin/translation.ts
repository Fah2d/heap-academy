import { z } from "../schema";

// Arabic beside English in the editors (docs/spec/10-redesign-plan.md
// sections 4.2 and 5.1; NFR-I18N-04). The rules src/content applies when it
// reads, stated once more for the writer, so the editor shows the same
// "missing" the learner would meet.

/**
 * Optional Arabic text: trimmed, and null when nothing is left, because the
 * database stores "not written" as null and refuses an empty text.
 */
export const optionalText = (max: number) =>
  z
    .string()
    .max(max * 4)
    .transform((value) => value.trim())
    .pipe(z.string().max(max))
    .transform((value) => (value === "" ? null : value))
    .nullable();

/**
 * Arabic instructions: kept as written, because Markdown's whitespace is
 * meaningful, and null when only whitespace is there.
 */
export const optionalMarkdown = (max: number) =>
  z
    .string()
    .max(max)
    .transform((value) => (value.trim() === "" ? null : value))
    .nullable();

/** A lesson is in Arabic when its title and instructions both are (section 4.2). */
export function hasLessonTranslation(lesson: {
  titleAr: string | null;
  instructionsMdAr: string | null;
}): boolean {
  return (lesson.titleAr ?? "").trim() !== "" && (lesson.instructionsMdAr ?? "").trim() !== "";
}

/** A course card is in Arabic when its title and summary both are (WP-10.3 decision 1). */
export function hasCourseTranslation(course: {
  titleAr: string | null;
  summaryAr: string | null;
}): boolean {
  return (course.titleAr ?? "").trim() !== "" && (course.summaryAr ?? "").trim() !== "";
}

/**
 * The places of Arabic lines whose English line is empty. Hints and
 * outcomes are matched by place, and an empty English line is dropped on
 * save, so an Arabic line there would have nothing to stand beside.
 */
export function orphanLines(english: readonly string[], arabic: readonly string[]): number[] {
  return arabic.flatMap((line, index) =>
    line.trim() !== "" && (english[index] ?? "").trim() === "" ? [index] : [],
  );
}

/**
 * The Arabic list as stored, beside the English list as saved: the English
 * form's empty lines are dropped with their Arabic, an empty Arabic item
 * means "show the English item at this place" (WP-10.3 decision 3), empty
 * items at the end are left off, and a list with no Arabic is null.
 */
export function alignedLines(
  english: readonly string[],
  arabic: readonly string[],
): string[] | null {
  const kept = english.flatMap((line, index) =>
    line.trim() === "" ? [] : [(arabic[index] ?? "").trim()],
  );
  while (kept.length > 0 && kept[kept.length - 1] === "") kept.pop();
  return kept.length === 0 ? null : kept;
}

/** The form's lines for a stored Arabic list, beside the saved English items. */
export function arabicLines(stored: readonly string[] | null, count: number): string[] {
  return Array.from({ length: count }, (_, index) => stored?.[index] ?? "");
}
