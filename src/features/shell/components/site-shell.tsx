import { useLocale, useTranslations } from "next-intl";
import NextLink from "next/link";
import type { ReactNode } from "react";
import { localizedPath } from "@/messages/routing";
import { MainNavigation } from "./main-navigation";
import { SiteFooter } from "./site-footer";

// The frame every page shares (docs/spec/03-experience.md section 4). The
// header shows only destinations that exist. The footer links to the privacy
// and terms pages (WP-6.3). It comes from the layout's `footer` slot, which
// leaves it out of the lesson workspace (docs/spec/13-lesson-declutter-plan.md
// section 2.7); without one, the site's footer is drawn.
//
// The header's start is the page's own bar, from the layout's `bar` slot:
// the wordmark and the site's pages everywhere (`SiteBar`), and in the
// workspace one compact bar with the way back to the course and the lesson's
// title (`LessonBar`, section 4). The account control is passed in by the
// layout and stays in the header on every page, so it is rendered once and is
// kept across a move between pages. This frame depends on neither feature.
// The language switch sits before it (docs/spec/10-redesign-plan.md section 3).
export function SiteShell({
  bar,
  account,
  languageSwitch,
  footer = <SiteFooter />,
  children,
}: {
  bar: ReactNode;
  account: ReactNode;
  languageSwitch?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations("shell");
  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:start-4 focus:inset-bs-4 focus:z-20 focus:inline-flex focus:min-h-target focus:items-center focus:rounded-control focus:bg-surface-2 focus:px-4 focus:text-text"
      >
        {t("skipLink")}
      </a>
      <header className="border-be border-border">
        <div className="group/header mx-auto flex min-h-target max-w-page flex-wrap items-center gap-x-2 gap-y-1 px-gutter py-3 sm:gap-x-5 has-[[data-lesson-bar]]:max-w-none has-[[data-lesson-bar]]:py-1">
          {bar}
          {/* With the site's bar, below 640 px: the account control stays on
              the first row with the wordmark, and the language switch goes
              to the second, after the site's pages (SiteBar; WP-15.2 design
              review 2). The workspace's bar keeps its own layout. */}
          <div className="ms-auto flex items-center gap-x-2 sm:gap-x-5 max-sm:group-has-[[data-site-bar]]/header:contents">
            <div className="flex max-sm:group-has-[[data-site-bar]]/header:order-3">
              {languageSwitch}
            </div>
            <nav
              aria-label={t("accountNavigation")}
              className="max-sm:group-has-[[data-site-bar]]/header:ms-auto"
            >
              {account}
            </nav>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      {footer}
    </>
  );
}

/** The header's start on every page but the workspace: the wordmark, then the site's pages. */
export function SiteBar() {
  const t = useTranslations("shell");
  const locale = useLocale();
  return (
    <>
      <NextLink
        href={localizedPath(locale, "/")}
        className="inline-flex min-h-target shrink-0 items-center gap-2 text-base font-semibold text-text underline-offset-(--link-underline-offset) hover:underline sm:text-lg"
      >
        {/* The amber square mark, approved by the owner on 2026-12-04
            (docs/spec/10-redesign-plan.md section 0). The words name the link. */}
        <span aria-hidden="true" className="size-icon shrink-0 rounded-chip bg-accent" />
        {t("productName")}
      </NextLink>
      {/* Below 640 px two rows: the wordmark and the account control, then
          the site's pages from the inline start with the language switch at
          the end (docs/spec/15-leaderboard-and-frames-plan.md section 2.2;
          WP-15.2 design reviews 1 and 2). The empty element breaks the row.
          The keyboard reaches the pages right after the wordmark. */}
      <span
        data-site-bar
        aria-hidden="true"
        className="hidden max-sm:order-1 max-sm:block max-sm:basis-full"
      />
      <nav aria-label={t("mainNavigation")} className="me-auto max-sm:order-2">
        <MainNavigation />
      </nav>
    </>
  );
}

/** `lang` and `dir` of a text not in the page's language (src/ui `textLanguage`). */
type TextLanguage = { lang?: "en" | "ar"; dir?: "ltr" | "rtl" };

export type LessonBarProps = {
  /** Names the breadcrumb's navigation landmark. */
  breadcrumbLabel: string;
  course: { href: string; title: string; language?: TextLanguage };
  chapter: { title: string; language?: TextLanguage };
  /** The lesson's place in its chapter, in words: "Lesson 2 of 4". */
  place: string;
  title: string;
  titleLanguage?: TextLanguage;
  /** The learner's progress in the course, shown from 768 px. */
  progress?: ReactNode;
};

/**
 * The workspace's compact bar (docs/spec/10-redesign-plan.md section 3;
 * docs/spec/03-experience.md section 4): where the lesson sits, as a
 * breadcrumb (the course, then its chapter and the lesson's place), the
 * lesson's title as the page's one `h1` below it, and the learner's progress
 * in the course. It replaces the wordmark row, so the editor keeps the
 * window's height. The separator is "/", which reads the same both ways.
 */
export function LessonBar({
  breadcrumbLabel,
  course,
  chapter,
  place,
  title,
  titleLanguage = {},
  progress,
}: LessonBarProps) {
  return (
    <>
      {/* Below 768 px the bar's parts join the header's row, so the way back
          and the account control share the first line and the title takes
          the next; the title is not focusable, so the keyboard's order is
          the same. */}
      <div
        data-lesson-bar
        className="contents md:flex md:min-w-0 md:flex-1 md:items-center md:gap-x-5"
      >
        <div className="contents md:flex md:min-w-0 md:flex-1 md:flex-col">
          <nav aria-label={breadcrumbLabel} className="min-w-0 max-md:me-auto">
            <ol className="flex flex-wrap items-center gap-x-2 text-xs text-text-dim">
              <li className="flex items-center">
                <NextLink
                  href={course.href}
                  className="-my-(--target-reach) inline-flex min-w-target items-center py-(--target-reach) text-text-muted underline-offset-(--link-underline-offset) hover:text-text hover:underline"
                  {...course.language}
                >
                  {course.title}
                </NextLink>
              </li>
              {/* The separator goes with the chapter, so a wrapped breadcrumb
                  never ends a line on "/"; below 768 px both are hidden. */}
              <li className="flex items-baseline gap-x-2 max-md:hidden">
                <span aria-hidden="true" className="text-text-faint">
                  /
                </span>
                <span>
                  <span {...chapter.language}>{chapter.title}</span>
                  <span className="tabular-nums"> · {place}</span>
                </span>
              </li>
            </ol>
          </nav>
          {/* The heading keeps the page's direction, so an English title on an
              Arabic page starts where the breadcrumb starts; only the title's
              own text is marked as English. */}
          <h1 className="min-w-0 text-lg font-semibold text-text max-md:order-last max-md:basis-full max-md:pbe-2">
            <span {...titleLanguage}>{title}</span>
          </h1>
        </div>
        {progress !== undefined && <div className="max-md:hidden">{progress}</div>}
      </div>
    </>
  );
}
