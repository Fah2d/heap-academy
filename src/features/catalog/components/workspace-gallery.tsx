import { getTranslations } from "next-intl/server";
import { renderMarkdown } from "@/content/markdown";
import { parseLessonId } from "@/domain/ids";
import { galleryLinks } from "@/features/shell";
import { LessonContent, Workspace } from "@/features/workspace";
import { EXAMPLE_LESSON } from "@/grader/example-lesson";
import { requestNonce } from "@/infrastructure/http/nonce";
import { workspaceGallery as words } from "@/messages/gallery";
import { coursePath } from "../paths";
import type { LessonBarData } from "./lesson-page";

// A fixed ID for the example lesson, so its completion is kept across visits.
const EXAMPLE_LESSON_ID = parseLessonId("00000000-0000-4000-8000-00000000e001");
/** What the example lesson earns, as a seeded lesson would. */
const EXAMPLE_LESSON_XP = 10;
// The lessons around it have no page here; their IDs only make the course's
// order whole, so a pass offers the next lesson, as in a real course.
const PREVIOUS_LESSON_ID = "00000000-0000-4000-8000-00000000e000";
const NEXT_LESSON_ID = "00000000-0000-4000-8000-00000000e002";

/**
 * The development-only workspace page (`/dev/workspace`): the example lesson
 * of docs/spec/04-content-system.md section 7 in the real workspace, with no
 * database read, so the browser journeys J-2, J-3 and J-4 run without the
 * local stack. Previous and next name lessons that do not exist here. With
 * `?links=` naming a state of the links gallery, the course-complete block
 * offers that state's community address (docs/spec/14-launch-gaps-plan.md
 * section 3.4).
 */
export async function WorkspaceGallery({ links }: { links?: string | undefined } = {}) {
  if (EXAMPLE_LESSON_ID === undefined) throw new Error("gallery: the example lesson's ID");
  return (
    <Workspace
      lesson={{
        id: EXAMPLE_LESSON_ID,
        xp: EXAMPLE_LESSON_XP,
        course: { slug: words.courseSlug, title: words.courseTitle },
        slug: words.lessonSlug,
        title: EXAMPLE_LESSON.title,
        starterCode: EXAMPLE_LESSON.starter,
        hints: EXAMPLE_LESSON.hints,
        tests: EXAMPLE_LESSON.testCases,
        neighbours: { previous: words.previous, next: words.next },
        courseLessons: [
          { id: PREVIOUS_LESSON_ID, slug: words.previous.slug },
          { id: EXAMPLE_LESSON_ID, slug: words.lessonSlug },
          { id: NEXT_LESSON_ID, slug: words.next.slug },
        ],
      }}
      nonce={await requestNonce()}
      community={galleryLinks(links)?.community ?? undefined}
      instructions={<LessonContent document={renderMarkdown(EXAMPLE_LESSON.instructions)} />}
    />
  );
}

/** The gallery's compact bar, as the real workspace's (`lessonBar`), with no progress. */
export async function workspaceGalleryBar(): Promise<Omit<LessonBarData, "lessons">> {
  const t = await getTranslations("workspace");
  return {
    breadcrumbLabel: t("breadcrumbLabel"),
    course: { href: coursePath(words.courseSlug), title: words.courseTitle, language: {} },
    chapter: { title: words.chapterTitle, language: {} },
    place: t("lessonPlace", { lesson: 1, total: 1 }),
    title: EXAMPLE_LESSON.title,
    titleLanguage: {},
  };
}
