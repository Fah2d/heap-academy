"use client";

import { useLocale, useTranslations } from "next-intl";
import { createContext, type ReactNode, useContext } from "react";
import { type CourseStanding, courseStanding, type LessonState } from "@/domain/course-progress";
import { totalXp } from "@/domain/streak";
import { useDeviceCompletions } from "@/features/progress";
import { localizedPath } from "@/messages/routing";
import { Link, type LinkVariant, ProgressBar, Status, type StatusState } from "@/ui";
import { lessonPath } from "../paths";

// The learner's progress on the course list and the course page (FR-CAT-02,
// FR-CRS-02; docs/spec/02-architecture.md section 10). A signed-in learner's
// page arrives with the account's lessons. A guest's is filled in from this
// device: until it answers, the page claims no count and no lesson state, and
// the action begins the course, which is a real place to go for everyone.

type Lesson = { id: string; slug: string };

type Known = { standing: CourseStanding<Lesson>; known: boolean };

function useStanding(lessons: readonly Lesson[]): Known {
  const completed = useDeviceCompletions();
  return {
    standing: courseStanding(lessons, completed ?? new Set()),
    known: completed !== undefined,
  };
}

type CourseKnown = Known & { xp: { earned: number; total: number } };

const CourseContext = createContext<CourseKnown | undefined>(undefined);

function useCourse(): CourseKnown {
  const value = useContext(CourseContext);
  if (value === undefined) throw new Error("course progress: outside CourseProgress");
  return value;
}

/** Reads the device once for one course page; its action and lesson marks share the answer. */
export function CourseProgress({
  lessons,
  children,
}: {
  lessons: readonly (Lesson & { xp: number })[];
  children: ReactNode;
}) {
  const { standing, known } = useStanding(lessons);
  // The XP each completed lesson carries now (FR-CRS-05).
  const xp = {
    earned: totalXp(lessons.filter((_, index) => standing.states[index] === "completed")),
    total: totalXp(lessons),
  };
  return (
    <CourseContext.Provider value={{ standing, known, xp }}>{children}</CourseContext.Provider>
  );
}

function ActionLink({
  course,
  standing,
  variant,
  title,
}: {
  course: string;
  standing: CourseStanding<Lesson>;
  variant: LinkVariant;
  /** The course's title, for a screen reader, where several courses each have an action. */
  title?: string;
}) {
  const t = useTranslations("catalog.common");
  const locale = useLocale();
  if (standing.target === undefined) return null;
  return (
    <Link href={localizedPath(locale, lessonPath(course, standing.target.slug))} variant={variant}>
      {t(`action.${standing.action}`)}
      {title !== undefined && <span className="sr-only">{t("actionCourse", { title })}</span>}
    </Link>
  );
}

/**
 * The course page's action: begin or continue as the primary action. A
 * completed course says so, with the pass mark, and its action to review
 * from the first lesson is secondary (docs/spec/14-launch-gaps-plan.md
 * section 2.3).
 */
export function CourseAction({ course }: { course: string }) {
  const t = useTranslations("catalog.coursePage");
  const { standing } = useCourse();
  if (standing.action !== "review") {
    return <ActionLink course={course} standing={standing} variant="action" />;
  }
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
      <Status state="pass" label={t("courseCompleteShort")} />
      <ActionLink course={course} standing={standing} variant="secondary" />
    </div>
  );
}

/** Lessons completed and XP earned of total (FR-CRS-05), once the device has answered. */
export function CourseCount() {
  const t = useTranslations("catalog");
  const { standing, known, xp } = useCourse();
  if (!known) return null;
  return (
    <div className="flex flex-col gap-1 text-xs text-text-muted tabular-nums">
      <p>{t("common.progress", { completed: standing.completed, total: standing.total })}</p>
      <p>{t("coursePage.xpEarned", { earned: xp.earned, total: xp.total })}</p>
    </div>
  );
}

const STATUS: Record<LessonState, StatusState> = {
  completed: "pass",
  next: "next",
  open: "not-run",
};

/** One lesson row's state in an icon and a word, once the device has answered. */
export function LessonMark({ index }: { index: number }) {
  const t = useTranslations("catalog.coursePage.lessonState");
  const { standing, known } = useCourse();
  const state = standing.states[index];
  if (!known || state === undefined) return null;
  return <Status state={STATUS[state]} label={t(state)} />;
}

/**
 * One lesson row of the course page. The next lesson is the current item, and
 * carries DESIGN.md's marker: a 2 px amber inline-start border, weight 600,
 * and `aria-current`. A border, so it still shows in forced-colors mode.
 */
export function LessonRow({ index, children }: { index: number; children: ReactNode }) {
  const { standing, known } = useCourse();
  const current = known && standing.states[index] === "next";
  return (
    <li
      aria-current={current ? "step" : undefined}
      className={
        current
          ? "flex flex-wrap items-center gap-x-3 border-bs border-s-(length:--marker-width) border-border border-s-accent py-1 ps-3 text-base font-semibold text-text last:pbe-0"
          : "flex flex-wrap items-center gap-x-3 border-bs border-border py-1 ps-(--marker-indent) text-base text-text last:pbe-0"
      }
    >
      {children}
    </li>
  );
}

/**
 * The learner's progress in the course, in the lesson bar (docs/spec/10-redesign-plan.md
 * section 3): lessons completed of the course's lessons, as a fraction and a
 * 120 px bar. Nothing until the device has answered, in a box that keeps its
 * width, so the bar does not move the header when it arrives.
 */
export function LessonBarProgress({ lessons }: { lessons: readonly Lesson[] }) {
  const t = useTranslations("catalog.common");
  const { standing, known } = useStanding(lessons);
  return (
    <div className="flex w-lesson-progress items-center gap-3">
      {known && (
        <>
          <span dir="ltr" className="shrink-0 text-xs text-text-dim tabular-nums">
            {t("fraction", { completed: standing.completed, total: standing.total })}
          </span>
          <ProgressBar
            label={t("courseProgressLabel")}
            labelVisibility="hidden"
            value={standing.completed}
            maxValue={standing.total}
            valueLabel={t("progress", { completed: standing.completed, total: standing.total })}
          />
        </>
      )}
    </div>
  );
}
