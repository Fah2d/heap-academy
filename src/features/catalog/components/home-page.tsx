import type { PublishedCourseSummary } from "@/content";
import { HomeEditor } from "@/features/workspace";
import { requestNonce } from "@/infrastructure/http/nonce";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import { Link } from "@/ui";
import { catalogCourses } from "../server/reads";
import { COURSES_PATH, lessonPath } from "../paths";
import { CatalogPage } from "./catalog-page";
import { CourseCards } from "./course-cards";

/** The three steps of a lesson, in order, by their catalog keys. */
const STEPS = ["read", "write", "check"] as const;

/**
 * `/` (docs/spec/10-redesign-plan.md section 3; docs/spec/03-experience.md
 * section 5.1): what this is, with the live editor on the inline-end side
 * (FR-LND-01), the published courses with real lesson counts, and the three
 * steps of a lesson. Nothing else: no statistic, testimonial or logo
 * (FR-LND-03).
 */
export async function HomePage() {
  const [courses, nonce] = await Promise.all([catalogCourses(), requestNonce()]);
  return <HomeView courses={courses} nonce={nonce} />;
}

export function HomeView({
  courses,
  nonce,
}: {
  courses: PublishedCourseSummary[];
  /** This request's nonce, for the editor's styles (`requestNonce`). */
  nonce: string;
}) {
  const t = useTranslations("catalog");
  const locale = useLocale();
  // The first lesson of the first course: where a newcomer begins.
  const first = courses[0];
  const firstLesson = first?.lessons[0];
  return (
    <CatalogPage>
      <section aria-labelledby="home-heading" className="grid gap-7 lg:grid-cols-2 lg:items-center">
        <div className="flex flex-col items-start gap-5">
          <p className="text-sm font-medium text-text-dim">{t("home.eyebrow")}</p>
          <h1 id="home-heading" className="text-hero font-semibold text-balance text-text">
            {t("home.heading")}
          </h1>
          <p className="max-inline-prose text-lg text-text-dim">{t("home.lede")}</p>
          <div className="flex flex-wrap gap-3">
            {first !== undefined && firstLesson !== undefined && (
              <Link
                href={localizedPath(locale, lessonPath(first.slug, firstLesson.slug))}
                variant="action"
              >
                {t("common.action.begin")}
              </Link>
            )}
            <Link href={localizedPath(locale, COURSES_PATH)} variant="secondary">
              {t("home.allCourses")}
            </Link>
          </div>
          <p className="text-sm text-text-faint">{t("home.free")}</p>
        </div>
        <HomeEditor nonce={nonce} />
      </section>
      <section aria-labelledby="home-courses" className="flex flex-col gap-5">
        <h2 id="home-courses" className="text-xl font-semibold text-text">
          {t("home.coursesHeading")}
        </h2>
        <CourseCards courses={courses} labelledBy="home-courses" titleLevel={3} />
      </section>
      <section aria-labelledby="home-how" className="flex flex-col gap-5">
        <h2 id="home-how" className="text-xl font-semibold text-text">
          {t("home.howHeading")}
        </h2>
        <ol className="grid gap-5 md:grid-cols-3">
          {STEPS.map((step) => (
            <li key={step} className="flex flex-col gap-2 border-bs border-border pbs-4">
              <span aria-hidden="true" className="font-mono text-sm text-text-faint">
                {t(`home.steps.${step}.number`)}
              </span>
              <h3 className="text-lg font-semibold text-text">{t(`home.steps.${step}.title`)}</h3>
              <p className="text-md text-text-dim">{t(`home.steps.${step}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>
    </CatalogPage>
  );
}
