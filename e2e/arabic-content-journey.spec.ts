import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { sql, sqlRows } from "./admin-helpers";
import { arT, arWords, t, words } from "./messages";
import { noAxeViolations, READY_MS, type Target } from "./journeys";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";
import { ON_SITE_MS, stackCourse } from "./stack-course";

// WP-10.3 (docs/spec/10-redesign-plan.md section 4.2): content in two
// languages on the production build, with the seed's sample course. On /ar a
// lesson with Arabic shows its Arabic title, instructions, hints and test
// names; a hint or test text with no Arabic is the English one, marked as
// English; a lesson with none is shown in English, in its own left-to-right
// block, under one line that says so. Code and expected output are never
// translated. The same lessons on the English addresses are English, with no
// notice. Axe on each screen; screens at 375, 768 and 1280 px. Runs in the
// `stack` project. Every seeded lesson has its Arabic since WP-11.3, so the
// lessons with none, or with a hint that has none, are the journey's own
// course (docs/spec/11-arabic-and-catalog-plan.md section 4).
test.describe.configure({ timeout: 120_000 });

const WORK_PACKAGE = "WP-10.3";
const COURSE = "/courses/sample-course";
const TRANSLATED = "/learn/sample-course/say-hello-by-name";
const PRINT_A_MESSAGE = "/learn/sample-course/print-a-message";
const SEED_ENGLISH = "/learn/sample-course/write-comments";
const SOLUTION = 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n';
// The seed's wrong answer for "Print a message": the full stop is missing.
const NO_FULL_STOP = 'print("I am learning Python")\n';

const python = (page: Page) => page.locator("[data-python]");
const editor = (page: Page) => page.locator(".cm-content");
const lessonBarTitle = (page: Page) => page.locator("[data-lesson-bar] h1 > span");
// The journey course's second lesson: Arabic title, instructions and first hint.
const PARTLY_TITLE_AR = "سلّم مرة أخرى";
const PARTLY_HINT_AR = "احفظ الاسم في متغيّر.";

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
    await expect(lessonBarTitle(page)).toHaveText("سلّم على شخص باسمه");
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
    const hint = page.getByText("تأكّد من الأحرف الكبيرة ومن النقطة في آخر الجملة.");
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
    // The seed course's card: other journeys add courses to the shared list.
    await saveScreen(page, "courses-ar", width, {
      workPackage: WORK_PACKAGE,
      element: page.getByRole("listitem").filter({ hasText: "دورة نموذجية" }),
    });

    await page.goto(`/ar${COURSE}`);
    await expect(page.getByRole("heading", { level: 1, name: "دورة نموذجية" })).toBeVisible();
    await expect(page.getByText("اطبع نصًا", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "سلّم على شخص باسمه" })).toBeVisible();
    // Every seeded lesson is in Arabic: no lesson title is marked English.
    await expect(page.getByRole("link", { name: "اكتب تعليقًا" })).toBeVisible();
    await expect(page.locator('main [lang="en"]')).toHaveCount(0);
    await noAxeViolations(page);
    await saveScreen(page, "course-ar", width, { workPackage: WORK_PACKAGE });
  });
}

test.describe("a course with no Arabic", () => {
  const stamp = String(Date.now());
  // The course and its first lesson have no Arabic. The second lesson has
  // its Arabic title and instructions, and Arabic for its first hint only.
  const english = stackCourse(
    `english-only-${stamp}`,
    `English only ${stamp}`,
    [
      { slug: "only", title: "Say hello" },
      { slug: "partly", title: "Greet again" },
    ],
    "A course written in English only, shown on Arabic pages as it is.",
  );
  const [lesson, partly] = english.lessons as [Target, Target];

  test.beforeAll(() => {
    english.write();
    // Outcomes and a chapter summary, so the screens show where English
    // lists and summaries sit on an Arabic page.
    sql(`update public.courses
      set outcomes = '["Print a line of text", "Read a name and greet it"]'
      where slug = '${english.slug}';
    update public.chapters set summary = 'Text in and text out.'
      where course_id = (select id from public.courses where slug = '${english.slug}');
    update public.lessons set
      hints = '["Keep the name in a variable.", "Join the greeting, the name and the exclamation mark."]',
      title_ar = '${PARTLY_TITLE_AR}',
      instructions_md_ar = $md$## اسأل ثم ردّ

اسأل عن الاسم، ثم اطبع تحية تستخدمه.
$md$,
      hints_ar = '["${PARTLY_HINT_AR}", ""]'
      where slug = 'partly'
        and course_id = (select id from public.courses where slug = '${english.slug}');`);
  });

  for (const width of [375, 768, 1280]) {
    test(`[NFR-I18N-04] [NFR-I18N-03] at ${String(width)} px a lesson with no Arabic is shown in English on /ar, under a notice`, async ({
      page,
      request,
    }) => {
      test.setTimeout(2 * ON_SITE_MS + 60_000);
      await english.onSite(request, { arabic: true });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/ar${lesson.address}`);
      await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
      await expect(page.getByText(arWords.workspace.untranslated)).toBeVisible();
      await expect(lessonBarTitle(page)).toHaveText(lesson.title);
      await expect(lessonBarTitle(page)).toHaveAttribute("lang", "en");
      await expect(lessonBarTitle(page)).toHaveAttribute("dir", "ltr");
      // The English instructions sit in one block marked as English, left to right.
      const block = page.locator('[lang="en"][dir="ltr"]', {
        has: page.getByRole("heading", { name: "Ask, then answer" }),
      });
      await expect(block).toBeVisible();
      await noAxeViolations(page);
      await saveScreen(page, "lesson-untranslated-ar", width, { workPackage: WORK_PACKAGE });
    });

    test(`[NFR-I18N-04] at ${String(width)} px hints on /ar are Arabic where written and English, marked as English, where not`, async ({
      page,
      request,
    }) => {
      test.setTimeout(2 * ON_SITE_MS + 60_000);
      await english.onSite(request, { arabic: true });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/ar${partly.address}`);
      await expect(lessonBarTitle(page)).toHaveText(PARTLY_TITLE_AR);
      await expect(page.getByText(arWords.workspace.untranslated)).toHaveCount(0);
      await page.getByRole("button", { name: arWords.workspace.showHint }).click();
      await page.getByRole("button", { name: arWords.workspace.showNextHint }).click();
      const arabic = page.getByText(PARTLY_HINT_AR);
      await expect(arabic).toBeVisible();
      await expect(arabic).not.toHaveAttribute("lang", /.+/);
      const englishHint = page.getByText("Join the greeting, the name", { exact: false });
      await expect(englishHint).toHaveAttribute("lang", "en");
      await expect(englishHint).toHaveAttribute("dir", "ltr");
      await noAxeViolations(page);
      await englishHint.scrollIntoViewIfNeeded();
      await saveScreen(page, "lesson-hints-ar", width, { workPackage: WORK_PACKAGE });
    });
  }

  test.afterAll(() => {
    english.remove();
  });

  for (const width of [375, 768, 1280]) {
    test(`[NFR-I18N-04] at ${String(width)} px an English course on /ar is marked English and starts at the left edge`, async ({
      page,
      request,
    }) => {
      test.setTimeout(2 * ON_SITE_MS + 60_000);
      await english.onSite(request);
      // Each language has its own cached answers, so the Arabic list may
      // still lack the course for up to a minute after the English one has it.
      await expect
        .poll(
          async () => {
            const [list, coursePage] = await Promise.all([
              request.get("/ar/courses"),
              request.get(`/ar/courses/${english.slug}`),
            ]);
            return [(await list.text()).includes(english.title), coursePage.status()];
          },
          { timeout: ON_SITE_MS, intervals: [1_000] },
        )
        .toEqual([true, 200]);
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/ar/courses");
      // Its own card, so other journeys' courses on the shared list do not
      // change the screen.
      const card = page.getByRole("listitem").filter({ hasText: english.title });
      const summary = card.getByText("A course written in English only", { exact: false });
      await expect(summary).toHaveAttribute("lang", "en");
      await expect(summary).toHaveAttribute("dir", "ltr");
      // The English summary's box starts where the card's text starts, on
      // the left, not after the free space of a right-to-left row. Since
      // WP-10.2 the track glyph sits at the card's inline end, the left on an
      // Arabic page, so the text starts just past the glyph.
      const glyphBox = await card.locator(".track-glyph").boundingBox();
      const summaryBox = await summary.boundingBox();
      const titleBox = await card
        .getByRole("link", { name: english.title, exact: true })
        .boundingBox();
      expect(summaryBox?.x).toBeCloseTo(titleBox?.x ?? Number.NaN, 0);
      expect((summaryBox?.x ?? 0) - ((glyphBox?.x ?? 0) + (glyphBox?.width ?? 0))).toBeLessThan(40);
      await noAxeViolations(page);
      await saveScreen(page, "courses-ar-english-card", width, {
        workPackage: WORK_PACKAGE,
        element: card,
      });

      await page.goto(`/ar/courses/${english.slug}`);
      const heading = page.getByRole("heading", { level: 1, name: english.title });
      await expect(heading).toHaveAttribute("lang", "en");
      // The header has no visible edge, so the English title's box stays on
      // the page's start side, the right, where the Arabic headings start.
      // Since WP-10.2 the course's action sits at the header's other end.
      const end = async (name: string, level: number) => {
        const box = await page.getByRole("heading", { level, name }).boundingBox();
        return (box?.x ?? 0) + (box?.width ?? 0);
      };
      expect(
        (await end(english.title, 1)) - (await end(arWords.catalog.coursePage.chaptersHeading, 2)),
      ).toBeCloseTo(0, -1);
      await expect(
        page.getByRole("link", { name: arWords.catalog.common.action.begin }).first(),
      ).toBeVisible();
      const outcome = page.getByText("Print a line of text", { exact: true });
      await expect(outcome).toHaveAttribute("lang", "en");
      // A chapter card has visible edges: its English summary starts at the
      // card's left, under its English title.
      const chapterSummary = page.getByText("Text in and text out.", { exact: true });
      const chapterTitle = page.getByText("Input and output", { exact: true });
      expect((await chapterSummary.boundingBox())?.x).toBeCloseTo(
        (await chapterTitle.boundingBox())?.x ?? Number.NaN,
        0,
      );
      const englishLesson = page.getByRole("link", { name: lesson.title });
      await expect(englishLesson).toBeVisible();
      // An English lesson title on an Arabic page is marked as English.
      await expect(page.getByText(lesson.title, { exact: true })).toHaveAttribute("lang", "en");
      await expect(page.getByRole("link", { name: PARTLY_TITLE_AR })).toBeVisible();
      await noAxeViolations(page);
      await saveScreen(page, "course-ar-english", width, { workPackage: WORK_PACKAGE });
    });
  }
});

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

  await page.goto(SEED_ENGLISH);
  await expect(lessonBarTitle(page)).toHaveText("Leave a comment");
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
    // The line shows once the device has the pass; the profile reads the
    // database, which the sync reaches a moment later (as in
    // learner-screens-journey.spec.ts).
    await expect
      .poll(
        () =>
          sqlRows(
            `select count(*) from public.completions c join auth.users u on u.id = c.user_id where u.email = '${address}';`,
          ),
        { timeout: 15_000 },
      )
      .toEqual([["1"]]);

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
