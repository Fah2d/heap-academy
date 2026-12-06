import { lessonShown } from "@/features/catalog";
import { SiteFooter } from "@/features/shell";

type Params = Promise<{ course: string; lesson: string }>;

// The lesson workspace has no footer, at any width
// (docs/spec/13-lesson-declutter-plan.md section 2.7). Where the address
// shows the not-found or error page, the footer is there as on every page.
export default async function WorkspaceFooter({ params }: { params: Params }) {
  return (await lessonShown(params)) ? null : <SiteFooter />;
}
