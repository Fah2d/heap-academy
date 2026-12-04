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

/** The canonical address and the language alternates of one page. */
export async function alternates(path: string): Promise<NonNullable<Metadata["alternates"]>> {
  const locale = await getLocale();
  return {
    canonical: localizedPath(locale, path),
    languages: { en: path, ar: localizedPath("ar", path), "x-default": path },
  };
}

export async function homeMetadata(): Promise<Metadata> {
  await catalogCourses();
  const t = await getTranslations();
  return {
    title: { absolute: t("catalog.home.title") },
    description: t("shell.description"),
    alternates: await alternates(HOME_PATH),
  };
}

export async function courseListMetadata(): Promise<Metadata> {
  await catalogCourses();
  const t = await getTranslations("catalog.courseList");
  return {
    title: t("title"),
    description: t("description"),
    alternates: await alternates(COURSES_PATH),
  };
}

export async function courseMetadata(params: Promise<{ course: string }>): Promise<Metadata> {
  const { course: slug } = await params;
  const course = await catalogCourse(slug);
  const t = await getTranslations();
  if (course === null) return { title: t("system.notFound.title"), robots: { index: false } };
  return {
    title: course.title,
    description:
      course.summary === ""
        ? t("catalog.coursePage.fallbackDescription", { title: course.title })
        : course.summary,
    alternates: await alternates(coursePath(course.slug)),
  };
}
