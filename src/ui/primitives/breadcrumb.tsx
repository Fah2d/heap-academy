"use client";

import NextLink from "next/link";
import { Breadcrumb as AriaBreadcrumb, Breadcrumbs } from "react-aria-components";

export type BreadcrumbItem = { label: string; href?: string };

export type BreadcrumbProps = {
  /** Names the navigation landmark, such as "Breadcrumb". */
  label: string;
  /** From the top of the site to this page; the last is this page. */
  items: readonly BreadcrumbItem[];
};

/**
 * Where this page sits. The last item is the page itself: plain text with
 * `aria-current="page"`, never a link to where the reader already is. The
 * separator is "/", which reads the same in both directions, so it needs no
 * flip in Arabic; it is hidden from screen readers, which announce the list.
 */
export function Breadcrumb({ label, items }: BreadcrumbProps) {
  const last = items.length - 1;
  return (
    <nav aria-label={label}>
      <Breadcrumbs className="flex flex-wrap items-center gap-2 text-sm">
        {items.map((item, index) => (
          <AriaBreadcrumb key={index} id={index} className="flex items-center gap-2">
            {index === last || item.href === undefined ? (
              <span
                aria-current={index === last ? "page" : undefined}
                className={index === last ? "text-text" : "text-text-dim"}
              >
                {item.label}
              </span>
            ) : (
              <NextLink
                href={item.href}
                className="inline-flex min-h-target items-center text-text-dim underline-offset-(--link-underline-offset) transition-colors hover:text-text hover:underline"
              >
                {item.label}
              </NextLink>
            )}
            {index < last && (
              <span aria-hidden="true" className="text-text-faint">
                /
              </span>
            )}
          </AriaBreadcrumb>
        ))}
      </Breadcrumbs>
    </nav>
  );
}
