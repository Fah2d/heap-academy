import "server-only";
import type { MetadataRoute } from "next";
import { publishedCourses } from "@/content";
import { DEFAULT_LOCALE } from "@/messages/locale";
import { localizedPath } from "@/messages/routing";
import { SITE_ORIGIN } from "../site";
import { COURSES_PATH, coursePath, HOME_PATH, lessonPath } from "../paths";

/**
 * Every public page at its production address (FR-SEO-01), from the cached
 * published content: each open course followed by its published lessons in
 * course order (docs/spec/14-launch-gaps-plan.md section 1.6). Each entry
 * names its English and Arabic addresses as language alternates. When the
 * courses cannot be read it throws, so the crawler gets an error and comes
 * back, rather than a sitemap that has lost every course. The read failure is
 * already logged in `src/content`.
 */
export async function catalogSitemap(): Promise<MetadataRoute.Sitemap> {
  // Only the addresses are used, and they are the same in both languages.
  const courses = await publishedCourses(DEFAULT_LOCALE);
  if (!courses.ok) throw new Error("sitemap: the published courses could not be read");
  const paths = [
    HOME_PATH,
    COURSES_PATH,
    // An announced course has no page and no lesson (docs/spec/11-arabic-and-catalog-plan.md section 5.2).
    ...courses.value
      .filter((course) => !course.soon)
      .flatMap((course) => [
        coursePath(course.slug),
        ...course.lessons.map((lesson) => lessonPath(course.slug, lesson.slug)),
      ]),
    "/privacy",
    "/terms",
  ];
  const address = (path: string) => new URL(path, SITE_ORIGIN).href;
  return paths.map((path) => ({
    url: address(path),
    alternates: {
      languages: { en: address(path), ar: address(localizedPath("ar", path)) },
    },
  }));
}
