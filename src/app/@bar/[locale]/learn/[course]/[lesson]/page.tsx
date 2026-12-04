import { CoursesNavLink, lessonBar, LessonBarProgress } from "@/features/catalog";
import { LessonBar, SiteBar } from "@/features/shell";

type Params = Promise<{ course: string; lesson: string }>;

// The workspace's compact bar (docs/spec/10-redesign-plan.md section 3), or
// the usual header where the address shows the not-found or error page.
export default async function WorkspaceBar({ params }: { params: Params }) {
  const bar = await lessonBar(params);
  if (bar === null) return <SiteBar navigation={<CoursesNavLink />} />;
  const { lessons, ...words } = bar;
  return <LessonBar {...words} progress={<LessonBarProgress lessons={lessons} />} />;
}
