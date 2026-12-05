import "server-only";
import { unstable_cache } from "next/cache";
import { z } from "zod";
import { SLUG_PATTERN } from "@/domain/admin/course-details";
import {
  createPublicClient,
  publicDatabaseAddress,
  type PublicClient,
} from "@/infrastructure/db/public-client";
import { log } from "@/infrastructure/logging/logger";
import { contentLogRoute } from "@/infrastructure/logging/route";
import {
  CONTENT_LOCALES,
  type ContentLocale,
  chapterLanguage,
  courseLanguage,
  lessonHasArabic,
  type Localized,
  localizedList,
  localizedTests,
  testLanguages,
  type TestLanguages,
} from "./localize";

// Published content for public pages (docs/spec/02-architecture.md sections
// 7.3 and 12; FR-ADM-11). Read with the session-less client, so row level
// security returns only what is published, and kept in the framework's data
// cache under one tag per language. An admin action that changes content
// expires every language's tag (src/content/invalidate.ts); the minute's
// revalidation is the backstop.
//
// Each reader takes the page's language and answers with the texts already
// resolved for it, English where Arabic is not written (section 4.2 of
// docs/spec/10-redesign-plan.md; src/content/localize.ts).

const CONTENT_TAG = "content";

/** The cache tag of one language's answers. */
export function contentTag(locale: ContentLocale): string {
  return `${CONTENT_TAG}:${locale}`;
}

const arabicText = z.string().nullable();
const arabicList = z.array(z.string()).nullable();

/** Seconds a cached answer may be served before it is read again (FR-ADM-11). */
export const CONTENT_REVALIDATE_SECONDS = 60;

const courseRow = z.object({
  slug: z.string(),
  title: z.string(),
  title_ar: arabicText,
  summary: z.string(),
  summary_ar: arabicText,
  track: z.string(),
  level: z.string(),
  status: z.enum(["published", "draft"]),
  announced: z.boolean(),
  chapters: z.array(
    z.object({
      position: z.number().int(),
      lessons: z.array(z.object({ id: z.uuid(), slug: z.string(), position: z.number().int() })),
    }),
  ),
});

export type PublishedCourseSummary = {
  slug: string;
  title: string;
  summary: string;
  /** The language the title and summary are in. */
  lang: ContentLocale;
  track: string;
  level: string;
  /**
   * A draft the owner announced: shown as a "Soon" card with no link, no
   * lessons and no progress (docs/spec/11-arabic-and-catalog-plan.md section
   * 5.2). Nothing inside it is readable.
   */
  soon: boolean;
  lessonCount: number;
  /** Every published lesson in course order, for the learner's progress (FR-CAT-02). */
  lessons: { id: string; slug: string }[];
};

const courseDetail = z.object({
  slug: z.string(),
  title: z.string(),
  title_ar: arabicText,
  summary: z.string(),
  summary_ar: arabicText,
  outcomes: z.array(z.string()),
  outcomes_ar: arabicList,
  track: z.string(),
  level: z.string(),
  chapters: z.array(
    z.object({
      id: z.uuid(),
      title: z.string(),
      title_ar: arabicText,
      summary: z.string(),
      summary_ar: arabicText,
      position: z.number().int(),
      lessons: z.array(
        z.object({
          id: z.uuid(),
          slug: z.string(),
          title: z.string(),
          title_ar: arabicText,
          instructions_md_ar: arabicText,
          xp: z.number().int(),
          position: z.number().int(),
        }),
      ),
    }),
  ),
});

export type PublishedCourse = {
  slug: string;
  title: string;
  summary: string;
  /** The language the title and summary are in. */
  lang: ContentLocale;
  track: string;
  level: string;
  /** Each outcome in Arabic where it is written, in English where it is not. */
  outcomes: Localized[];
  chapters: {
    id: string;
    title: string;
    summary: string;
    lang: ContentLocale;
    lessons: { id: string; slug: string; title: string; lang: ContentLocale; xp: number }[];
  }[];
};

const lessonRow = z.object({
  id: z.uuid(),
  slug: z.string(),
  title: z.string(),
  title_ar: arabicText,
  xp: z.number().int(),
  instructions_md: z.string(),
  instructions_md_ar: arabicText,
  hints: z.array(z.string()),
  hints_ar: arabicList,
  starter_code: z.string(),
  tests: z.array(z.unknown()),
  courses: z.object({
    slug: z.string(),
    title: z.string(),
    title_ar: arabicText,
    summary_ar: arabicText,
  }),
});

/**
 * One published lesson as a learner may read it (02-architecture.md section
 * 7.3): never its solution or wrong answers, which live in an admin-only
 * table. The test cases are left as stored; the workspace parses them with
 * the grader's schema, which `content` may not import.
 */
export type PublishedLesson = {
  id: string;
  slug: string;
  title: string;
  /**
   * The language of the title, instructions, hints and test texts: Arabic on
   * an Arabic page when the lesson has Arabic content. Within an Arabic
   * lesson, a hint or test text not written in Arabic is the English one.
   */
  lang: ContentLocale;
  /** Whether the lesson has content in the page's language. Always true in English. */
  hasTranslation: boolean;
  xp: number;
  instructionsMarkdown: string;
  /** Each hint with its language: in an Arabic lesson, English where no Arabic was written. */
  hints: Localized[];
  starterCode: string;
  tests: unknown[];
  /** The language of each test case's name and hint, by test case ID. */
  testLanguages: Record<string, TestLanguages>;
  course: { slug: string; title: string; lang: ContentLocale };
};

export type ContentResult<Value> = { ok: true; value: Value } | { ok: false };

const byPosition = (a: { position: number }, b: { position: number }) => a.position - b.position;

/**
 * Every published course in the owner's order, with its published lesson
 * count, then every announced course in the owner's order, marked `soon`
 * (docs/spec/11-arabic-and-catalog-plan.md section 5.2). A published course
 * with no published lesson is left out (FR-CAT-04): the publish guard
 * refuses to publish one, but its lessons can be unpublished after it.
 *
 * Row level security returns only published and announced courses; the
 * filter says so again, so a policy that let more through would not put a
 * draft on the catalog.
 */
export async function readPublishedCourses(
  db: PublicClient,
  locale: ContentLocale,
): Promise<PublishedCourseSummary[]> {
  const { data, error } = await db
    .from("courses")
    .select(
      "slug, title, title_ar, summary, summary_ar, track, level, status, announced, chapters(position, lessons(id, slug, position))",
    )
    .or("status.eq.published,and(status.eq.draft,announced.is.true)")
    .order("position")
    .order("title");
  if (error !== null) throw new Error(`published courses: ${error.code}`);
  const rows = z.array(courseRow).parse(data);
  const summary = (row: (typeof rows)[number], soon: boolean): PublishedCourseSummary => {
    const lessons = soon
      ? []
      : [...row.chapters]
          .sort(byPosition)
          .flatMap((chapter) => [...chapter.lessons].sort(byPosition))
          .map(({ id, slug }) => ({ id, slug }));
    const lang = courseLanguage(locale, row);
    return {
      slug: row.slug,
      title: lang === "ar" ? (row.title_ar ?? row.title) : row.title,
      summary: lang === "ar" ? (row.summary_ar ?? row.summary) : row.summary,
      lang,
      track: row.track,
      level: row.level,
      soon,
      lessonCount: lessons.length,
      lessons,
    };
  };
  const published = rows
    .filter((row) => row.status === "published")
    .map((row) => summary(row, false))
    .filter((course) => course.lessonCount > 0);
  const announced = rows
    .filter((row) => row.status === "draft" && row.announced)
    .map((row) => summary(row, true));
  return [...published, ...announced];
}

/**
 * One published course with its chapters and published lessons in order, or
 * null. A chapter with no published lesson is left out, and a course with
 * none at all is null, as it is in the course list (FR-CAT-04).
 */
export async function readPublishedCourse(
  db: PublicClient,
  locale: ContentLocale,
  slug: string,
): Promise<PublishedCourse | null> {
  const { data, error } = await db
    .from("courses")
    .select(
      "slug, title, title_ar, summary, summary_ar, outcomes, outcomes_ar, track, level, chapters(id, title, title_ar, summary, summary_ar, position, lessons(id, slug, title, title_ar, instructions_md_ar, xp, position))",
    )
    .eq("slug", slug)
    // An announced course's row is readable, and it has no page.
    .eq("status", "published")
    .maybeSingle();
  if (error !== null) throw new Error(`published course: ${error.code}`);
  if (data === null) return null;
  const course = courseDetail.parse(data);
  const chapters = [...course.chapters]
    .sort(byPosition)
    .filter((chapter) => chapter.lessons.length > 0)
    .map((chapter) => {
      const lang = chapterLanguage(locale, chapter);
      return {
        id: chapter.id,
        title: lang === "ar" ? (chapter.title_ar ?? chapter.title) : chapter.title,
        summary: lang === "ar" ? (chapter.summary_ar ?? chapter.summary) : chapter.summary,
        lang,
        lessons: [...chapter.lessons].sort(byPosition).map((lesson) => {
          const inArabic = locale === "ar" && lessonHasArabic(lesson);
          return {
            id: lesson.id,
            slug: lesson.slug,
            title: inArabic ? (lesson.title_ar ?? lesson.title) : lesson.title,
            lang: inArabic ? ("ar" as const) : ("en" as const),
            xp: lesson.xp,
          };
        }),
      };
    });
  if (chapters.length === 0) return null;
  const lang = courseLanguage(locale, course);
  return {
    slug: course.slug,
    title: lang === "ar" ? (course.title_ar ?? course.title) : course.title,
    summary: lang === "ar" ? (course.summary_ar ?? course.summary) : course.summary,
    lang,
    track: course.track,
    level: course.level,
    outcomes: localizedList(course.outcomes, course.outcomes_ar, lang === "ar"),
    chapters,
  };
}

/** One published lesson of a published course, or null. */
export async function readPublishedLesson(
  db: PublicClient,
  locale: ContentLocale,
  courseSlug: string,
  lessonSlug: string,
): Promise<PublishedLesson | null> {
  const { data, error } = await db
    .from("lessons")
    .select(
      "id, slug, title, title_ar, xp, instructions_md, instructions_md_ar, hints, hints_ar, starter_code, tests, courses!inner(slug, title, title_ar, summary_ar)",
    )
    .eq("slug", lessonSlug)
    .eq("courses.slug", courseSlug)
    .eq("courses.status", "published")
    .maybeSingle();
  if (error !== null) throw new Error(`published lesson: ${error.code}`);
  if (data === null) return null;
  const row = lessonRow.parse(data);
  const hasArabic = lessonHasArabic(row);
  const inArabic = locale === "ar" && hasArabic;
  const courseLang = courseLanguage(locale, row.courses);
  return {
    id: row.id,
    slug: row.slug,
    title: inArabic ? (row.title_ar ?? row.title) : row.title,
    lang: inArabic ? "ar" : "en",
    hasTranslation: locale === "en" || hasArabic,
    xp: row.xp,
    instructionsMarkdown: inArabic
      ? (row.instructions_md_ar ?? row.instructions_md)
      : row.instructions_md,
    hints: localizedList(row.hints, row.hints_ar, inArabic),
    starterCode: row.starter_code,
    tests: localizedTests(row.tests, inArabic),
    testLanguages: testLanguages(row.tests, inArabic),
    course: {
      slug: row.courses.slug,
      title: courseLang === "ar" ? (row.courses.title_ar ?? row.courses.title) : row.courses.title,
      lang: courseLang,
    },
  };
}

// Every cached reader is made here. The database's address is read once per
// call, put first in the cache arguments, so it is part of every cache key,
// and the same value builds the client. The cache is kept on disk
// (.next/cache) and shared by every server of one build, and an answer read
// from one database must never answer for another. Every reader shares the
// one callback below, whose source is part of the framework's key, so its key
// part alone keeps it apart from the others and may be used only once.
const readerKeyParts = new Set<string>();

export function cachedReader<Args extends unknown[], Value>(
  keyPart: string,
  read: (db: PublicClient, ...args: Args) => Promise<Value>,
  // Required, so no reader is cached under a tag that nothing expires.
  tags: readonly [string, ...string[]],
): (...args: Args) => Promise<Value> {
  if (readerKeyParts.has(keyPart)) throw new Error(`content cache: key part ${keyPart} is taken`);
  readerKeyParts.add(keyPart);
  const cached = unstable_cache(
    (database: string, ...args: Args) => read(createPublicClient(database), ...args),
    [keyPart],
    { tags: [...tags], revalidate: CONTENT_REVALIDATE_SECONDS },
  );
  return (...args: Args) => cached(publicDatabaseAddress(), ...args);
}

/**
 * One cached reader per language, each under its language's tag and with
 * the language in its key part, so an English answer never serves an Arabic
 * page.
 */
function localeReaders<Args extends unknown[], Value>(
  keyPart: string,
  read: (db: PublicClient, locale: ContentLocale, ...args: Args) => Promise<Value>,
): Record<ContentLocale, (...args: Args) => Promise<Value>> {
  const make = (locale: ContentLocale) =>
    cachedReader(
      `${keyPart}-${locale}`,
      (db: PublicClient, ...args: Args) => read(db, locale, ...args),
      [contentTag(locale)],
    );
  return { en: make("en"), ar: make("ar") };
}

// A key part names the shape of its answer as well as the query: when an
// answer's shape changes, its key part takes the next number, so an answer
// cached by an earlier build is never read as the new shape. Version 2: lesson
// IDs on a course summary, and each lesson's ID and XP on a course (WP-5.4).
// Version 3: texts resolved by language, with their language, and a course's
// track and level (WP-10.3). Version 4 of the course list: announced courses,
// with `soon` (WP-11.4).
const cachedCourses = localeReaders("published-courses-4", readPublishedCourses);

const cachedCourse = localeReaders("published-course-3", readPublishedCourse);

const cachedLesson = localeReaders("published-lesson-3", readPublishedLesson);

/** Every language's tag, which an admin's change expires. */
export const CONTENT_TAGS: readonly string[] = CONTENT_LOCALES.map(contentTag);

// A failed read throws inside the cache, so it is never kept; the page gets
// a failure it can show honestly, and the server logs it (02-architecture.md
// section 13: no silent catch).
async function settle<Value>(
  query: "published-courses" | "published-course" | "published-lesson",
  read: () => Promise<Value>,
): Promise<ContentResult<Value>> {
  try {
    return { ok: true, value: await read() };
  } catch {
    log({
      level: "error",
      requestId: "none",
      route: contentLogRoute(query),
      outcome: "content-read-failed",
    });
    return { ok: false };
  }
}

/** The longest course or lesson address (docs/spec/04-content-system.md section 1.1). */
const MAX_SLUG = 60;

const isSlug = (slug: string) => slug.length <= MAX_SLUG && SLUG_PATTERN.test(slug);

export function publishedCourses(
  locale: ContentLocale,
): Promise<ContentResult<PublishedCourseSummary[]>> {
  return settle("published-courses", () => cachedCourses[locale]());
}

/**
 * One published course by its address. An address that no course can have
 * is answered at once, and a well-formed one that is not a published course
 * in the cached course list, such as an announced course's, is answered from
 * that list, so it costs no course query and no cache entry (T-14, T-25).
 */
export async function publishedCourse(
  slug: string,
  locale: ContentLocale,
): Promise<ContentResult<PublishedCourse | null>> {
  if (!isSlug(slug)) return { ok: true, value: null };
  const listed = await publishedCourses(locale);
  if (!listed.ok) return listed;
  if (!listed.value.some((course) => course.slug === slug && !course.soon)) {
    return { ok: true, value: null };
  }
  return settle("published-course", () => cachedCourse[locale](slug));
}

/**
 * One published lesson by its course's address and its own. An address that
 * no lesson can have is answered at once, with no query and no cache entry.
 */
export function publishedLesson(
  courseSlug: string,
  lessonSlug: string,
  locale: ContentLocale,
): Promise<ContentResult<PublishedLesson | null>> {
  if (!isSlug(courseSlug) || !isSlug(lessonSlug)) {
    return Promise.resolve({ ok: true, value: null });
  }
  return settle("published-lesson", () => cachedLesson[locale](courseSlug, lessonSlug));
}
