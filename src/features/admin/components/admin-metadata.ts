import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { adminGateDecision } from "../server/gate";

/**
 * The metadata of an admin page. A stranger gets the not-found page's title,
 * so not even the tab names the admin area (FR-ADM-01). The admin area is
 * never a search result.
 */
export async function adminMetadata(title: string): Promise<Metadata> {
  const [decision, t] = await Promise.all([
    adminGateDecision(),
    getTranslations("system.notFound"),
  ]);
  return {
    title: decision === "not_found" ? t("title") : title,
    robots: { index: false, follow: false },
  };
}
