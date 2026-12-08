import type { Metadata } from "next";
import { LinksGallery } from "@/features/catalog";
import { linksGallery } from "@/messages/gallery";

// Development only. The `.dev.tsx` extension is a page extension in
// development alone (next.config.ts), so the production build has no route here.
export const metadata: Metadata = {
  title: linksGallery.title,
  robots: { index: false },
};

export default async function LinksGalleryPage({
  searchParams,
}: {
  searchParams: Promise<{ links?: string | string[] }>;
}) {
  const { links } = await searchParams;
  return <LinksGallery state={typeof links === "string" ? links : undefined} />;
}
