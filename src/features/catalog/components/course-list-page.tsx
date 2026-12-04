import type { PublishedCourseSummary } from "@/content";
import { useTranslations } from "next-intl";
import { catalogCourses } from "../server/reads";
import { CatalogPage } from "./catalog-page";
import { CourseRows } from "./course-rows";

/** `/courses` (docs/spec/03-experience.md section 5.2; FR-CAT-01, FR-CAT-04). */
export async function CourseListPage() {
  return <CourseListView courses={await catalogCourses()} />;
}

export function CourseListView({ courses }: { courses: PublishedCourseSummary[] }) {
  const t = useTranslations("catalog.courseList");
  return (
    <CatalogPage>
      <section aria-labelledby="courses-heading" className="flex flex-col gap-5">
        <h1 id="courses-heading" className="text-xl font-semibold text-text">
          {t("heading")}
        </h1>
        <CourseRows courses={courses} labelledBy="courses-heading" titleLevel={2} />
      </section>
    </CatalogPage>
  );
}
