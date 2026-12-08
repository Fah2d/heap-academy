import "server-only";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { localizedPath } from "@/messages/routing";
import { COURSES_PATH, coursePath, HOME_PATH } from "../paths";
import { catalogCourse, catalogCourses } from "./reads";

// Each public page's title, description and canonical address (FR-SEO-01).
// The canonical path resolves against the production address set as
// `metadataBase` in the root layout. A read that failed throws here as in the
// page, so the request ends on the error page with status 500.
//
// Each page names itself in its own language as canonical, and both language
// versions as alternates, English as the default (ADR-0035).

/** The social preview image in public/ (docs/spec/14-launch-gaps-plan.md section 1.1). */
export const SHARE_IMAGE = {
  openGraph: "/opengraph-image.png",
  twitter: "/twitter-image.png",
  width: 1200,
  height: 630,
  type: "image/png",
} as const;

/** The Open Graph name of each interface language. */
const OPEN_GRAPH_LOCALE = { en: "en_US", ar: "ar_SA" } as const;

/**
 * The metadata every public page carries (FR-SEO-01;
 * docs/spec/14-launch-gaps-plan.md section 1.4): its title, description and
 * canonical address, and the social preview tags built from the same values,
 * so a page cannot set a title without its `og:title`. Each value resolves
 * against `metadataBase`, the production address, so `og:url` and the image
 * addresses are absolute on it.
 *
 * The image is named here, not by a src/app file convention: Next.js 16.5's
 * build left the convention's alt text out and put its tags on the pages
 * that are not indexed (WP-14.1). Pages that are not indexed get the icons
 * alone, from the src/app icon files.
 */
export async function publicPageMetadata({
  title,
  description,
  alternates: pageAlternates,
}: {
  /** As the page's `<title>` shows it: a plain title takes the site's template. */
  title: string | { absolute: string };
  description: string;
  alternates: PageAlternates;
}): Promise<Metadata> {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  // A function, so a `$&` in an owner's title is not read as a pattern.
  const fullTitle =
    typeof title === "string"
      ? t("shell.titleTemplate").replace("%s", () => title)
      : title.absolute;
  const ownLocale = locale === "ar" ? "ar" : "en";
  const imageAlt = t("catalog.home.title");
  const image = { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height, alt: imageAlt };
  return {
    title,
    description,
    alternates: pageAlternates,
    openGraph: {
      type: "website",
      siteName: t("shell.productName"),
      title: fullTitle,
      description,
      url: pageAlternates.canonical,
      locale: OPEN_GRAPH_LOCALE[ownLocale],
      alternateLocale: OPEN_GRAPH_LOCALE[ownLocale === "ar" ? "en" : "ar"],
      images: [{ url: SHARE_IMAGE.openGraph, type: SHARE_IMAGE.type, ...image }],
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [{ url: SHARE_IMAGE.twitter, ...image }],
    },
  };
}

/** A page's canonical path, and its language versions where it has them. */
type PageAlternates = { canonical: string; languages?: Record<string, string> };

/** The canonical address and the language alternates of one page. */
export async function alternates(path: string): Promise<PageAlternates> {
  const locale = await getLocale();
  return {
    canonical: localizedPath(locale, path),
    languages: { en: path, ar: localizedPath("ar", path), "x-default": path },
  };
}

export async function homeMetadata(): Promise<Metadata> {
  await catalogCourses();
  const t = await getTranslations();
  return publicPageMetadata({
    title: { absolute: t("catalog.home.title") },
    description: t("shell.description"),
    alternates: await alternates(HOME_PATH),
  });
}

export async function courseListMetadata(): Promise<Metadata> {
  await catalogCourses();
  const t = await getTranslations("catalog.courseList");
  return publicPageMetadata({
    title: t("title"),
    description: t("description"),
    alternates: await alternates(COURSES_PATH),
  });
}

export async function courseMetadata(params: Promise<{ course: string }>): Promise<Metadata> {
  const { course: slug } = await params;
  const course = await catalogCourse(slug);
  const t = await getTranslations();
  if (course === null) return { title: t("system.notFound.title"), robots: { index: false } };
  return publicPageMetadata({
    title: course.title,
    description:
      course.summary === ""
        ? t("catalog.coursePage.fallbackDescription", { title: course.title })
        : course.summary,
    alternates: await alternates(coursePath(course.slug)),
  });
}
