import { readFileSync } from "node:fs";
import { join } from "node:path";
import { request as apiRequest, type Browser, expect, type Page, test } from "@playwright/test";
import { sql } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll, READY_MS } from "./journeys";
import { arWords, words } from "./messages";
import { saveScreen } from "./screens";
import { ON_SITE_MS } from "./stack-course";

// WP-14.2 (docs/spec/14-launch-gaps-plan.md section 2.1): after a pass, with
// no scroll by the learner, the completion block's action and its
// lesson-complete line lie wholly inside the output panel's visible box, and
// no line is cut through by the panel's top edge, at 1024 by 768, 1280 by
// 800 and 1440 by 900, for a lesson with one test, one with two, and one with
// four, the most any lesson of the Python basics course has, in English and
// in Arabic. Each
// pass is a guest's first, in a browser of its own, so the block is at its
// tallest: the completion line, the action and the invitation to save
// progress. The three lessons come from content/python-basics with their
// Arabic, in a course of their own. Runs in the `stack` project.
test.describe.configure({ timeout: ON_SITE_MS + 600_000 });

const WORK_PACKAGE = "WP-14.2";
const stamp = String(Date.now());
const SLUG = `in-view-${stamp}`;
const root = join(import.meta.dirname, "..", "content", "python-basics");

type LessonFile = {
  title: string;
  title_ar: string;
  slug: string;
  xp: number;
  instructions_md: string;
  instructions_md_ar: string;
  hints: string[];
  hints_ar: string[];
  starter_code: string;
  solution_code: string;
  wrong_answers: { label: string; code: string }[];
  tests: Record<string, unknown>[];
};

const read = (path: string): LessonFile =>
  JSON.parse(readFileSync(join(root, path), "utf8")) as LessonFile;
// One test, two tests, and four, the most a Python basics lesson has.
const LESSONS = [
  read("01-say-something/01-print-a-message.json"),
  read("02-remember-things/01-make-a-variable.json"),
  read("04-decide/03-more-choices-with-elif.json"),
];
const SIZES = [
  { width: 1024, height: 768 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
] as const;
const LANGUAGES = [
  { code: "en", prefix: "", w: words },
  { code: "ar", prefix: "/ar", w: arWords },
] as const;

function lessonStatements(lesson: LessonFile, position: number): string {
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
    $json$${JSON.stringify(lesson.tests)}$json$,
    $py$${lesson.solution_code}$py$,
    $json$${JSON.stringify(lesson.wrong_answers)}$json$,
    true);
  update public.lessons set
    title_ar = $t$${lesson.title_ar}$t$,
    instructions_md_ar = $md$${lesson.instructions_md_ar}$md$,
    hints_ar = $json$${JSON.stringify(lesson.hints_ar)}$json$,
    status = 'published'
    where id = lesson;`;
}

function remove() {
  const id = `(select id from public.courses where slug = '${SLUG}')`;
  sql(`delete from public.lessons where course_id = ${id};
delete from public.chapters where course_id = ${id};
delete from public.courses where slug = '${SLUG}';`);
}

test.beforeAll(() => {
  sql(`do $journey$
declare
  course uuid := gen_random_uuid();
  chapter uuid := gen_random_uuid();
  lesson uuid;
begin
  insert into public.courses (id, slug, title, summary, title_ar, summary_ar) values (
    course, '${SLUG}', 'Python basics', 'A course made by the completion journey.',
    $t$أساسيات Python$t$, $t$دورة كتبتها رحلة الإكمال.$t$);
  insert into public.chapters (id, course_id, title, title_ar, position)
    values (chapter, course, 'First steps', $t$الخطوات الأولى$t$, 0);
  ${LESSONS.map((lesson, position) => lessonStatements(lesson, position)).join("\n")}
  update public.courses set status = 'published' where id = course;
end;
$journey$;`);
});

test.afterAll(() => {
  remove();
});

/** Waits until every lesson answers 200 in both languages, each asked with no cookie. */
async function onSite() {
  const { baseURL } = test.info().project.use;
  const alone = async (path: string) => {
    const context = await apiRequest.newContext(baseURL === undefined ? {} : { baseURL });
    try {
      return (await context.get(path, { maxRedirects: 0 })).status();
    } finally {
      await context.dispose();
    }
  };
  const addresses = LESSONS.flatMap((lesson) => [
    `/learn/${SLUG}/${lesson.slug}`,
    `/ar/learn/${SLUG}/${lesson.slug}`,
  ]);
  await expect
    .poll(() => Promise.all(addresses.map(alone)), { timeout: ON_SITE_MS, intervals: [1_000] })
    .toEqual(addresses.map(() => 200));
}

async function passAsNewGuest(
  browser: Browser,
  address: string,
  size: (typeof SIZES)[number],
  lesson: LessonFile,
  check: string,
): Promise<Page> {
  const context = await browser.newContext({ viewport: size });
  const page = await context.newPage();
  await page.goto(address);
  await expect(page.locator("[data-python]")).toHaveAttribute("data-python", "ready", {
    timeout: READY_MS,
  });
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(lesson.solution_code);
  await page.getByRole("button", { name: new RegExp(`^${check}`) }).click();
  return page;
}

test("[FR-WSP-24] after a pass the action is in the output panel's view, at three sizes, for one, two and four tests, in both languages", async ({
  browser,
}) => {
  await onSite();
  for (const { code, prefix, w } of LANGUAGES) {
    for (const size of SIZES) {
      for (const lesson of LESSONS) {
        const label = `${code} ${String(size.width)}x${String(size.height)} ${lesson.slug}`;
        const page = await passAsNewGuest(
          browser,
          `${prefix}/learn/${SLUG}/${lesson.slug}`,
          size,
          lesson,
          w.workspace.check,
        );
        const output = page.getByRole("region", { name: w.workspace.output, exact: true });
        const action = output.locator("[data-completion-action] a");
        await expect(action, label).toBeVisible();
        // The invitation ends the block: it is a guest's first pass.
        await expect(output.locator("[data-invitation-host]"), label).toBeAttached();
        await expect(page.locator("[data-workspace]"), label).toHaveAttribute(
          "data-output",
          "passed",
        );
        // The scroll has happened at once; nothing glides.
        const panelBox = await output.getByRole("tabpanel").boundingBox();
        if (panelBox === null) throw new Error(`${label}: no panel box`);
        // The action and the lesson-complete line lie wholly inside the panel.
        for (const [part, locator] of [
          ["action", action],
          ["lesson-complete line", output.locator("[data-completion]")],
        ] as const) {
          const box = await locator.boundingBox();
          if (box === null) throw new Error(`${label}: no ${part} box`);
          const where = `${label} ${part}`;
          expect(box.y, where).toBeGreaterThanOrEqual(panelBox.y);
          expect(box.y + box.height, where).toBeLessThanOrEqual(panelBox.y + panelBox.height);
          expect(box.x, where).toBeGreaterThanOrEqual(panelBox.x);
          expect(box.x + box.width, where).toBeLessThanOrEqual(panelBox.x + panelBox.width);
        }
        // No summary or row is left cut through by the panel's top edge.
        const lines = await output
          .locator("[data-summary], li[data-test-status]")
          .evaluateAll((elements) =>
            elements.map((element) => {
              // The summary and its progress bar count as one line.
              const end = element.hasAttribute("data-summary")
                ? (element.nextElementSibling ?? element)
                : element;
              return {
                top: element.getBoundingClientRect().top,
                bottom: end.getBoundingClientRect().bottom,
              };
            }),
          );
        for (const { top, bottom } of lines) {
          expect(top < panelBox.y && bottom > panelBox.y, `${label}: a line cut at the top`).toBe(
            false,
          );
        }
        await noSidewaysScroll(page);
        await noAxeViolations(page);
        // The pointer leaves Check, where the action may now sit, so the
        // capture shows the action at rest, not hovered.
        await page.mouse.move(0, 0);
        await saveScreen(
          page,
          `pass-in-view-${String(lesson.tests.length)}-tests-${String(size.height)}-${code}`,
          size.width,
          { workPackage: WORK_PACKAGE, fullPage: false },
        );
        await page.context().close();
      }
    }
  }
});
