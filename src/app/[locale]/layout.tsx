import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { isLocale } from "@/messages/locale";

// The locale segment (ADR-0035). The proxy rewrites English addresses here as
// `en` and serves /ar as `ar`; anything else in this place is not a page.
// The document's language and direction are set by the root layout.
export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return children;
}
