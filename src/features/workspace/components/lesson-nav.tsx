import { useLocale, useTranslations } from "next-intl";
import type { LessonLink, Neighbours } from "@/domain/workspace/neighbours";
import { learnPath } from "../paths";
import { localizedPath } from "@/messages/routing";
import { Link, textLanguage } from "@/ui";

/**
 * Previous and next across the course's chapters (FR-WSP-11). At an end of
 * the course the control is shown disabled, not hidden. Once the lesson has
 * passed, Next is the screen's primary action (DESIGN.md section 4.5).
 */
export function LessonNav({
  course,
  neighbours,
  passed,
}: {
  course: string;
  neighbours: Neighbours;
  passed: boolean;
}) {
  const t = useTranslations("workspace");
  const locale = useLocale();
  const { previous, next } = neighbours;
  // The title is content: an English title on an Arabic page is marked so,
  // and the words around it keep the page's language (NFR-I18N-04).
  // One span around the words: the link is a flex box, which would drop the
  // space between the direction and the title as a run of its own.
  const label = (direction: string, lesson: LessonLink) => (
    <span>
      {t.rich("neighbour", {
        direction,
        name: lesson.title,
        title: (chunks) => <span {...textLanguage(lesson.lang ?? locale, locale)}>{chunks}</span>,
      })}
    </span>
  );
  return (
    <nav
      aria-label={t("lessons")}
      className="flex flex-wrap items-center justify-between gap-x-3 border-bs border-border px-gutter"
    >
      {previous === null ? (
        <Disabled>{t("noPrevious")}</Disabled>
      ) : (
        <Link href={localizedPath(locale, learnPath(course, previous.slug))} variant="standalone">
          {label(t("previous"), previous)}
        </Link>
      )}
      {next === null ? (
        <Disabled>{t("noNext")}</Disabled>
      ) : (
        <Link
          href={localizedPath(locale, learnPath(course, next.slug))}
          variant={passed ? "action" : "standalone"}
        >
          {label(t("next"), next)}
        </Link>
      )}
    </nav>
  );
}

function Disabled({ children }: { children: string }) {
  return (
    // A disabled link: shown, and exposed as unavailable (FR-WSP-11).
    <span
      role="link"
      aria-disabled="true"
      className="inline-flex min-h-target items-center text-base text-text-muted"
    >
      {children}
    </span>
  );
}
