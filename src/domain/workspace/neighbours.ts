// The lessons before and after one lesson in its course's order, across
// chapters (FR-WSP-11). At an end of a course the missing direction is null,
// and the workspace shows no link for it.

export type LessonLink = {
  slug: string;
  title: string;
  /** The language the title is in, where the course may mix languages (NFR-I18N-04). */
  lang?: "en" | "ar";
};

export type Neighbours = { previous: LessonLink | null; next: LessonLink | null };

/** The neighbours of `slug`, or undefined when the course has no such lesson. */
export function lessonNeighbours(
  chapters: readonly { lessons: readonly LessonLink[] }[],
  slug: string,
): Neighbours | undefined {
  const lessons = chapters.flatMap((chapter) => chapter.lessons);
  const index = lessons.findIndex((lesson) => lesson.slug === slug);
  if (index === -1) return undefined;
  const link = (at: number): LessonLink | null => {
    const lesson = lessons[at];
    if (lesson === undefined) return null;
    return lesson.lang === undefined
      ? { slug: lesson.slug, title: lesson.title }
      : { slug: lesson.slug, title: lesson.title, lang: lesson.lang };
  };
  return { previous: link(index - 1), next: link(index + 1) };
}

/** Where a lesson sits: its chapter, and its place among that chapter's lessons, from 0. */
export type LessonPlace = { chapterIndex: number; lessonIndex: number; lessonCount: number };

/** The place of `slug` in its course, or undefined when the course has no such lesson. */
export function lessonPlace(
  chapters: readonly { lessons: readonly { slug: string }[] }[],
  slug: string,
): LessonPlace | undefined {
  for (const [chapterIndex, chapter] of chapters.entries()) {
    const lessonIndex = chapter.lessons.findIndex((lesson) => lesson.slug === slug);
    if (lessonIndex !== -1) {
      return { chapterIndex, lessonIndex, lessonCount: chapter.lessons.length };
    }
  }
  return undefined;
}
