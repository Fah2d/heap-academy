"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { Link } from "@/ui";

/** The footer's destinations, in the order they are shown, with their catalog keys. */
export const FOOTER_LINKS = [
  { href: "/privacy", label: "privacy" },
  { href: "/terms", label: "terms" },
] as const;

/**
 * The `contentinfo` landmark with the privacy and terms links, on every page
 * (FR-SYS-03, docs/spec/03-experience.md section 4). The links are chrome, so
 * they take the header navigation's muted style rather than the amber of a
 * link in running text, and the current page's link is marked the same way.
 * A client component only to read the current address. Beside the workspace
 * from 768 px it drops its padding while its links keep their 44 px targets,
 * so the editor keeps the height (WP-8.1 design review, B4). On the learner's
 * page, whose header is the lesson bar, it also spans the window as the
 * workspace does; the admin's preview keeps the page's width, as its header
 * does (WP-9.1 design review, m1).
 */
export function SiteFooter() {
  const t = useTranslations("shell.footer");
  const locale = useLocale();
  // The page's path without the locale, so /ar/privacy marks Privacy too.
  const pathname = usePathname();
  return (
    <footer className="border-bs border-border">
      <ul className="mx-auto flex max-inline-page flex-wrap items-center gap-x-5 px-gutter py-3 md:[body:has([data-lesson-bar])_&]:max-inline-none md:[body:has([data-workspace])_&]:py-0">
        {FOOTER_LINKS.map(({ href, label }) => (
          <li key={href}>
            <Link href={localizedPath(locale, href)} variant="nav" current={pathname === href}>
              {t(label)}
            </Link>
          </li>
        ))}
      </ul>
    </footer>
  );
}
