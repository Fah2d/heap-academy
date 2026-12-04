"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import { ADMIN_LEARNERS_PATH, ADMIN_PATHS } from "@/domain/admin/gate";
import { adminNav as words } from "@/messages/admin";

// The dashboard's header (docs/spec/10-redesign-plan.md section 5): Content
// and Learners. The current one has the 2 px amber bar on its block-end edge
// and `aria-current`, as a selected tab has (DESIGN.md section 2).

const SECTIONS = [
  {
    href: ADMIN_PATHS.allow,
    label: words.content,
    current: (path: string) => path !== ADMIN_LEARNERS_PATH,
  },
  {
    href: ADMIN_LEARNERS_PATH,
    label: words.learners,
    current: (path: string) => path === ADMIN_LEARNERS_PATH,
  },
] as const;

export function AdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label={words.label} className="border-be border-border">
      <ul className="flex gap-1">
        {SECTIONS.map((section) => {
          const current = section.current(pathname);
          return (
            <li key={section.href}>
              <NextLink
                href={section.href}
                aria-current={current ? "page" : undefined}
                className={[
                  "-mbe-(--hairline) inline-flex min-h-target items-center border-be-(length:--marker-width) px-4 text-sm transition-colors hover:text-text",
                  current
                    ? "border-accent font-semibold text-text"
                    : "border-transparent text-text-muted",
                ].join(" ")}
              >
                {section.label}
              </NextLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
