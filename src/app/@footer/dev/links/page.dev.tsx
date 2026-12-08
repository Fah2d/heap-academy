import { galleryLinks, SiteFooter } from "@/features/shell";

// Development only, as the links gallery it ends (`.dev.tsx`): the footer
// with the same links out as the page above it.
export default async function LinksGalleryFooter({
  searchParams,
}: {
  searchParams: Promise<{ links?: string | string[] }>;
}) {
  const { links } = await searchParams;
  const shown = galleryLinks(typeof links === "string" ? links : undefined);
  return shown === undefined ? <SiteFooter /> : <SiteFooter links={shown} />;
}
