import type { PublishedCourseSummary } from "@/content";
import { SITE_LINKS, SOCIAL_LINK_ORDER, type SiteLinks, setLinks } from "@/features/shell";
import { HomeEditor } from "@/features/workspace";
import { requestNonce } from "@/infrastructure/http/nonce";
import { useLocale, useTranslations } from "next-intl";
import { localizedPath } from "@/messages/routing";
import { ExternalLink, Link, SocialIcon } from "@/ui";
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
 * steps of a lesson, then a closing section that leads to the first lesson
 * and to the links out that are set (docs/spec/14-launch-gaps-plan.md
 * section 3.3). Nothing else: no statistic, testimonial or logo (FR-LND-03).
 */
export async function HomePage() {
  const [courses, nonce] = await Promise.all([catalogCourses(), requestNonce()]);
  return <HomeView courses={courses} nonce={nonce} />;
}

export function HomeView({
  courses,
  nonce,
  links = SITE_LINKS,
}: {
  courses: PublishedCourseSummary[];
  /** This request's nonce, for the editor's styles (`requestNonce`). */
  nonce: string;
  /** Where the site links out to; the development gallery gives others. */
  links?: SiteLinks;
}) {
  const t = useTranslations("catalog");
  const tShell = useTranslations("shell");
  const locale = useLocale();
  // The first lesson of the first course: where a newcomer begins.
  const first = courses[0];
  const firstLesson = first?.lessons[0];
  const beginHref =
    first !== undefined && firstLesson !== undefined
      ? localizedPath(locale, lessonPath(first.slug, firstLesson.slug))
      : undefined;
  const social = setLinks(links, SOCIAL_LINK_ORDER);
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
            {beginHref !== undefined && (
              <Link href={beginHref} variant="action">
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
      {/* The page's last word: the same first lesson as the hero, the
          community when it is set, and the social links that are set. With
          no lesson published it would promise one that is not there, so it
          is absent; the footer still holds the links out (WP-14.3 design
          review, M2). */}
      {beginHref !== undefined && (
        <section aria-labelledby="home-closing" className="flex flex-col items-start gap-5">
          <h2 id="home-closing" className="text-xl font-semibold text-balance text-text">
            {t("home.closing.heading")}
          </h2>
          <p className="max-inline-closing text-base text-text-dim">{t("home.closing.body")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={beginHref} variant="action">
              {t("common.action.begin")}
            </Link>
            {links.community !== null && (
              <ExternalLink
                href={links.community}
                variant="secondary"
                name={tShell("newTab", { label: t("home.closing.community") })}
              >
                {t("home.closing.community")}
              </ExternalLink>
            )}
          </div>
          {social.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-5">
              <p id="home-follow" className="text-sm text-text-dim">
                {t("home.closing.follow")}
              </p>
              <ul aria-labelledby="home-follow" className="flex flex-wrap items-center gap-x-5">
                {social.map(({ key, href }) => (
                  <li key={key}>
                    <ExternalLink
                      href={href}
                      variant="nav"
                      name={tShell("newTab", { label: tShell(`footer.${key}`) })}
                    >
                      {key !== "community" && <SocialIcon network={key} />}
                      {tShell(`footer.${key}`)}
                    </ExternalLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
    </CatalogPage>
  );
}
