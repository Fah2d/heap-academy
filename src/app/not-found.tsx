import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { NotFoundView } from "@/features/shell";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("system.notFound");
  return { title: t("title"), robots: { index: false } };
}

export default function NotFound() {
  return <NotFoundView />;
}
