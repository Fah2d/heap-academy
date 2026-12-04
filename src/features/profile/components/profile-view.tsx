import type { ComponentProps, ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import { Link, textLanguage } from "@/ui";
import type { CourseProgressRow, ProfileSummary } from "../server/profile";
import { DisplayName } from "./display-name";

/** The profile's content (docs/spec/03-experience.md section 5.5; FR-PRF-01). */
export function ProfileView({
  summary,
  courses,
  coursePath,
  updateProfile,
  signOut,
  deleteAccount,
}: {
  summary: ProfileSummary;
  courses: readonly CourseProgressRow[];
  coursePath: (slug: string) => string;
  signOut: ReactNode;
  /** The delete account control, or nothing when this deployment cannot delete. */
  deleteAccount?: ReactNode;
  updateProfile: ComponentProps<typeof DisplayName>["updateProfile"];
}) {
  const t = useTranslations("profile");
  const tc = useTranslations("catalog.common");
  const locale = useLocale();
  const numbers = [
    [t("xp"), t("xpValue", { xp: summary.xp })],
    [t("currentStreak"), t("days", { count: summary.currentStreak })],
    [t("longestStreak"), t("days", { count: summary.longestStreak })],
  ] as const;
  return (
    // Sections are spaced as on the catalog's pages (RHYTHM 1: screens of a
    // kind share one structure); the heading, name and numbers are one block.
    <div className="mx-auto flex max-inline-page flex-col gap-7 px-gutter py-7">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold text-text">{t("heading")}</h1>
          <DisplayName name={summary.displayName} updateProfile={updateProfile} />
        </div>
        {/* DESIGN.md: XP and streak numerals at --text-2xl, tabular. Below
            768 px two to a row whatever the numbers, so every state has one
            layout (WP-9.1 design review, m8). */}
        <dl className="grid grid-cols-2 gap-x-7 gap-y-4 md:flex md:flex-wrap">
          {numbers.map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1">
              <dt className="text-sm text-text-muted">{label}</dt>
              <dd className="text-2xl font-semibold text-text tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
      {summary.lessons === 0 && (
        <div className="flex flex-col items-start gap-2">
          <p className="max-inline-prose text-base text-text">{t("empty")}</p>
          <Link href={localizedPath(locale, "/courses")} variant="standalone">
            {t("coursesLink")}
          </Link>
        </div>
      )}
      {courses.length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold text-text">{t("coursesHeading")}</h2>
          <ul className="flex flex-col gap-3">
            {courses.map((course) => (
              <li key={course.slug} className="flex flex-col items-start gap-1">
                <Link href={localizedPath(locale, coursePath(course.slug))} variant="standalone">
                  <span {...textLanguage(course.lang, locale)}>{course.title}</span>
                </Link>
                <p className="text-xs text-text-muted tabular-nums">
                  {tc("progress", { completed: course.completed, total: course.total })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col items-start gap-4">
        <h2 className="text-lg font-semibold text-text">{t("accountHeading")}</h2>
        {signOut}
        {deleteAccount}
      </section>
    </div>
  );
}
