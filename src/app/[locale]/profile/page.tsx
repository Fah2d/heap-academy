import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProfilePage } from "@/features/profile";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("profile");
  return {
    title: t("title"),
    // A learner's own page is never a search result (FR-SEO-01).
    robots: { index: false, follow: false },
  };
}

export default function Page() {
  return <ProfilePage />;
}
