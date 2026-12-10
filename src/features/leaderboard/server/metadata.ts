import "server-only";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";

/**
 * The leaderboard's title and description (docs/spec/15-leaderboard-and-
 * frames-plan.md section 2.1). It names learners, so it is never a search
 * result, as the profile is not (FR-SEO-01): no index, no sitemap entry, and
 * no social preview tags. The icons come from the src/app icon files.
 */
export async function leaderboardMetadata(): Promise<Metadata> {
  const t = await getTranslations("leaderboard");
  return {
    title: t("title"),
    description: t("description"),
    robots: { index: false, follow: false },
  };
}
