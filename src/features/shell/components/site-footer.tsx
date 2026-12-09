"use client";

import { useLocale, useTranslations } from "next-intl";
import { usePathname } from "@/messages/navigation";
import { localizedPath } from "@/messages/routing";
import { ExternalLink, Link, SocialIcon } from "@/ui";
import { SITE_LINKS, type SiteLinks, setLinks } from "../site-links";

/** The footer's destinations, in the order they are shown, with their catalog keys. */
export const FOOTER_LINKS = [
  { href: "/privacy", label: "privacy" },
  { href: "/terms", label: "terms" },
] as const;

/**
 * The `contentinfo` landmark on every page but the lesson workspace (FR-SYS-03,
 * docs/spec/03-experience.md section 4). At the start, the privacy and terms
 * links; at the end, in a `nav` of its own, the links out that are set
 * (docs/spec/14-launch-gaps-plan.md section 3.2), each social one with its
 * network's mark (WP-14.4), so the footer of a site
 * with none set is as it was. Below 640 px the two groups stack, with a gap
 * between them so they do not read as one list (WP-14.3 design review, m3). The links are
 * chrome, so they take the header navigation's muted style rather than the
 * amber of a link in running text, and the current page's link is marked the
 * same way. A client component only to read the current address. Beside the
 * workspace from 768 px it drops its padding while its links keep their 44 px
 * targets, so the editor keeps the height (WP-8.1 design review, B4). Only the
 * admin's preview has the workspace and a footer: the learner's page has no
 * footer (docs/spec/13-lesson-declutter-plan.md section 2.7).
 */
export function SiteFooter({ links = SITE_LINKS }: { links?: SiteLinks }) {
  const t = useTranslations("shell");
  const locale = useLocale();
  // The page's path without the locale, so /ar/privacy marks Privacy too.
  const pathname = usePathname();
  const outbound = setLinks(links);
  return (
    <footer className="border-bs border-border">
      <div className="mx-auto flex max-inline-page flex-col gap-y-2 px-gutter py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-x-5 md:[body:has([data-workspace])_&]:py-0">
        <ul className="flex flex-wrap items-center gap-x-5">
          {FOOTER_LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link href={localizedPath(locale, href)} variant="nav" current={pathname === href}>
                {t(`footer.${label}`)}
              </Link>
            </li>
          ))}
        </ul>
        {outbound.length > 0 && (
          <nav aria-label={t("footer.follow")}>
            <ul className="flex flex-wrap items-center gap-x-5">
              {outbound.map(({ key, href }) => (
                <li key={key}>
                  <ExternalLink
                    href={href}
                    variant="nav"
                    name={t("newTab", { label: t(`footer.${key}`) })}
                  >
                    {key !== "community" && <SocialIcon network={key} />}
                    {t(`footer.${key}`)}
                  </ExternalLink>
                </li>
              ))}
            </ul>
          </nav>
        )}
      </div>
    </footer>
  );
}
