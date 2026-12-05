import { expect, test, type Page } from "@playwright/test";
import { arT, arWords, words } from "./messages";
import { noAxeViolations, READY_MS, type Target } from "./journeys";
import { ON_SITE_MS, stackCourse } from "./stack-course";

// J-14 "Arabic learner" (docs/spec/10-redesign-plan.md section 5, WP-10.2):
// the learner opens /ar, switches language both ways on the same page, opens
// a lesson written in Arabic, runs it and checks it, reads the Arabic test
// names, then opens a lesson with no Arabic and sees the notice. Axe on each
// screen in Arabic. Runs in the `stack` project, with the seed's sample
// course, on the production build. Every seeded lesson has its Arabic since
// WP-11.3, so the lesson with none is in a course the journey writes
// (docs/spec/11-arabic-and-catalog-plan.md section 4).
test.describe.configure({ timeout: 120_000 });

const COURSE = "/courses/sample-course";
const TRANSLATED = "/learn/sample-course/say-hello-by-name";
const stamp = String(Date.now());
const english = stackCourse(
  `j14-english-${stamp}`,
  `J-14 English ${stamp}`,
  [{ slug: "leave-a-comment", title: "Leave a comment" }],
  "A course with no Arabic, for J-14.",
);
const [untranslated] = english.lessons as [Target];

test.beforeAll(() => {
  english.write();
});

test.afterAll(() => {
  english.remove();
});
const SOLUTION = 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n';

const python = (page: Page) => page.locator("[data-python]");
const editor = (page: Page) => page.locator(".cm-content");
const consoleOutput = (page: Page) => page.getByTestId("console-output");
const lessonBar = (page: Page) => page.locator("[data-lesson-bar]");
const button = (page: Page, label: string) =>
  page.getByRole("button", { name: new RegExp(`^${label}`) });

async function expectDocument(page: Page, lang: "en" | "ar") {
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
  await expect(page.locator("html")).toHaveAttribute("dir", lang === "ar" ? "rtl" : "ltr");
}

async function chosenLocale(page: Page): Promise<string | undefined> {
  const cookies = await page.context().cookies();
  return cookies.find((cookie) => cookie.name === "NEXT_LOCALE")?.value;
}

test("[NFR-I18N-03] [NFR-I18N-04] [NFR-A11Y-02] J-14: an Arabic learner switches language, runs and checks a lesson in Arabic, and is told when a lesson has no Arabic", async ({
  page,
  request,
}) => {
  // The journey's own course reaches the cached course lists within a
  // minute: the wait for it is added to the journey's own budget.
  test.setTimeout(ON_SITE_MS + 120_000);
  await english.onSite(request, { arabic: true });
  await page.setViewportSize({ width: 1280, height: 900 });

  // The home page in Arabic.
  await page.goto("/ar");
  await expectDocument(page, "ar");
  await expect(
    page.getByRole("heading", { level: 1, name: arWords.catalog.home.heading }),
  ).toBeVisible();
  await noAxeViolations(page);

  // The course, from its card.
  await page.getByRole("link", { name: "دورة نموذجية", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/ar${COURSE}$`));
  await expect(page.getByRole("heading", { level: 1, name: "دورة نموذجية" })).toBeVisible();
  await noAxeViolations(page);

  // To English on the same page, and the choice is kept.
  await page.getByRole("link", { name: arWords.shell.languageSwitch }).click();
  await expect(page).toHaveURL(new RegExp(`127\\.0\\.0\\.1:\\d+${COURSE}$`));
  await expectDocument(page, "en");
  await expect(page.getByRole("heading", { level: 1, name: "Sample course" })).toBeVisible();
  expect(await chosenLocale(page)).toBe("en");

  // And back to Arabic on the same page.
  await page.getByRole("link", { name: words.shell.languageSwitch }).click();
  await expect(page).toHaveURL(new RegExp(`/ar${COURSE}$`));
  await expectDocument(page, "ar");
  expect(await chosenLocale(page)).toBe("ar");
  await noAxeViolations(page);

  // A lesson written in Arabic: its title and its place in the lesson bar.
  await page.getByRole("link", { name: "سلّم على الشخص باسمه" }).click();
  await expect(page).toHaveURL(new RegExp(`/ar${TRANSLATED}$`));
  await expect(lessonBar(page).locator("h1")).toHaveText("سلّم على الشخص باسمه");
  const breadcrumb = page.getByRole("navigation", { name: arWords.workspace.breadcrumbLabel });
  await expect(breadcrumb.getByRole("link", { name: "دورة نموذجية" })).toBeVisible();
  await expect(page.getByText(arWords.workspace.untranslated)).toHaveCount(0);
  await noAxeViolations(page);

  // Run: the program asks for the name, and the console answers in English,
  // as Python prints it.
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(SOLUTION);
  await expect(python(page)).toHaveAttribute("data-python", "ready", { timeout: READY_MS });
  await button(page, arWords.workspace.run).click();
  const answer = page.getByLabel("What is your name?");
  await expect(answer).toBeFocused();
  // Check waits while the program runs; axe measures its settled colours.
  await expect(button(page, arWords.workspace.check)).toBeDisabled();
  await noAxeViolations(page);
  await answer.fill("Sara");
  await answer.press("Enter");
  await expect(consoleOutput(page)).toHaveText("What is your name? Sara\nHello, Sara!\n");
  // Check is back once the run ends; axe measures its settled colours.
  await expect(button(page, arWords.workspace.check)).toBeEnabled();
  await noAxeViolations(page);

  // Check: both tests pass, named in Arabic.
  await button(page, arWords.workspace.check).click();
  await expect(
    page.getByRole("heading", { name: arT("workspace.summary", { passed: 2, total: 2 }) }),
  ).toBeVisible();
  await expect(page.getByText("يسلّم على سارة باسمها")).toBeVisible();
  await expect(page.getByText("يعمل مع اسم آخر")).toBeVisible();
  await noAxeViolations(page);

  // A lesson with no Arabic: English, in its own block, under the notice.
  await page.goto(`/ar${untranslated.address}`);
  await expectDocument(page, "ar");
  await expect(page.getByText(arWords.workspace.untranslated)).toBeVisible();
  const title = lessonBar(page).locator("h1 > span");
  await expect(title).toHaveText(untranslated.title);
  await expect(title).toHaveAttribute("lang", "en");
  // The English title starts where the Arabic breadcrumb starts, on the right.
  const right = (locator: typeof title) =>
    locator.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().right;
    });
  expect(
    (await right(title)) -
      (await right(
        page
          .getByRole("navigation", { name: arWords.workspace.breadcrumbLabel })
          .locator("li")
          .first(),
      )),
  ).toBeCloseTo(0, -1);
  await noAxeViolations(page);
});
