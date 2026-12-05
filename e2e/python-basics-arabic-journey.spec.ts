import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { sql } from "./admin-helpers";
import { arT, arWords } from "./messages";
import { noAxeViolations, READY_MS } from "./journeys";
import { saveScreen } from "./screens";
import { ON_SITE_MS } from "./stack-course";

// WP-11.3 (docs/spec/11-arabic-and-catalog-plan.md section 4): the Python
// basics course as production has it, in English only, from the files in
// content/python-basics; then the data migration's function writes its
// Arabic, as the deploy does. Every lesson page under /ar then shows its
// Arabic title and no "not translated" notice, and the course card is in
// Arabic. Axe on each screen captured; three lessons and the card at 375 and
// 1280 px. Runs in the `stack` project. The local seed has no course with
// this slug, so the journey writes it and removes it.
test.describe.configure({ timeout: ON_SITE_MS + 180_000 });

const WORK_PACKAGE = "WP-11.3";
const SLUG = "python-basics";
const root = join(import.meta.dirname, "..", "content", "python-basics");

type LessonFile = {
  title: string;
  title_ar: string;
  slug: string;
  xp: number;
  instructions_md: string;
  hints: string[];
  starter_code: string;
  solution_code: string;
  wrong_answers: { label: string; code: string }[];
  tests: Record<string, unknown>[];
};
type CourseFile = {
  title: string;
  title_ar: string;
  summary: string;
  summary_ar: string;
  outcomes: string[];
  chapters: { title: string; summary: string; lessons: string[] }[];
};

const read = <T>(path: string): T => JSON.parse(readFileSync(join(root, path), "utf8")) as T;
const course = read<CourseFile>("course.json");
const chapters = course.chapters.map((chapter) => ({
  ...chapter,
  files: chapter.lessons.map((path) => read<LessonFile>(path)),
}));
const lessons = chapters.flatMap((chapter) => chapter.files);

/** The lesson as production stores it before the migration: English only. */
function lessonStatements(lesson: LessonFile, position: number): string {
  const tests = lesson.tests.map(({ name_ar: _name, hint_ar: _hint, ...test }) => test);
  return `
  insert into public.lessons (course_id, chapter_id, slug, title, position)
    values (course, chapter, '${lesson.slug}', $t$${lesson.title}$t$, ${String(position)})
    returning id into lesson;
  perform public.save_lesson(
    lesson, (select updated_at from public.lessons where id = lesson), chapter,
    '${lesson.slug}', $t$${lesson.title}$t$, ${String(position)}, ${String(lesson.xp)},
    $md$${lesson.instructions_md}$md$,
    $json$${JSON.stringify(lesson.hints)}$json$,
    $py$${lesson.starter_code}$py$,
    $json$${JSON.stringify(tests)}$json$,
    $py$${lesson.solution_code}$py$,
    $json$${JSON.stringify(lesson.wrong_answers)}$json$,
    true);
  update public.lessons set status = 'published' where id = lesson;`;
}

function remove() {
  const id = `(select id from public.courses where slug = '${SLUG}')`;
  sql(`delete from public.lessons where course_id = ${id};
delete from public.chapters where course_id = ${id};
delete from public.courses where slug = '${SLUG}';`);
}

test.beforeAll(() => {
  remove();
  sql(`do $journey$
declare
  course uuid := gen_random_uuid();
  chapter uuid;
  lesson uuid;
begin
  insert into public.courses (id, slug, title, summary, outcomes) values (
    course, '${SLUG}', $t$${course.title}$t$, $t$${course.summary}$t$,
    $json$${JSON.stringify(course.outcomes)}$json$);
  ${chapters
    .map(
      (chapter, place) => `
  insert into public.chapters (course_id, title, summary, position)
    values (course, $t$${chapter.title}$t$, $t$${chapter.summary}$t$, ${String(place)})
    returning id into chapter;
  ${chapter.files.map((lesson, position) => lessonStatements(lesson, position)).join("\n")}`,
    )
    .join("\n")}
  update public.courses set status = 'published' where id = course;
end;
$journey$;
select private.python_basics_arabic();`);
});

test.afterAll(() => {
  remove();
});

test("[NFR-I18N-04] every Python basics lesson under /ar is in Arabic, and so is its course card", async ({
  page,
  request,
}) => {
  // The course list is cached for a minute in each language.
  await expect
    .poll(
      async () => {
        const [list, coursePage] = await Promise.all([
          request.get("/ar/courses"),
          request.get(`/ar/courses/${SLUG}`),
        ]);
        return [(await list.text()).includes(course.title_ar), coursePage.status()];
      },
      { timeout: ON_SITE_MS, intervals: [1_000] },
    )
    .toEqual([true, 200]);

  for (const lesson of lessons) {
    const response = await page.goto(`/ar/learn/${SLUG}/${lesson.slug}`);
    expect(response?.status(), lesson.slug).toBe(200);
    await expect(page.locator("[data-lesson-bar] h1"), lesson.slug).toHaveText(lesson.title_ar);
    await expect(page.getByText(arWords.workspace.untranslated), lesson.slug).toHaveCount(0);
  }

  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ar/courses");
    const card = page.getByRole("listitem").filter({ hasText: course.title_ar });
    await expect(card.getByText(course.summary_ar, { exact: true })).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "course-card-ar", width, { workPackage: WORK_PACKAGE, element: card });

    for (const slug of ["print-a-message", "more-choices-with-elif", "return-a-value"]) {
      const lesson = lessons.find((candidate) => candidate.slug === slug);
      if (lesson === undefined) throw new Error(`No lesson ${slug} in the files.`);
      await page.goto(`/ar/learn/${SLUG}/${slug}`);
      await expect(page.locator("[data-lesson-bar] h1")).toHaveText(lesson.title_ar);
      await expect(page.getByText(arWords.workspace.untranslated)).toHaveCount(0);
      // Python has loaded, so the screen shows the lesson at rest.
      await expect(page.locator("[data-python]")).toHaveAttribute("data-python", "ready", {
        timeout: READY_MS,
      });
      await noAxeViolations(page);
      await saveScreen(page, `lesson-${slug}-ar`, width, { workPackage: WORK_PACKAGE });
    }

    // Checked with its solution: the test names in Arabic, code left to right.
    const lesson = lessons.find((candidate) => candidate.slug === "return-a-value");
    if (lesson === undefined) throw new Error("No lesson return-a-value in the files.");
    if (width < 768) await page.getByRole("tab", { name: arWords.workspace.viewCode }).click();
    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Delete");
    await page.keyboard.insertText(lesson.solution_code);
    await page.getByRole("button", { name: new RegExp(`^${arWords.workspace.check}`) }).click();
    const total = lesson.tests.length;
    await expect(
      page.getByRole("heading", { name: arT("workspace.summary", { passed: total, total }) }),
    ).toBeVisible();
    for (const testCase of lesson.tests) {
      await expect(page.getByText(String(testCase["name_ar"]).replaceAll("`", ""))).toBeVisible();
    }
    // The code at the start of an Arabic test name stays left to right.
    const code = page.locator("[data-test-status] code", { hasText: "area(3, 4)" });
    expect(await code.evaluate((element) => getComputedStyle(element).direction)).toBe("ltr");
    await noAxeViolations(page);
    await saveScreen(page, "lesson-return-a-value-checked-ar", width, {
      workPackage: WORK_PACKAGE,
    });
  }
});
