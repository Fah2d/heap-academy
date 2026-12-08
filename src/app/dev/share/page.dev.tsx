import type { Metadata } from "next";
import { ShareImageGallery } from "@/features/catalog";
import { shareGallery } from "@/messages/gallery";

// Development only. The `.dev.tsx` extension is a page extension in
// development alone (next.config.ts), so the production build has no route here.
export const metadata: Metadata = {
  title: shareGallery.title,
  robots: { index: false },
};

export default function ShareImagesPage() {
  return <ShareImageGallery />;
}
