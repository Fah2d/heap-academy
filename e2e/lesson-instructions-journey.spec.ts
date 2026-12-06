import { expect, type Locator, type Page, test } from "@playwright/test";
import { sql } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll, READY_MS } from "./journeys";
import { arT, arWords, t, words } from "./messages";
import { saveScreen } from "./screens";
import { ON_SITE_MS } from "./stack-course";

// WP-13.1 (docs/spec/13-lesson-declutter-plan.md section 1): the
// instructions pane of the seeded sample course, in English and Arabic, at
// 1280, 768 and 375 px. The example and its output are one panel, the task
// is its own panel with the line to print set apart, code samples have no
// copy control, hints open one at a time from a quiet control, previous and
// next end the instructions with no disabled end, and after a pass the next
// lesson is the completion block's action. A course of one lesson with no
// hints and no task heading shows none of those parts. Axe on every state;
// each is saved for review. Runs in the `stack` project.
test.describe.configure({ timeout: ON_SITE_MS + 240_000 });

const WORK_PACKAGE = "WP-13.1";
const WIDTHS = [1280, 768, 375] as const;
const COURSE = "/learn/sample-course";

const LANGUAGES = [
  {
    code: "en",
    prefix: "",
    w: words,
    tr: t,
    task: "Your task",
    output: "Good morning!",
    target: "I am learning Python.",
  },
  {
    code: "ar",
    prefix: "/ar",
    w: arWords,
    tr: arT,
    task: "مهمتك",
    output: "Good morning!",
    target: "I am learning Python.",
  },
] as const;

type Language = (typeof LANGUAGES)[number];

const python = (page: Page) => page.locator("[data-python]");
const instructions = (page: Page, { w }: Language) =>
  page.getByRole("region", { name: w.workspace.instructions });
const lessonNav = (page: Page, language: Language) =>
  instructions(page, language).getByRole("navigation", { name: language.w.workspace.lessons });

async function atRest(page: Page) {
  await expect(python(page)).toHaveAttribute("data-python", "ready", { timeout: READY_MS });
}

/** At least 44 by 44 px (NFR-A11Y-06). */
async function fullTarget(control: Locator) {
  const box = await control.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
}

/**
 * Saves the state at each width, with axe and the sideways check at each.
 * `beforePhone` shows the view that holds the state below 768 px.
 */
async function screens(page: Page, name: string, beforePhone?: () => Promise<void>) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    if (width < 768 && beforePhone !== undefined) await beforePhone();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, name, width, { workPackage: WORK_PACKAGE, fullPage: width < 768 });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

for (const language of LANGUAGES) {
  const { code, prefix, w, tr } = language;

  test(`[FR-WSP-02] [FR-WSP-11] [FR-WSP-22] the instructions of a lesson with an example and a task (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${prefix}${COURSE}/print-a-message`);
    await atRest(page);
    const pane = instructions(page, language);

    // One panel for the program and what it prints, named for both.
    const example = pane.getByRole("group", {
      name: tr("lesson.content.codeBlockWithOutput", { language: "Python" }),
    });
    await expect(example).toContainText('print("Good morning!")');
    await expect(example.getByText(w.lesson.content.output, { exact: true })).toBeVisible();
    await expect(example.locator("pre").nth(1)).toHaveText(language.output);

    // The task in its own panel, named by its heading, the line to print at 18 px.
    const task = pane.getByRole("region", { name: language.task });
    await expect(task.getByRole("heading", { level: 2, name: language.task })).toBeVisible();
    const target = task.getByText(language.target, { exact: true });
    await expect(target).toHaveCSS("font-size", "18px");
    await expect(target).toHaveCSS("direction", "ltr");

    // No copy control: the hint control is the pane's only button.
    await expect(pane.getByRole("button")).toHaveCount(1);
    await expect(pane.getByRole("button", { name: w.workspace.showHint })).toBeVisible();
    await fullTarget(pane.getByRole("button", { name: w.workspace.showHint }));

    // Previous and next end the instructions, at the bottom of the pane.
    const nav = lessonNav(page, language);
    const links = nav.getByRole("link");
    await expect(links).toHaveCount(2);
    await expect(links.first()).toHaveAccessibleName(new RegExp(`^${w.workspace.previous}: `));
    await expect(links.last()).toHaveAccessibleName(new RegExp(`^${w.workspace.next}: `));
    for (const link of await links.all()) await fullTarget(link);
    const paneBox = await pane.boundingBox();
    const navBox = await nav.boundingBox();
    expect(
      (paneBox?.y ?? 0) + (paneBox?.height ?? 0) - ((navBox?.y ?? 0) + (navBox?.height ?? 0)),
    ).toBeLessThanOrEqual(24);
    // No row of its own under the work any more.
    await expect(page.getByRole("navigation", { name: w.workspace.lessons })).toHaveCount(1);

    await page.setViewportSize({ width: 320, height: 900 });
    await noSidewaysScroll(page);
    await page.setViewportSize({ width: 1280, height: 900 });
    await screens(page, `lesson-idle-${code}`);

    // Hints, one at a time, each taking the focus.
    await pane.getByRole("button", { name: w.workspace.showHint }).click();
    await expect(page.locator(":focus")).toHaveText(
      tr("workspace.hintHeading", { index: 1, total: 3 }),
    );
    await screens(page, `lesson-hint-one-${code}`);
    await pane.getByRole("button", { name: w.workspace.showNextHint }).click();
    await pane.getByRole("button", { name: w.workspace.showNextHint }).click();
    await expect(pane.getByRole("button")).toHaveCount(0);
    await expect(page.locator(":focus")).toHaveText(
      tr("workspace.hintHeading", { index: 3, total: 3 }),
    );
    await screens(page, `lesson-hints-all-${code}`);

    // Below 768 px previous and next end the Lesson view, under the way to the code.
    await page.setViewportSize({ width: 375, height: 900 });
    const toCode = page.getByRole("button", { name: w.workspace.toCode });
    const phoneNav = lessonNav(page, language);
    await expect(toCode).toBeVisible();
    await phoneNav.scrollIntoViewIfNeeded();
    await expect(phoneNav).toBeVisible();
    const toCodeBox = await toCode.boundingBox();
    const phoneNavBox = await phoneNav.boundingBox();
    if (toCodeBox === null || phoneNavBox === null) throw new Error("No box to compare.");
    expect(phoneNavBox.y).toBeGreaterThan(toCodeBox.y + toCodeBox.height);
    await page.setViewportSize({ width: 1280, height: 900 });

    // After a pass the next lesson is the completion block's action.
    await page.locator(".cm-content").click();
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.press("Delete");
    await page.keyboard.insertText('print("I am learning Python.")\n');
    await page.getByRole("button", { name: new RegExp(`^${w.workspace.check}`) }).click();
    await expect(page.locator("[data-summary]")).toHaveText(
      tr("workspace.summary", { passed: 1, total: 1 }),
    );
    await expect(page.locator("[data-completion]")).toBeVisible();
    const output = page.getByRole("region", { name: w.workspace.output });
    const action = output.getByRole("link", { name: new RegExp(`^${w.workspace.next}: `) });
    await expect(action).toHaveAttribute("href", `${prefix}${COURSE}/print-several-lines`);
    await fullTarget(action);
    await screens(page, `lesson-passed-next-${code}`, async () => {
      await page
        .getByRole("tablist", { name: w.workspace.views })
        .getByRole("tab", { name: w.workspace.viewOutput })
        .click();
      // On a phone too, the next lesson is the Output view's action.
      await expect(
        page
          .getByRole("region", { name: w.workspace.output })
          .getByRole("link", { name: new RegExp(`^${w.workspace.next}: `) }),
      ).toBeVisible();
    });
  });

  test(`[FR-WSP-11] the first and the last lesson of the course have no link past the end (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${prefix}${COURSE}/say-hello-by-name`);
    await atRest(page);
    let nav = lessonNav(page, language);
    await expect(nav.getByRole("link")).toHaveCount(1);
    await expect(nav.getByRole("link")).toHaveAccessibleName(new RegExp(`^${w.workspace.next}: `));
    await expect(page.locator("[role='link'][aria-disabled='true']")).toHaveCount(0);
    // An example with no output stays a panel of its own.
    await expect(
      instructions(page, language).getByRole("group", {
        name: tr("lesson.content.codeBlockIn", { language: "Python" }),
      }),
    ).toBeVisible();
    await screens(page, `lesson-first-${code}`);

    await page.goto(`${prefix}${COURSE}/write-comments`);
    await atRest(page);
    nav = lessonNav(page, language);
    await expect(nav.getByRole("link")).toHaveCount(1);
    await expect(nav.getByRole("link")).toHaveAccessibleName(
      new RegExp(`^${w.workspace.previous}: `),
    );
    await expect(page.locator("[role='link'][aria-disabled='true']")).toHaveCount(0);
    await screens(page, `lesson-last-${code}`);
    // The end of the Lesson view below 1280 px, where the full-page capture
    // stops at the action bar: previous only (design review, MINOR 8).
    for (const width of [768, 375] as const) {
      await page.setViewportSize({ width, height: 900 });
      // Below 768 px the workspace is built again as the phone's views.
      if (width < 768) {
        await expect(page.locator("[data-workspace]")).toHaveAttribute("data-phone", "lesson");
      } else {
        await expect(page.locator("[data-phone]")).toHaveCount(0);
      }
      const end = lessonNav(page, language);
      await expect(end.getByRole("link")).toHaveCount(1);
      // Centred, so a phone's fixed action bar does not cover it.
      await end.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
      });
      await expect(end).toBeInViewport({ ratio: 1 });
      await expect(end.getByRole("link")).toHaveAccessibleName(
        new RegExp(`^${w.workspace.previous}: `),
      );
      await saveScreen(page, `lesson-last-end-${code}`, width, {
        workPackage: WORK_PACKAGE,
        fullPage: false,
      });
    }
  });
}

// A course of one lesson with no hints and no task heading.
const PLAIN = "declutter-plain";
const PLAIN_MD =
  '## Print a greeting\n\n`print()` shows a line of text.\n\n```python\nprint("Hi")\n```\n\nPrint a greeting of your own.\n';

function removePlain() {
  const id = `(select id from public.courses where slug = '${PLAIN}')`;
  sql(`delete from public.lessons where course_id = ${id};
delete from public.chapters where course_id = ${id};
delete from public.courses where slug = '${PLAIN}';`);
}

test.describe("a lesson with no hints and no task heading", () => {
  test.beforeAll(() => {
    removePlain();
    sql(`do $journey$
declare
  course uuid := gen_random_uuid();
  chapter uuid := gen_random_uuid();
  lesson uuid;
begin
  insert into public.courses (id, slug, title, summary) values (
    course, '${PLAIN}', 'Plain lesson', 'One lesson with no hints and no task heading.');
  insert into public.chapters (id, course_id, title) values (chapter, course, 'Plain');
  insert into public.lessons (course_id, chapter_id, slug, title, position)
    values (course, chapter, 'greet', 'Print a greeting', 0)
    returning id into lesson;
  perform public.save_lesson(
    lesson, (select updated_at from public.lessons where id = lesson), chapter,
    'greet', 'Print a greeting', 0, 10,
    $md$${PLAIN_MD}$md$,
    $json$[]$json$,
    $py$# Write your code below this line.
$py$,
    $json$[{"id": "prints", "name": "Prints Hi", "stdin": "", "expected": "Hi"}]$json$,
    $py$print("Hi")
$py$,
    $json$[{"label": "prints nothing", "code": "pass\\n"}]$json$,
    true);
  update public.lessons set status = 'published' where id = lesson;
  update public.courses set status = 'published' where id = course;
end;
$journey$;`);
  });

  test.afterAll(() => {
    removePlain();
  });

  for (const language of LANGUAGES) {
    const { code, prefix, w, tr } = language;

    test(`[FR-WSP-22] renders as before, with no task panel, no hint control and no navigation (${code})`, async ({
      page,
      request,
    }) => {
      await expect
        .poll(async () => (await request.get(`${prefix}/learn/${PLAIN}/greet`)).status(), {
          timeout: ON_SITE_MS,
          intervals: [1_000],
        })
        .toBe(200);
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${prefix}/learn/${PLAIN}/greet`);
      await atRest(page);
      const pane = instructions(page, language);
      await expect(pane.getByRole("heading", { name: "Print a greeting" })).toBeVisible();
      await expect(pane.getByRole("region")).toHaveCount(0);
      await expect(pane.getByRole("button")).toHaveCount(0);
      await expect(page.getByRole("navigation", { name: w.workspace.lessons })).toHaveCount(0);
      await expect(
        pane.getByRole("group", { name: tr("lesson.content.codeBlockIn", { language: "Python" }) }),
      ).toBeVisible();
      await screens(page, `lesson-no-task-no-hints-${code}`);
    });
  }
});
