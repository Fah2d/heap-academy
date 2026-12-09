"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { Avatar, Link } from "@/ui";
const PROFILE_PATH = "/profile";

/** The signed-in learner's name, their picture's address or nothing, and the frame they wear or null. */
export type HeaderProfile = { name: string; picture: string | undefined; frame: string | null };

/**
 * Profile in the header, for a signed-in learner (docs/spec/03-experience.md
 * section 3): the learner's picture or initial and their name
 * (docs/spec/12-profile-picture-plan.md section 4), in the frame they wear
 * (docs/spec/15-leaderboard-and-frames-plan.md section 3.3). Under 640 px only the
 * picture shows. The link's name is the learner's name followed by "Profile",
 * so it says where the link goes. When the profile cannot be
 * read, the link is the word "Profile".
 */
export function ProfileNavLink({ profile }: { profile: HeaderProfile | null }) {
  const t = useTranslations("account");
  const locale = useLocale();
  const href = localizedPath(locale, PROFILE_PATH);
  const current = usePathname() === PROFILE_PATH;
  if (profile === null) {
    return (
      <Link href={href} variant="nav" current={current}>
        {t("profile")}
      </Link>
    );
  }
  return (
    <Link href={href} variant="nav" current={current}>
      <span className="flex min-w-0 items-center gap-2">
        <Avatar
          name={profile.name}
          src={profile.picture}
          size="header"
          alt=""
          frame={profile.frame}
        />
        {/* The name is the learner's own words, in whatever script: isolated,
            so a right-to-left name on an English page keeps its order. */}
        <bdi aria-hidden="true" className="max-inline-header-name truncate max-sm:hidden">
          {profile.name}
        </bdi>
        {/* The link's name: the shown name first (WCAG 2.5.3, label in name),
            then where it goes. Read from the content, not an aria-label, so
            nothing shown is left out of it. */}
        <span className="sr-only">{t("profileLink", { name: profile.name })}</span>
      </span>
    </Link>
  );
}
