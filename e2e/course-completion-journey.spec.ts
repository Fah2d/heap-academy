import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";
import { EXAMPLE_LESSON } from "../src/grader/example-lesson";
import { sql } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll, READY_MS } from "./journeys";
import { arT, arWords, t, words } from "./messages";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";
import { stackCourse } from "./stack-course";

// WP-14.2 (docs/spec/14-launch-gaps-plan.md sections 2.2 and 2.3): a short
// course of three lessons, walked by a guest and by a signed-in learner, in
// English and in Arabic. The learner passes the last lesson first, with
// lessons left: the block says how many and offers the first one not
// completed. Then the first lesson, which offers the next. Then the middle
// one, which completes the course: the block says so and goes back to the
// course, with no Next action though a lesson follows. The course page says
// the course is complete and offers review as a secondary action; the course
// list's card reads review, with no "Continue where you left off". A later
// pass of a completed course says it again. Axe and the sideways check on
// every state; each is saved for review. Runs in the `stack` project.
test.describe.configure({ timeout: 420_000 });

const WORK_PACKAGE = "WP-14.2";
const stamp = String(Date.now());
const course = stackCourse(
  `complete-${stamp}`,
  "Python basics",
  [
    { slug: "first", title: EXAMPLE_LESSON.title },
    { slug: "second", title: "Say hello again" },
    { slug: "third", title: "Say hello once more" },
  ],
  "A course made by the course completion journey.",
);
const WIDTHS = [1280, 768, 375] as const;

const LANGUAGES = [
  { code: "en", prefix: "", w: words, tr: t },
  { code: "ar", prefix: "/ar", w: arWords, tr: arT },
] as const;
type Language = (typeof LANGUAGES)[number];

const addresses = LANGUAGES.map(({ code }) => `complete-${stamp}-${code}@example.test`);

test.beforeAll(() => {
  course.write();
});

test.afterAll(() => {
  sql(`delete from public.completions where user_id in
  (select id from auth.users where email like 'complete-${stamp}-%');
delete from auth.users where email like 'complete-${stamp}-%';`);
  course.remove();
});

const lessonAddress = ({ prefix }: Language, slug: string) =>
  `${prefix}/learn/${course.slug}/${slug}`;
const output = (page: Page, { w }: Language) =>
  page.getByRole("region", { name: w.workspace.output, exact: true });

/**
 * After the pass at 1280 px: no summary or test row is cut in half by the
 * output panel's top edge, and the lesson-complete line and the action are
 * inside the panel (docs/spec/14-launch-gaps-plan.md section 2.1).
 */
async function nothingCut(page: Page, language: Language) {
  const block = output(page, language);
  const panel = await block.getByRole("tabpanel").boundingBox();
  if (panel === null) throw new Error("no panel box");
  for (const selector of ["[data-completion]", "[data-completion-action] a"]) {
    const box = await block.locator(selector).boundingBox();
    if (box === null) throw new Error(`no box for ${selector}`);
    expect(box.y, selector).toBeGreaterThanOrEqual(panel.y);
    expect(box.y + box.height, selector).toBeLessThanOrEqual(panel.y + panel.height);
  }
  const lines = await block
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
    expect(top < panel.y && bottom > panel.y, "a line cut at the top").toBe(false);
  }
}

/**
 * Opens a lesson at 1280 by 900 px, the size its first capture is saved at,
 * passes it with the example solution, and waits for the block.
 */
async function pass(page: Page, language: Language, slug: string) {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(lessonAddress(language, slug));
  await expect(page.locator("[data-python]")).toHaveAttribute("data-python", "ready", {
    timeout: READY_MS,
  });
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(EXAMPLE_LESSON.solution);
  await page.getByRole("button", { name: new RegExp(`^${language.w.workspace.check}`) }).click();
  await expect(output(page, language).locator("[data-completion-action] a")).toBeVisible();
  await nothingCut(page, language);
}

/**
 * Saves the state at each width, with axe and the sideways check at each,
 * then checks 320 px for sideways scroll.
 * The pass happened at 1280 px; when the window then narrows to 768 px, the
 * panel is brought back to the action, as the learner would scroll to it.
 * Below 768 px the Output view is a whole view and the page is saved whole.
 */
async function screens(page: Page, language: Language, name: string) {
  await page.mouse.move(0, 0);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: width === 375 ? 740 : 900 });
    // On a lesson, the layout of the width has been built: below 768 px the
    // views replace the panes, and the completion line rises into its new
    // place, which axe must not read halfway.
    await page.waitForFunction((wantPhone) => {
      const workspace = document.querySelector("[data-workspace]");
      return workspace === null || workspace.hasAttribute("data-phone") === wantPhone;
    }, width < 768);
    const action = page.locator("[data-completion-action] a");
    if (width === 768 && (await action.count()) > 0) await action.scrollIntoViewIfNeeded();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, `${name}-${language.code}`, width, { workPackage: WORK_PACKAGE });
  }
  // At 320 px the page does not scroll sideways either (plan section 5).
  await page.setViewportSize({ width: 320, height: 740 });
  await page.waitForFunction(() => {
    const workspace = document.querySelector("[data-workspace]");
    return workspace === null || workspace.hasAttribute("data-phone");
  });
  await noSidewaysScroll(page);
  await page.setViewportSize({ width: 1280, height: 900 });
}

async function walk(page: Page, language: Language, persona: "guest" | "account") {
  const { w, tr, prefix } = language;
  const block = output(page, language);
  const action = block.locator("[data-completion-action] a");
  const ending = block.locator("[data-course-ending]");
  const announcement = page.locator("[data-completion-announcement]");
  const invitation = block.locator("[data-invitation-host]");
  const nextAction = block.getByRole("link", { name: new RegExp(`^${w.workspace.next}`) });

  // 1. The last lesson in order, with the two others left.
  await pass(page, language, "third");
  await expect(ending).toHaveText(tr("workspace.lessonsLeft", { count: 2 }));
  await expect(action).toHaveText(w.catalog.common.action.continue);
  await expect(action).toHaveAttribute("href", lessonAddress(language, "first"));
  await expect(nextAction).toHaveCount(0);
  await expect(announcement).toContainText(tr("workspace.lessonsLeft", { count: 2 }));
  await expect(invitation).toHaveCount(persona === "guest" ? 1 : 0);
  await screens(page, language, `last-lesson-lessons-left-${persona}`);

  // 2. The first lesson: the next one follows, as before.
  await action.click();
  await expect(page).toHaveURL(new RegExp(`${lessonAddress(language, "first")}$`));
  await pass(page, language, "first");
  await expect(nextAction).toHaveAttribute("href", lessonAddress(language, "second"));
  await expect(ending).toHaveCount(0);

  // 3. The middle lesson completes the course: back to the course, and no
  // Next action, though the third lesson follows it.
  await pass(page, language, "second");
  const complete = tr("workspace.courseComplete", { total: 3, course: course.title });
  await expect(ending).toHaveText(complete);
  await expect(action).toHaveText(w.workspace.backToCourse);
  await expect(action).toHaveAttribute("href", `${prefix}/courses/${course.slug}`);
  await expect(nextAction).toHaveCount(0);
  await expect(announcement).toContainText(complete);
  await expect(invitation).toHaveCount(persona === "guest" ? 1 : 0);
  // No community address is set yet, so nothing stands in its place
  // (docs/spec/14-launch-gaps-plan.md section 3.4).
  await expect(page.locator("[data-completion-community]")).toHaveCount(0);
  await expect(page.getByText(w.workspace.courseCompleteCommunity)).toHaveCount(0);
  await screens(page, language, `course-complete-${persona}`);

  // 4. The course page says the course is complete; review is secondary.
  await action.click();
  await expect(page).toHaveURL(new RegExp(`${prefix}/courses/${course.slug}$`));
  const header = page.getByRole("heading", { level: 1 }).locator("xpath=ancestor::header");
  await expect(header.getByText(w.catalog.coursePage.courseCompleteShort)).toBeVisible();
  const review = header.getByRole("link", { name: w.catalog.common.action.review });
  await expect(review).toHaveAttribute("href", lessonAddress(language, "first"));
  // Secondary: a border and no fill.
  await expect(review).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await screens(page, language, `course-page-complete-${persona}`);

  // 5. The course list: the card reads review, and nothing to continue.
  await page.goto(`${prefix}/courses`);
  const card = page
    .getByRole("listitem")
    .filter({ has: page.locator(`a[href="${prefix}/courses/${course.slug}"]`) });
  await expect(card).toHaveCount(1);
  await expect(card.locator(`a[href="${lessonAddress(language, "first")}"]`)).toContainText(
    w.catalog.common.action.review,
  );
  await expect(
    page.getByRole("region", { name: w.catalog.courseList.continueHeading }),
  ).toHaveCount(0);
  await screens(page, language, `course-list-complete-${persona}`);

  // 6. A later pass of a completed course says it again.
  await pass(page, language, "third");
  await expect(block.locator("[data-completion]")).toHaveText(tr("workspace.completeAgain"));
  await expect(ending).toHaveText(complete);
  await expect(action).toHaveText(w.workspace.backToCourse);
  await expect(invitation).toHaveCount(0);
  await screens(page, language, `course-complete-again-${persona}`);
}

async function freshPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  return context.newPage();
}

async function signedIn(browser: Browser, request: APIRequestContext, address: string) {
  const page = await freshPage(browser);
  await signInWithCode(page, request, address);
  return page;
}

for (const [index, language] of LANGUAGES.entries()) {
  test(`[FR-WSP-25] [FR-CAT-02] [FR-AUTH-07] a guest finishes the course: lessons left, then the course complete (${language.code})`, async ({
    browser,
    request,
  }) => {
    await course.onSite(request, { arabic: true });
    const page = await freshPage(browser);
    await walk(page, language, "guest");
    await page.context().close();
  });

  test(`[FR-WSP-25] [FR-CAT-02] a signed-in learner finishes the course: lessons left, then the course complete (${language.code})`, async ({
    browser,
    request,
  }) => {
    await course.onSite(request, { arabic: true });
    const page = await signedIn(browser, request, addresses[index] ?? "");
    await walk(page, language, "account");
    await page.context().close();
  });
}
