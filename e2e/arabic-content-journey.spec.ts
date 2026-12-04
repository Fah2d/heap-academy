import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { sql } from "./admin-helpers";
import { arT, arWords, t, words } from "./messages";
import { noAxeViolations, READY_MS } from "./journeys";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";

// WP-10.3 (docs/spec/10-redesign-plan.md section 4.2): content in two
// languages on the production build, with the seed's sample course. On /ar a
// lesson with Arabic shows its Arabic title, instructions, hints and test
// names; a hint or test text with no Arabic is the English one, marked as
// English; a lesson with none is shown in English, in its own left-to-right
// block, under one line that says so. Code and expected output are never
// translated. The same lessons on the English addresses are English, with no
// notice. Axe on each screen; screens at 375, 768 and 1280 px. Runs in the
// `stack` project.
test.describe.configure({ timeout: 120_000 });

const WORK_PACKAGE = "WP-10.3";
const COURSE = "/courses/sample-course";
const TRANSLATED = "/learn/sample-course/say-hello-by-name";
const PRINT_A_MESSAGE = "/learn/sample-course/print-a-message";
const SEVERAL_LINES = "/learn/sample-course/print-several-lines";
const UNTRANSLATED = "/learn/sample-course/write-comments";
const SOLUTION = 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n';
// The seed's wrong answer for "Print a message": the full stop is missing.
const NO_FULL_STOP = 'print("I am learning Python")\n';

const python = (page: Page) => page.locator("[data-python]");
const editor = (page: Page) => page.locator(".cm-content");
const lessonBarTitle = (page: Page) => page.locator("[data-lesson-bar] h1");

async function check(page: Page, phone: boolean, code: string, viewCode: string, label: string) {
  if (phone) await page.getByRole("tab", { name: viewCode }).click();
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(code);
  await expect(python(page)).toHaveAttribute("data-python", "ready", { timeout: READY_MS });
  await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
}

for (const width of [375, 768, 1280]) {
  const phone = width < 768;

  test(`[NFR-I18N-04] [NFR-I18N-03] at ${String(width)} px a lesson with Arabic is shown in Arabic on /ar, test names included`, async ({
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

    await check(page, phone, SOLUTION, arWords.workspace.viewCode, arWords.workspace.check);
    const summary = page.getByRole("heading", {
      name: arT("workspace.summary", { passed: 2, total: 2 }),
    });
    await expect(summary).toBeVisible();
    await expect(page.getByText("يحيّي سارة باسمها")).toBeVisible();
    await expect(page.getByText("يعمل مع اسم آخر")).toBeVisible();
    await noAxeViolations(page);
    // The summary and the completion line, as the check leaves the screen.
    await summary.scrollIntoViewIfNeeded();
    await saveScreen(page, "lesson-translated-ar-checked", width, { workPackage: WORK_PACKAGE });
    // The tests pane scrolls inside itself; this screen shows the names.
    await page.getByText("يعمل مع اسم آخر").scrollIntoViewIfNeeded();
    await saveScreen(page, "lesson-translated-ar-checked-names", width, {
      workPackage: WORK_PACKAGE,
    });
  });

  test(`[NFR-I18N-04] at ${String(width)} px a failed test case on /ar shows its Arabic hint, with its code in order`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/ar${PRINT_A_MESSAGE}`);
    await check(page, phone, NO_FULL_STOP, arWords.workspace.viewCode, arWords.workspace.check);
    await expect(
      page.getByRole("heading", { name: arT("workspace.summary", { passed: 0, total: 1 }) }),
    ).toBeVisible();
    const hint = page.getByText("تحقّق من الأحرف الكبيرة ومن النقطة في آخر الجملة.");
    await expect(hint).toBeVisible();
    await expect(hint).not.toHaveAttribute("lang", /.+/);
    // The name's backticked sentence is code, isolated left to right.
    const code = page.locator("[data-test-status] code", { hasText: "I am learning Python." });
    await expect(code).toBeVisible();
    expect(await code.evaluate((element) => getComputedStyle(element).direction)).toBe("ltr");
    await noAxeViolations(page);
    // The name with its code, then the hint below it: the tests pane
    // scrolls inside itself and holds only part of the open row.
    await code.scrollIntoViewIfNeeded();
    await saveScreen(page, "lesson-failed-name-ar", width, { workPackage: WORK_PACKAGE });
    await hint.scrollIntoViewIfNeeded();
    await saveScreen(page, "lesson-failed-hint-ar", width, { workPackage: WORK_PACKAGE });
  });

  test(`[NFR-I18N-04] at ${String(width)} px hints on /ar are Arabic where written and English, marked as English, where not`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`/ar${SEVERAL_LINES}`);
    await page.getByRole("button", { name: arWords.workspace.showHint }).click();
    await page.getByRole("button", { name: arWords.workspace.showNextHint }).click();
    await page.getByRole("button", { name: arWords.workspace.showNextHint }).click();
    const arabic = page.getByText("احسب عدد الأسطر التي يجب أن تظهر على الشاشة.");
    await expect(arabic).toBeVisible();
    await expect(arabic).not.toHaveAttribute("lang", /.+/);
    const english = page.getByText("Write four calls to", { exact: false });
    await expect(english).toHaveAttribute("lang", "en");
    await expect(english).toHaveAttribute("dir", "ltr");
    await noAxeViolations(page);
    await english.scrollIntoViewIfNeeded();
    await saveScreen(page, "lesson-hints-ar", width, { workPackage: WORK_PACKAGE });
  });

  test(`[NFR-I18N-04] [NFR-I18N-03] at ${String(width)} px a lesson with no Arabic is shown in English on /ar, under a notice`, async ({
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

  test(`[NFR-I18N-04] [NFR-I18N-03] at ${String(width)} px the course list and the course page on /ar are in Arabic, with the English lesson marked as English`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/ar/courses");
    await expect(page.getByText("دورة نموذجية", { exact: true })).toBeVisible();
    await expect(
      page.getByText("دورة نموذجية لقاعدة البيانات المحلية ولبيئة التجربة قبل النشر."),
    ).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "courses-ar", width, { workPackage: WORK_PACKAGE });

    await page.goto(`/ar${COURSE}`);
    await expect(page.getByRole("heading", { level: 1, name: "دورة نموذجية" })).toBeVisible();
    await expect(page.getByText("اطبع نصًا", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "حيِّ شخصًا باسمه" })).toBeVisible();
    const english = page.getByText("Leave a comment", { exact: true });
    await expect(english).toHaveAttribute("lang", "en");
    await expect(english).toHaveAttribute("dir", "ltr");
    await noAxeViolations(page);
    await saveScreen(page, "course-ar", width, { workPackage: WORK_PACKAGE });
  });
}

test("[NFR-I18N-04] the English addresses show the English texts and no notice", async ({
  page,
}) => {
  await page.goto(TRANSLATED);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(lessonBarTitle(page)).toHaveText("Say hello by name");
  await expect(page.getByRole("heading", { name: "Ask, then answer" })).toBeVisible();
  await expect(page.getByText(words.workspace.untranslated)).toHaveCount(0);
  await check(page, false, SOLUTION, words.workspace.viewCode, words.workspace.check);
  await expect(
    page.getByRole("heading", { name: t("workspace.summary", { passed: 2, total: 2 }) }),
  ).toBeVisible();
  await expect(page.getByText("Greets Sara by name")).toBeVisible();
  await expect(page.getByText("يحيّي سارة باسمها")).toHaveCount(0);

  await page.goto(UNTRANSLATED);
  await expect(page.getByText(words.workspace.untranslated)).toHaveCount(0);
});

test.describe("signed in", () => {
  const address = `arabic-${randomUUID().replaceAll("-", "").slice(0, 16)}@example.test`;

  test.afterAll(() => {
    // The account's profile and completions go with it (on delete cascade).
    sql(`delete from auth.users where email = '${address}';`);
  });

  test("[NFR-I18N-04] the profile on /ar names the course in Arabic", async ({ page, request }) => {
    await signInWithCode(page, request, address);
    await page.goto(`/ar${TRANSLATED}`);
    await check(page, false, SOLUTION, arWords.workspace.viewCode, arWords.workspace.check);
    await expect(
      page.getByRole("heading", { name: arT("workspace.summary", { passed: 2, total: 2 }) }),
    ).toBeVisible();
    await expect(page.locator("[data-completion]")).toBeVisible();

    await page.goto("/ar/profile");
    await expect(
      page.getByRole("heading", { level: 1, name: arWords.profile.heading }),
    ).toBeVisible();
    await expect(page.getByText("دورة نموذجية", { exact: true })).toBeVisible();
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await noAxeViolations(page);
      await saveScreen(page, "profile-ar", width, { workPackage: WORK_PACKAGE });
    }
  });
});
