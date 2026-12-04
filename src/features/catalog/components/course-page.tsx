import { useLocale, useTranslations } from "next-intl";
import { notFound } from "next/navigation";
import type { PublishedCourse } from "@/content";
import { localizedPath } from "@/messages/routing";
import { Link, textLanguage } from "@/ui";
import { catalogCourse } from "../server/reads";
import { lessonPath } from "../paths";
import { CatalogPage } from "./catalog-page";
import {
  CourseAction,
  CourseCount,
  CourseProgress,
  LessonMark,
  LessonRow,
} from "./course-progress";

/**
 * `/courses/[course]` (docs/spec/03-experience.md section 5.3; FR-CRS-01):
 * the course's summary, its outcomes when the owner wrote them, the action
 * that begins, continues or reviews it (FR-CAT-02), and every chapter in
 * order with its lessons, each with its XP and state (FR-CRS-02). A course
 * that is not published, or has no published lesson, is not found (FR-CAT-04).
 */
export async function CoursePage({ params }: { params: Promise<{ course: string }> }) {
  const { course: slug } = await params;
  const course = await catalogCourse(slug);
  if (course === null) notFound();
  return <CourseView course={course} />;
}

export function CourseView({ course }: { course: PublishedCourse }) {
  const t = useTranslations("catalog.coursePage");
  const locale = useLocale();
  const lessons = course.chapters.flatMap((chapter) => chapter.lessons);
  const outcomes = course.outcomes.filter((outcome) => outcome.text.trim() !== "");
  // Where each chapter's first lesson sits in the whole course: a lesson's
  // mark is looked up by its place in the course.
  const firstPlace = course.chapters.map((_, chapterIndex) =>
    course.chapters
      .slice(0, chapterIndex)
      .reduce((sum, chapter) => sum + chapter.lessons.length, 0),
  );
  return (
    <CatalogPage>
      <CourseProgress lessons={lessons}>
        <header className="flex max-inline-prose flex-col items-start gap-3">
          {/* The header's width limit has no visible edge, so an English title
              and summary on an Arabic page stay on the page's start side,
              beside the action, as items-start places them. */}
          <h1
            className="text-xl font-semibold text-balance text-text"
            {...textLanguage(course.lang, locale)}
          >
            {course.title}
          </h1>
          <p className="text-prose text-text" {...textLanguage(course.lang, locale)}>
            {course.summary}
          </p>
          {/* The course's size and the learner's progress read as one block. */}
          <div className="flex flex-col gap-1">
            <p className="text-xs text-text-muted tabular-nums">
              {t("size", { lessons: lessons.length, chapters: course.chapters.length })}
            </p>
            <CourseCount />
          </div>
          <CourseAction course={course.slug} />
        </header>
        {outcomes.length > 0 && (
          <section
            aria-labelledby="course-outcomes"
            className="flex max-inline-prose flex-col gap-4"
          >
            <h2 id="course-outcomes" className="text-lg font-semibold text-text">
              {t("outcomesHeading")}
            </h2>
            <ul
              aria-labelledby="course-outcomes"
              className="flex list-disc flex-col gap-1 ps-5 text-base text-text marker:text-text-muted"
            >
              {outcomes.map((outcome, index) => (
                // The language goes on the text, not the item, so an English
                // outcome in an Arabic list keeps its marker on the list's side.
                <li key={index}>
                  <span {...textLanguage(outcome.lang, locale)}>{outcome.text}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
        <section aria-labelledby="course-chapters" className="flex flex-col gap-4">
          <h2 id="course-chapters" className="text-lg font-semibold text-text">
            {t("chaptersHeading")}
          </h2>
          <ol aria-labelledby="course-chapters" className="flex flex-col gap-4">
            {course.chapters.map((chapter, chapterIndex) => {
              const headingId = `chapter-${chapter.id}`;
              return (
                <li
                  key={chapter.id}
                  className="flex flex-col gap-3 rounded-panel border border-border bg-surface p-4 md:p-5"
                >
                  <h3
                    id={headingId}
                    className="flex flex-col gap-1 text-base font-semibold text-text"
                  >
                    <span className="font-mono text-sm font-normal text-text-muted">
                      {t("chapterNumber", { chapter: chapterIndex + 1 })}
                    </span>{" "}
                    <span {...textLanguage(chapter.lang, locale)}>{chapter.title}</span>
                  </h3>
                  {chapter.summary !== "" && (
                    <p
                      className="me-auto max-inline-prose text-base text-text-muted"
                      {...textLanguage(chapter.lang, locale)}
                    >
                      {chapter.summary}
                    </p>
                  )}
                  <ol
                    aria-label={t("chapterLessonsLabel", { title: chapter.title })}
                    className="flex flex-col"
                  >
                    {chapter.lessons.map((lesson, lessonIndex) => {
                      const index = (firstPlace[chapterIndex] ?? 0) + lessonIndex;
                      return (
                        <LessonRow key={lesson.slug} index={index}>
                          <span className="shrink-0 font-mono text-sm text-text-muted tabular-nums">
                            {t("lessonNumber", {
                              chapter: chapterIndex + 1,
                              lesson: lessonIndex + 1,
                            })}
                          </span>{" "}
                          <span className="min-w-0 grow basis-1/2 break-words">
                            <Link
                              href={localizedPath(locale, lessonPath(course.slug, lesson.slug))}
                              variant="standalone"
                            >
                              <span {...textLanguage(lesson.lang, locale)}>{lesson.title}</span>
                            </Link>
                          </span>{" "}
                          <span className="ms-auto flex shrink-0 items-center gap-4">
                            <span className="text-sm text-text-muted tabular-nums">
                              {t("lessonXp", { xp: lesson.xp })}
                            </span>
                            <LessonMark index={index} />
                          </span>
                        </LessonRow>
                      );
                    })}
                  </ol>
                </li>
              );
            })}
          </ol>
        </section>
      </CourseProgress>
    </CatalogPage>
  );
}
