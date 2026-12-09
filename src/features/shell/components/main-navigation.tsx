"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { Link } from "@/ui";
import { COURSES_PATH, LEADERBOARD_PATH } from "../main-pages";

/**
 * The header's links to the site's own pages: Courses, then Leaderboard
 * (docs/spec/15-leaderboard-and-frames-plan.md section 2.2). A link is the
 * current page only on its own address: `aria-current="page"` on a course
 * page would name the wrong page.
 */
export function MainNavigation() {
  const shell = useTranslations("shell");
  const catalog = useTranslations("catalog.common");
  const locale = useLocale();
  const pathname = usePathname();
  const links = [
    { path: COURSES_PATH, label: catalog("coursesLink") },
    { path: LEADERBOARD_PATH, label: shell("leaderboardLink") },
  ];
  return (
    <ul className="flex items-center gap-x-1 sm:gap-x-4">
      {links.map(({ path, label }) => (
        <li key={path}>
          <Link href={localizedPath(locale, path)} variant="nav" current={pathname === path}>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
