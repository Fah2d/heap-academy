import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { publishedCourse, publishedLesson } from "@/content";
import { instructionsDescription, renderMarkdown } from "@/content/markdown";
import { parseLessonId } from "@/domain/ids";
import { lessonNeighbours, type LessonPlace, lessonPlace } from "@/domain/workspace/neighbours";
import { parseTestCases } from "@/grader/test-case";
import { SITE_LINKS } from "@/features/shell";
import { type LearnerLesson, learnPath, LessonContent, Workspace } from "@/features/workspace";
import { requestNonce } from "@/infrastructure/http/nonce";
import { localizedPath } from "@/messages/routing";
import { Notice, textLanguage } from "@/ui";
import { coursePath } from "../paths";
import { alternates, publicPageMetadata } from "../server/metadata";

type Params = Promise<{ course: string; lesson: string }>;

type Loaded = {
  lesson: LearnerLesson;
  instructionsMarkdown: string;
  /** The language the lesson's texts are in, and whether the page's language has them. */
  lang: "en" | "ar";
  hasTranslation: boolean;
  courseLang: "en" | "ar";
  /** The lesson's chapter and its place there, for the lesson bar. */
  chapter: { title: string; lang: "en" | "ar" };
  place: LessonPlace;
  /** Every lesson of the course, in order, for the learner's progress. */
  courseLessons: { id: string; slug: string }[];
} | null;

type Read = { ok: true; value: Loaded } | { ok: false; error: string };

/**
 * One published lesson and its course's order, read with no session through
 * `src/content` (CLAUDE.md rule 9); `null` when either is not published. The
 * test cases are parsed with the grader's schema before anything uses them.
 *
 * A read that failed, stored test cases that do not parse, or a course whose
 * order does not hold the lesson is a failure the page throws, so the request
 * ends on the shared error page with status 500, as the catalog's pages do
 * (WP-5.1, approved by the owner on 2026-11-24). It is returned, not thrown,
 * so the header's bar can fall back to the site's bar instead. React's cache lasts one request, so the page and
 * its metadata share one read. The request is awaited first, so the build
 * never reads the database.
 */
const readLesson = cache(async (courseSlug: string, lessonSlug: string): Promise<Read> => {
  await connection();
  const locale = await getLocale();
  // The course is read only once the lesson is known to be published, so an
  // address no lesson can have makes no query at all (T-25).
  const lessonRead = await publishedLesson(courseSlug, lessonSlug, locale);
  if (!lessonRead.ok)
    return { ok: false, error: "workspace: a published lesson could not be read" };
  const lesson = lessonRead.value;
  if (lesson === null) return { ok: true, value: null };
  const courseRead = await publishedCourse(courseSlug, locale);
  if (!courseRead.ok)
    return { ok: false, error: "workspace: a published course could not be read" };
  const course = courseRead.value;
  if (course === null) return { ok: true, value: null };
  const neighbours = lessonNeighbours(course.chapters, lesson.slug);
  const place = lessonPlace(course.chapters, lesson.slug);
  const chapter = place === undefined ? undefined : course.chapters[place.chapterIndex];
  if (neighbours === undefined || place === undefined || chapter === undefined) {
    return { ok: false, error: "workspace: the course's order does not hold the lesson" };
  }
  const id = parseLessonId(lesson.id);
  if (id === undefined)
    return { ok: false, error: "workspace: a published lesson's ID is not a UUID" };
  const tests = parseTestCases(lesson.tests);
  if (!tests.ok) {
    return { ok: false, error: "workspace: a published lesson's test cases do not parse" };
  }
  const courseLessons = course.chapters.flatMap((each) =>
    each.lessons.map(({ id: lessonId, slug }) => ({ id: lessonId, slug })),
  );
  return {
    ok: true,
    value: {
      instructionsMarkdown: lesson.instructionsMarkdown,
      lang: lesson.lang,
      hasTranslation: lesson.hasTranslation,
      courseLang: lesson.course.lang,
      chapter: { title: chapter.title, lang: chapter.lang },
      place,
      courseLessons,
      lesson: {
        id,
        xp: lesson.xp,
        course: lesson.course,
        slug: lesson.slug,
        title: lesson.title,
        starterCode: lesson.starterCode,
        hints: lesson.hints.map(({ text }) => text),
        tests: tests.value,
        languages: {
          hints: lesson.hints.map(({ lang }) => lang),
          tests: lesson.testLanguages,
        },
        neighbours,
        // The same order decides what follows a pass
        // (docs/spec/14-launch-gaps-plan.md section 2.2).
        courseLessons,
      },
    },
  };
});

export async function loadLesson(courseSlug: string, lessonSlug: string): Promise<Loaded> {
  const read = await readLesson(courseSlug, lessonSlug);
  if (!read.ok) throw new Error(read.error);
  return read.value;
}

/**
 * The workspace's compact bar (docs/spec/10-redesign-plan.md section 3): the
 * breadcrumb to the course and the lesson's chapter and place, the lesson's
 * title, and the course's lessons for the learner's progress, from the same
 * read as the page, or null where the page shows something else. A failed
 * read is the page's to report: it throws there and ends on the error page,
 * and the header shows the site's bar. The bar never throws: its slot has no
 * error boundary, so a throw here would replace the whole document with the
 * global error page.
 */
export async function lessonBar(params: Params): Promise<LessonBarData | null> {
  const { course, lesson } = await params;
  const read = await readLesson(course, lesson);
  if (!read.ok || read.value === null) return null;
  const { lesson: loaded, lang, courseLang, chapter, place, courseLessons } = read.value;
  const [t, locale] = await Promise.all([getTranslations("workspace"), getLocale()]);
  return {
    breadcrumbLabel: t("breadcrumbLabel"),
    course: {
      href: localizedPath(locale, coursePath(loaded.course.slug)),
      title: loaded.course.title,
      language: textLanguage(courseLang, locale),
    },
    chapter: { title: chapter.title, language: textLanguage(chapter.lang, locale) },
    place: t("lessonPlace", { lesson: place.lessonIndex + 1, total: place.lessonCount }),
    title: loaded.title,
    titleLanguage: textLanguage(lang, locale),
    lessons: courseLessons,
  };
}

/**
 * Whether the address shows the workspace, from the same read as the page:
 * false where it shows the not-found or error page. The lesson's footer slot
 * asks it (docs/spec/13-lesson-declutter-plan.md section 2.7). Like the bar,
 * it never throws.
 */
export async function lessonShown(params: Params): Promise<boolean> {
  const { course, lesson } = await params;
  const read = await readLesson(course, lesson);
  return read.ok && read.value !== null;
}

/** What the lesson bar shows (`LessonBar` in the shell, with `LessonBarProgress`). */
export type LessonBarData = {
  breadcrumbLabel: string;
  course: { href: string; title: string; language: ReturnType<typeof textLanguage> };
  chapter: { title: string; language: ReturnType<typeof textLanguage> };
  place: string;
  title: string;
  titleLanguage: ReturnType<typeof textLanguage>;
  lessons: { id: string; slug: string }[];
};

export async function lessonMetadata(params: Params): Promise<Metadata> {
  const { course, lesson } = await params;
  const loaded = await loadLesson(course, lesson);
  const t = await getTranslations();
  if (loaded === null) return { title: t("system.notFound.title"), robots: { index: false } };
  const names = { lesson: loaded.lesson.title, course: loaded.lesson.course.title };
  // The lesson's own words, in the language the page shows its instructions
  // in (docs/spec/14-launch-gaps-plan.md section 1.5).
  return publicPageMetadata({
    title: t("workspace.metaTitle", names),
    description:
      instructionsDescription(loaded.instructionsMarkdown) ?? t("workspace.metaDescription", names),
    alternates: await alternates(learnPath(loaded.lesson.course.slug, loaded.lesson.slug)),
  });
}

/**
 * `/learn/[course]/[lesson]` (docs/spec/03-experience.md section 6): the
 * workspace. An address that names no published lesson gets the standard
 * not-found page. The page reads on the server, so it lives here with the
 * other public pages: the workspace feature's index is also imported by the
 * admin's client components and may export nothing that runs only on the
 * server.
 */
export async function LessonPage({ params }: { params: Params }) {
  const { course, lesson } = await params;
  const loaded = await loadLesson(course, lesson);
  if (loaded === null) notFound();
  const [t, locale] = await Promise.all([getTranslations("workspace"), getLocale()]);
  // A lesson with no Arabic is shown in English on an Arabic page, with one
  // line that says so, and its English runs left to right in its own block
  // (docs/spec/10-redesign-plan.md section 4.2).
  return (
    <Workspace
      lesson={loaded.lesson}
      nonce={await requestNonce()}
      community={SITE_LINKS.community ?? undefined}
      instructions={
        <>
          {!loaded.hasTranslation && (
            <Notice kind="information" kindLabel={t("information")}>
              {t("untranslated")}
            </Notice>
          )}
          <div {...textLanguage(loaded.lang, locale)}>
            <LessonContent document={renderMarkdown(loaded.instructionsMarkdown)} />
          </div>
        </>
      }
    />
  );
}
