"use client";

import type { PublishedCourseSummary } from "@/content";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { courseStanding } from "@/domain/course-progress";
import { useDeviceCompletions } from "@/features/progress";
import { localizedPath } from "@/messages/routing";
import { Badge, Card, type CardTrack, Link, Pill, ProgressBar, textLanguage } from "@/ui";
import { coursePath, lessonPath } from "../paths";

const CARD_TRACKS: readonly CardTrack[] = ["python", "machine-learning", "java"];
const LEVELS = ["beginner", "intermediate", "advanced"] as const;
type Level = (typeof LEVELS)[number];

const cardTrack = (track: string): CardTrack | undefined =>
  CARD_TRACKS.find((known) => known === track);
const courseLevel = (level: string): Level | undefined => LEVELS.find((known) => known === level);

export type CourseCardsProps = {
  courses: PublishedCourseSummary[];
  /** The id of the heading that names the list. */
  labelledBy: string;
  /** The level of each course title: below the heading that names the list. */
  titleLevel: 2 | 3;
  /** Offer one filter per track when the courses have more than one (the course list). */
  filter?: boolean;
};

/**
 * The published courses as cards in a grid (docs/spec/10-redesign-plan.md
 * section 3; FR-LND-02, FR-CAT-01, FR-CAT-02): the track's fade and mark,
 * the level, the title leading into the course, the summary, the real count
 * of published lessons, the learner's progress once the device has answered,
 * and one action that begins, continues or reviews the course. Then the
 * courses the owner announced, as soon cards
 * (docs/spec/11-arabic-and-catalog-plan.md section 5.2). The home page and
 * the course list share it. With no published course, one sentence says so
 * (FR-CAT-04).
 */
export function CourseCards({ courses, labelledBy, titleLevel, filter = false }: CourseCardsProps) {
  const t = useTranslations("catalog");
  // A track has a filter only when it has a published course (section 5.2).
  const tracks = [...new Set(courses.filter((c) => !c.soon).map((course) => course.track))];
  const [shown, setShown] = useState<string | undefined>(undefined);
  const published = courses.some((course) => !course.soon);
  if (courses.length === 0) {
    return <p className="max-inline-prose text-base text-text-muted">{t("courseList.empty")}</p>;
  }
  const visible = shown === undefined ? courses : courses.filter((c) => c.track === shown);
  return (
    <>
      {/* Only announced courses: none can be opened yet, and the cards say
          what is coming. */}
      {!published && (
        <p className="max-inline-prose text-base text-text-muted">{t("courseList.onlySoon")}</p>
      )}
      {/* One track needs no filter (section 3): the pills appear with a second. */}
      {filter && tracks.length > 1 && (
        <div role="group" aria-label={t("courseList.filterLabel")} className="flex flex-wrap gap-2">
          <Pill
            isSelected={shown === undefined}
            onChange={() => {
              setShown(undefined);
            }}
          >
            {t("courseList.filterAll")}
          </Pill>
          {tracks.map((track) => (
            <Pill
              key={track}
              isSelected={shown === track}
              onChange={() => {
                setShown(track);
              }}
            >
              {cardTrack(track) === undefined ? track : t(`common.track.${track as CardTrack}`)}
            </Pill>
          ))}
        </div>
      )}
      <ul aria-labelledby={labelledBy} className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {visible.map((course) =>
          course.soon ? (
            <SoonCard key={course.slug} course={course} titleLevel={titleLevel} />
          ) : (
            <CourseCard key={course.slug} course={course} titleLevel={titleLevel} />
          ),
        )}
      </ul>
    </>
  );
}

function CourseCard({ course, titleLevel }: { course: PublishedCourseSummary; titleLevel: 2 | 3 }) {
  const t = useTranslations("catalog.common");
  const locale = useLocale();
  const completed = useDeviceCompletions();
  const standing = courseStanding(course.lessons, completed ?? new Set());
  const known = completed !== undefined;
  const level = courseLevel(course.level);
  const track = cardTrack(course.track);
  const Title = titleLevel === 2 ? "h2" : "h3";
  return (
    <Card as="li" interactive {...(track !== undefined && { track })}>
      <div className="flex h-full flex-col items-start gap-3">
        {level !== undefined && <Badge variant="level">{t(`level.${level}`)}</Badge>}
        <Title className="text-lg" {...textLanguage(course.lang, locale)}>
          <Link href={localizedPath(locale, coursePath(course.slug))} variant="card">
            {course.title}
          </Link>
        </Title>
        {/* me-auto follows the paragraph's own direction, so an English
            summary on an Arabic page starts at the card's left edge. */}
        <p className="me-auto text-md text-text-dim" {...textLanguage(course.lang, locale)}>
          {course.summary}
        </p>
        {/* Above the title's cover, so the action is a link of its own. */}
        <div className="relative z-10 mbs-auto flex w-full flex-col gap-3 pbs-2">
          {/* --text-dim, not --text-faint: faint text falls under 4.5 to 1 over
              the track's fade where it is strongest. */}
          <p className="text-xs text-text-dim tabular-nums">
            {/* The count until the learner has completed a lesson here: "0 of
                4 completed" says nothing a visitor needs. */}
            {known && standing.completed > 0
              ? t("progress", { completed: standing.completed, total: standing.total })
              : t("lessonCount", { count: standing.total })}
          </p>
          {known && standing.completed > 0 && (
            <ProgressBar
              label={t("progressLabel", { title: course.title })}
              labelVisibility="hidden"
              value={standing.completed}
              maxValue={standing.total}
            />
          )}
          {standing.target !== undefined && (
            <Link
              href={localizedPath(locale, lessonPath(course.slug, standing.target.slug))}
              variant="standalone"
            >
              {t(`action.${standing.action}`)}
              <span className="sr-only">{t("actionCourse", { title: course.title })}</span>
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}

/**
 * A course the owner announced (section 5.2): the track's mark and half its
 * fade, a "Soon" badge in the level's place, the title, and the summary. No link,
 * no lessons, no progress, nothing to focus, and no change under the
 * pointer. A screen reader hears "Soon" and the title together, in the
 * heading.
 */
function SoonCard({ course, titleLevel }: { course: PublishedCourseSummary; titleLevel: 2 | 3 }) {
  const t = useTranslations("catalog.common");
  const locale = useLocale();
  const track = cardTrack(course.track);
  const Title = titleLevel === 2 ? "h2" : "h3";
  return (
    <Card as="li" soon {...(track !== undefined && { track })}>
      <div className="flex h-full flex-col items-start gap-3">
        {/* The badge stands where a published card's level does, and inside
            the heading, so the heading is read as "Soon, Machine Learning". */}
        <Title className="flex flex-col items-start gap-3 text-lg">
          <Badge variant="soon">{t("soon")}</Badge>
          {/* Heard between the badge and the title, so the heading is read
              as "Soon, Machine Learning" and not as one run-on word. */}
          <span className="sr-only">{t("soonSeparator")}</span>
          <span className="font-semibold text-text" {...textLanguage(course.lang, locale)}>
            {course.title}
          </span>
        </Title>
        <p className="me-auto text-md text-text-dim" {...textLanguage(course.lang, locale)}>
          {course.summary}
        </p>
      </div>
    </Card>
  );
}

/**
 * "Continue where you left off" on the course list (section 3): the first
 * course the learner has started and not finished, with the place of the
 * next lesson and the way to it. Nothing until the device has answered, and
 * nothing when no course is in progress.
 */
export function ContinuePanel({ courses }: { courses: PublishedCourseSummary[] }) {
  const t = useTranslations("catalog");
  const locale = useLocale();
  const completed = useDeviceCompletions();
  if (completed === undefined) return null;
  for (const course of courses) {
    const standing = courseStanding(course.lessons, completed);
    if (standing.action !== "continue" || standing.target === undefined) continue;
    const place = course.lessons.indexOf(standing.target) + 1;
    return (
      <section
        aria-labelledby="continue-heading"
        className="flex flex-col gap-3 rounded-panel border border-border-strong bg-surface p-5 md:flex-row md:items-center md:justify-between"
      >
        <div className="flex flex-col gap-1">
          <h2 id="continue-heading" className="text-sm font-medium text-text-dim">
            {t("courseList.continueHeading")}
          </h2>
          <p className="text-lg font-semibold text-text" {...textLanguage(course.lang, locale)}>
            {course.title}
          </p>
          <p className="text-xs text-text-faint tabular-nums">
            {t("courseList.continuePlace", { lesson: place, total: standing.total })}
          </p>
        </div>
        <Link
          href={localizedPath(locale, lessonPath(course.slug, standing.target.slug))}
          variant="action"
        >
          {t("common.action.continue")}
          <span className="sr-only">{t("common.actionCourse", { title: course.title })}</span>
        </Link>
      </section>
    );
  }
  return null;
}
