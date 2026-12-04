import { expect, test, type Page } from "@playwright/test";
import { arT, arWords, t, words } from "./messages";
import { noAxeViolations, READY_MS } from "./journeys";
import { saveScreen } from "./screens";

// WP-10.3 (docs/spec/10-redesign-plan.md section 4.2): content in two
// languages on the production build, with the seed's sample course. On /ar a
// lesson with Arabic shows its Arabic title, instructions and test names; a
// lesson with none is shown in English, in its own left-to-right block, under
// one line that says so. Code and expected output are never translated. The
// same lessons on the English addresses are English, with no notice. Axe on
// each screen; screens at 375, 768 and 1280 px. Runs in the `stack` project.
test.describe.configure({ timeout: 120_000 });

const WORK_PACKAGE = "WP-10.3";
const TRANSLATED = "/learn/sample-course/say-hello-by-name";
const UNTRANSLATED = "/learn/sample-course/write-comments";
const SOLUTION = 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n';

const python = (page: Page) => page.locator("[data-python]");
const editor = (page: Page) => page.locator(".cm-content");
const lessonBarTitle = (page: Page) => page.locator("[data-lesson-bar] h1");

async function check(page: Page, phone: boolean, viewCode: string, checkLabel: string) {
  if (phone) await page.getByRole("tab", { name: viewCode }).click();
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(SOLUTION);
  await expect(python(page)).toHaveAttribute("data-python", "ready", { timeout: READY_MS });
  await page.getByRole("button", { name: new RegExp(`^${checkLabel}`) }).click();
}

for (const width of [375, 768, 1280]) {
  const phone = width < 768;

  test(`[NFR-I18N-01] [NFR-I18N-03] at ${String(width)} px a lesson with Arabic is shown in Arabic on /ar, test names included`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/ar${TRANSLATED}`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(lessonBarTitle(page)).toHaveText("حيِّ شخصًا باسمه");
    await expect(lessonBarTitle(page)).not.toHaveAttribute("lang", /.+/);
    await expect(page.getByRole("heading", { name: "اسأل ثم أجب" })).toBeVisible();
    await expect(page.getByText(arWords.workspace.untranslated)).toHaveCount(0);
    // Code in Arabic instructions stays code, left to right.
    const sample = page.locator("pre", { hasText: 'name = input("What is your name? ")' });
    await expect(sample).toBeVisible();
    expect(await sample.evaluate((element) => getComputedStyle(element).direction)).toBe("ltr");
    await noAxeViolations(page);
    await saveScreen(page, "lesson-translated-ar", width, { workPackage: WORK_PACKAGE });

    await check(page, phone, arWords.workspace.viewCode, arWords.workspace.check);
    await expect(
      page.getByRole("heading", { name: arT("workspace.summary", { passed: 2, total: 2 }) }),
    ).toBeVisible();
    await expect(page.getByText("يحيّي سارة باسمها")).toBeVisible();
    await expect(page.getByText("يعمل مع اسم آخر")).toBeVisible();
    // The tests pane scrolls inside itself; the screen shows the names.
    await page.getByText("يعمل مع اسم آخر").scrollIntoViewIfNeeded();
    await noAxeViolations(page);
    await saveScreen(page, "lesson-translated-ar-checked", width, { workPackage: WORK_PACKAGE });
  });

  test(`[NFR-I18N-01] [NFR-I18N-03] at ${String(width)} px a lesson with no Arabic is shown in English on /ar, under a notice`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/ar${UNTRANSLATED}`);
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.getByText(arWords.workspace.untranslated)).toBeVisible();
    await expect(lessonBarTitle(page)).toHaveText("Leave a comment");
    await expect(lessonBarTitle(page)).toHaveAttribute("lang", "en");
    await expect(lessonBarTitle(page)).toHaveAttribute("dir", "ltr");
    // The English instructions sit in one block marked as English, left to right.
    const block = page.locator('[lang="en"][dir="ltr"]', {
      has: page.getByRole("heading", { name: "Notes for people" }),
    });
    await expect(block).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "lesson-untranslated-ar", width, { workPackage: WORK_PACKAGE });
  });
}

test("[NFR-I18N-01] the English addresses show the English texts and no notice", async ({
  page,
}) => {
  await page.goto(TRANSLATED);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(lessonBarTitle(page)).toHaveText("Say hello by name");
  await expect(page.getByRole("heading", { name: "Ask, then answer" })).toBeVisible();
  await expect(page.getByText(words.workspace.untranslated)).toHaveCount(0);
  await check(page, false, words.workspace.viewCode, words.workspace.check);
  await expect(
    page.getByRole("heading", { name: t("workspace.summary", { passed: 2, total: 2 }) }),
  ).toBeVisible();
  await expect(page.getByText("Greets Sara by name")).toBeVisible();
  await expect(page.getByText("يحيّي سارة باسمها")).toHaveCount(0);

  await page.goto(UNTRANSLATED);
  await expect(page.getByText(words.workspace.untranslated)).toHaveCount(0);
});

test("[NFR-I18N-01] [NFR-I18N-03] the course page on /ar is in Arabic, with the English lesson marked as English", async ({
  page,
}) => {
  await page.goto("/ar/courses/sample-course");
  await expect(page.getByRole("heading", { level: 1, name: "دورة تجريبية" })).toBeVisible();
  await expect(page.getByText("اطبع نصًا", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "حيِّ شخصًا باسمه" })).toBeVisible();
  const english = page.getByText("Leave a comment", { exact: true });
  await expect(english).toHaveAttribute("lang", "en");
  await expect(english).toHaveAttribute("dir", "ltr");
  await noAxeViolations(page);
  await saveScreen(page, "course-ar", 1280, { workPackage: WORK_PACKAGE });
});
