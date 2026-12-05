"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { Avatar, Link } from "@/ui";
const PROFILE_PATH = "/profile";

/** The signed-in learner's name, and their picture's address or nothing. */
export type HeaderProfile = { name: string; picture: string | undefined };

/**
 * Profile in the header, for a signed-in learner (docs/spec/03-experience.md
 * section 3): the learner's picture or initial and their name
 * (docs/spec/12-profile-picture-plan.md section 4). Under 640 px only the
 * picture shows; the name stays in the link's accessible name, which ends
 * with "Profile" so it says where the link goes. When the profile cannot be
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
    <Link
      href={href}
      variant="nav"
      current={current}
      label={t("profileLink", { name: profile.name })}
    >
      <span className="flex min-w-0 items-center gap-2">
        <Avatar name={profile.name} src={profile.picture} size="header" alt="" />
        {/* The name is the learner's own words, in whatever script: isolated,
            so a right-to-left name on an English page keeps its order. */}
        <bdi className="max-inline-header-name truncate max-sm:sr-only">{profile.name}</bdi>
      </span>
    </Link>
  );
}
