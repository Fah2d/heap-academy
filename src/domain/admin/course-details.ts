import { z } from "../schema";
import { alignedLines, optionalText, orphanLines } from "./translation";

// A course's details as the owner writes them (docs/spec/04-content-system.md
// section 1.1; FR-ADM-03). The editor checks them before it sends, to name the
// field that is wrong; the server action parses them again, and the database
// checks the same limits a third time (migration 20261120120100_content_checks.sql).

/** Trimmed text of `min` to `max` characters. Far longer input is refused before trimming. */
export const trimmedText = (min: number, max: number) =>
  z
    .string()
    .max(max * 4)
    .transform((value) => value.trim())
    .pipe(z.string().min(min).max(max));

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const MAX_OUTCOMES = 5;

/**
 * The tracks and levels a course may have (migrations
 * 20261204010000_arabic_content.sql and 20261205100000_announced_courses.sql).
 */
export const TRACKS = ["python", "machine-learning", "java"] as const;
export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export type Track = (typeof TRACKS)[number];
export type Level = (typeof LEVELS)[number];

/**
 * An Arabic outcome list as stored: matched to the English outcomes by
 * place, an empty item meaning "show the English one here", null when none
 * is written.
 */
const translatedOutcomes = z
  .array(
    z
      .string()
      .max(140 * 4)
      .transform((value) => value.trim())
      .pipe(z.string().max(140)),
  )
  .max(MAX_OUTCOMES)
  .nullable();

export const courseDetails = z
  .strictObject({
    title: trimmedText(1, 60),
    slug: z.string().max(60).pipe(z.string().regex(SLUG_PATTERN)),
    summary: trimmedText(1, 140),
    outcomes: z.array(trimmedText(1, 140)).max(MAX_OUTCOMES),
    titleAr: optionalText(60),
    summaryAr: optionalText(140),
    outcomesAr: translatedOutcomes,
    track: z.enum(TRACKS),
    level: z.enum(LEVELS),
    /**
     * Shown on the catalog as a "Soon" card while it is a draft
     * (docs/spec/11-arabic-and-catalog-plan.md section 5.2). The database
     * refuses it on a course that is not a draft.
     */
    announced: z.boolean(),
  })
  // An Arabic outcome stands beside an English one, never past the last.
  .refine((details) => (details.outcomesAr?.length ?? 0) <= details.outcomes.length, {
    path: ["outcomesAr"],
  });

export type CourseDetails = z.infer<typeof courseDetails>;

/**
 * What the editor's fields hold: five outcome lines, any of them empty, and
 * five Arabic lines beside them.
 */
export type CourseFields = {
  title: string;
  slug: string;
  summary: string;
  outcomes: readonly string[];
  titleAr: string;
  summaryAr: string;
  outcomesAr: readonly string[];
  track: Track;
  level: Level;
  announced: boolean;
};

export type CourseField =
  "title" | "slug" | "summary" | "outcome" | "titleAr" | "summaryAr" | "outcomeAr";

export type CheckedDetails =
  | { ok: true; details: CourseDetails }
  | { ok: false; invalid: { field: CourseField; index?: number }[] };

/**
 * The details to send, or every field that is wrong. Empty outcome lines are
 * dropped, so the owner can leave any of the five blank; an Arabic line goes
 * with its English line, and one beside an empty English line is wrong.
 */
export function checkCourseFields(fields: CourseFields): CheckedDetails {
  const outcomes = fields.outcomes.filter((line) => line.trim() !== "");
  const invalid: { field: CourseField; index?: number }[] = [];
  if (!courseDetails.shape.title.safeParse(fields.title).success) invalid.push({ field: "title" });
  if (!courseDetails.shape.slug.safeParse(fields.slug).success) invalid.push({ field: "slug" });
  if (!courseDetails.shape.summary.safeParse(fields.summary).success) {
    invalid.push({ field: "summary" });
  }
  const line = trimmedText(1, 140);
  fields.outcomes.forEach((value, index) => {
    if (value.trim() !== "" && !line.safeParse(value).success) {
      invalid.push({ field: "outcome", index });
    }
  });
  const shape = courseDetails.shape;
  if (!shape.titleAr.safeParse(fields.titleAr).success) invalid.push({ field: "titleAr" });
  if (!shape.summaryAr.safeParse(fields.summaryAr).success) invalid.push({ field: "summaryAr" });
  const orphans = new Set(orphanLines(fields.outcomes, fields.outcomesAr));
  fields.outcomesAr.forEach((value, index) => {
    if (orphans.has(index) || value.trim().length > 140)
      invalid.push({ field: "outcomeAr", index });
  });
  if (invalid.length > 0) return { ok: false, invalid };
  // Only the course's own fields: a caller may hand over a whole course.
  const parsed = courseDetails.safeParse({
    title: fields.title,
    slug: fields.slug,
    summary: fields.summary,
    outcomes,
    titleAr: fields.titleAr,
    summaryAr: fields.summaryAr,
    outcomesAr: alignedLines(fields.outcomes, fields.outcomesAr),
    track: fields.track,
    level: fields.level,
    announced: fields.announced,
  });
  // Only a sixth outcome line is left to refuse; the editor shows five.
  return parsed.success
    ? { ok: true, details: parsed.data }
    : { ok: false, invalid: [{ field: "outcome", index: MAX_OUTCOMES }] };
}
