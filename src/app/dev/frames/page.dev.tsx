import type { Metadata } from "next";
import { FramesGallery } from "@/features/profile";
import { framesGallery } from "@/messages/gallery";

// Development only. The `.dev.tsx` extension is a page extension in
// development alone (next.config.ts), so the production build has no route here.
export const metadata: Metadata = {
  title: framesGallery.title,
  robots: { index: false },
};

export default function FrameStatesPage() {
  return <FramesGallery />;
}
