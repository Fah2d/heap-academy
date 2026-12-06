import { useLocale, useTranslations } from "next-intl";
import type { LessonLink, Neighbours } from "@/domain/workspace/neighbours";
import { learnPath } from "../paths";
import { localizedPath } from "@/messages/routing";
import { Link, textLanguage } from "@/ui";

/**
 * Previous and next across the course's chapters (FR-WSP-11), at the end of
 * the instructions. At an end of the course the missing direction is
 * absent, and a course of one lesson has no navigation at all. Both links
 * are muted: after a pass the screen's one main action is the next lesson
 * in the Tests panel (docs/spec/13-lesson-declutter-plan.md section 1.5).
 */
export function LessonNav({ course, neighbours }: { course: string; neighbours: Neighbours }) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const { previous, next } = neighbours;
  if (previous === null && next === null) return null;
  return (
    // Pushed to the end of the pane when the lesson is short.
    <nav
      aria-label={t("lessons")}
      className="flex flex-wrap items-center justify-between gap-x-5 mbs-auto"
    >
      {previous !== null && (
        <Link href={localizedPath(locale, learnPath(course, previous.slug))} variant="muted">
          <NeighbourLabel direction={t("previous")} lesson={previous} />
        </Link>
      )}
      {next !== null && (
        // At the end edge even when there is no previous link.
        <span className="ms-auto">
          <Link href={localizedPath(locale, learnPath(course, next.slug))} variant="muted">
            <NeighbourLabel direction={t("next")} lesson={next} />
          </Link>
        </span>
      )}
    </nav>
  );
}

/**
 * "Next lesson: <title>". The title is content: an English title on an
 * Arabic page is marked so, and the words around it keep the page's
 * language (NFR-I18N-04). One span around the words: the link is a flex
 * box, which would drop the space between the direction and the title as a
 * run of its own.
 */
export function NeighbourLabel({ direction, lesson }: { direction: string; lesson: LessonLink }) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  return (
    <span>
      {t.rich("neighbour", {
        direction,
        name: lesson.title,
        title: (chunks) => <span {...textLanguage(lesson.lang ?? locale, locale)}>{chunks}</span>,
      })}
    </span>
  );
}
