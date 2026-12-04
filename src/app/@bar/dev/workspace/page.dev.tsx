import { workspaceGalleryBar } from "@/features/catalog";
import { LessonBar } from "@/features/shell";

// Development only, as the workspace gallery it heads (`.dev.tsx`).
export default async function WorkspaceGalleryBar() {
  const bar = await workspaceGalleryBar();
  return <LessonBar back={bar.back} title={bar.title} />;
}
