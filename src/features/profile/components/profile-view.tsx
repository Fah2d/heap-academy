import type { ComponentProps, ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import { EmptyState, Link, ProgressBar, textLanguage } from "@/ui";
import { avatarSource } from "../avatar-source";
import type { CourseProgressRow, ProfileSummary } from "../server/profile";
import { DisplayName } from "./display-name";
import { type PictureActions, ProfilePicture } from "./profile-picture";

/** The profile's content (docs/spec/03-experience.md section 5.5; FR-PRF-01). */
export function ProfileView({
  summary,
  courses,
  coursePath,
  updateProfile,
  pictureActions,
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
  pictureActions: PictureActions;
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
        <div className="flex flex-col gap-4">
          <h1 className="text-2xl font-semibold text-text">{t("heading")}</h1>
          {/* The picture and the name, changed in one place
              (docs/spec/12-profile-picture-plan.md section 4). */}
          <ProfilePicture
            name={summary.displayName}
            src={avatarSource(summary.avatarPath)}
            actions={pictureActions}
          >
            <DisplayName name={summary.displayName} updateProfile={updateProfile} />
          </ProfilePicture>
        </div>
        {/* DESIGN.md: XP and streak numerals at --text-2xl, tabular, in one
            panel. Below 768 px two to a row whatever the numbers, so every
            state has one layout (WP-9.1 design review, m8). */}
        <div className="flex flex-col gap-4 rounded-panel border border-border-strong bg-surface p-5">
          <dl className="grid grid-cols-2 gap-x-7 gap-y-4 md:flex md:flex-wrap">
            {numbers.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1">
                <dt className="text-sm text-text-dim">{label}</dt>
                <dd className="text-2xl font-semibold text-text tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          {/* The zone the streak's days are counted in (FR-PRG-05). An IANA
              name, which reads left to right on an Arabic page too. */}
          <p className="text-xs text-text-faint">
            {t.rich("timeZone", {
              zone: summary.timeZone,
              name: (chunks) => <bdi dir="ltr">{chunks}</bdi>,
            })}
          </p>
        </div>
      </div>
      {summary.lessons === 0 && (
        <EmptyState
          title={t("emptyTitle")}
          body={t("empty")}
          action={
            <Link href={localizedPath(locale, "/courses")} variant="standalone">
              {t("coursesLink")}
            </Link>
          }
        />
      )}
      {courses.length > 0 && (
        <section aria-labelledby="profile-courses" className="flex flex-col gap-4">
          <h2 id="profile-courses" className="text-xl font-semibold text-text">
            {t("coursesHeading")}
          </h2>
          <ul aria-labelledby="profile-courses" className="grid gap-4 md:grid-cols-2">
            {courses.map((course) => (
              <li
                key={course.slug}
                className="flex flex-col items-start gap-3 rounded-panel border border-border-strong bg-surface p-5"
              >
                <Link href={localizedPath(locale, coursePath(course.slug))} variant="standalone">
                  <span {...textLanguage(course.lang, locale)}>{course.title}</span>
                </Link>
                <ProgressBar
                  label={tc("progressLabel", { title: course.title })}
                  labelVisibility="hidden"
                  value={course.completed}
                  maxValue={Math.max(course.total, 1)}
                />
                <p className="text-xs text-text-faint tabular-nums">
                  {tc("progress", { completed: course.completed, total: course.total })}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section
        aria-labelledby="profile-account"
        className="flex flex-col items-start gap-4 border-bs border-border pbs-6"
      >
        <h2 id="profile-account" className="text-xl font-semibold text-text">
          {t("accountHeading")}
        </h2>
        {signOut}
        {deleteAccount}
      </section>
    </div>
  );
}
