import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SignInPage } from "@/features/auth";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("signIn");
  return {
    title: t("title"),
    // Sign-in is never a search result (FR-SEO-01).
    robots: { index: false, follow: false },
  };
}

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <SignInPage searchParams={searchParams} />;
}
