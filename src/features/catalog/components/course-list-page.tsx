import type { PublishedCourseSummary } from "@/content";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/ui";
import { catalogCourses } from "../server/reads";
import { CatalogPage } from "./catalog-page";
import { ContinuePanel, CourseCards } from "./course-cards";

/**
 * `/courses` (docs/spec/10-redesign-plan.md section 3; FR-CAT-01, FR-CAT-04):
 * the page's header, the way back to a course in progress, a filter per track
 * when there is more than one, and the course cards.
 */
export async function CourseListPage() {
  return <CourseListView courses={await catalogCourses()} />;
}

export function CourseListView({ courses }: { courses: PublishedCourseSummary[] }) {
  const t = useTranslations("catalog.courseList");
  return (
    <CatalogPage>
      <PageHeader title={t("heading")} lede={t("lede")} titleId="courses-heading" />
      <ContinuePanel courses={courses} />
      <section aria-labelledby="courses-heading" className="flex flex-col gap-5">
        <CourseCards courses={courses} labelledBy="courses-heading" titleLevel={2} filter />
      </section>
    </CatalogPage>
  );
}
