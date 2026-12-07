import { expect, test } from "@playwright/test";
import {
  courseEditor,
  editorFrame,
  lessonEditor,
  testCaseList,
  validation,
} from "../src/messages/admin";
import { words } from "./messages";
import { removeAdmin, signInAsAdmin, sqlRows } from "./admin-helpers";
import {
  addChapter,
  addLesson,
  createCourse,
  editorBadge,
  openTab,
  setCode,
} from "./admin-content";
import { saveScreen } from "./screens";
import { noAxeViolations } from "./journeys";

// J-8 against the local stack (FR-ADM-08, FR-ADM-11; G-5): an admin at aal2
// creates a course and a lesson, writes its instructions, starter, solution
// and a test case, fills the expected output from the solution, validates,
// previews it in the real workspace, and publishes the lesson and the course.
// A guest then sees the lesson within one minute, with no deploy, and gets the
// not-found page at the preview's address. Validation runs in the learners'
// Python, so the first one waits for it to load.

const PYTHON_READY_MS = 60_000;
/** FR-ADM-11: a published change is on the site within one minute. */
const ON_SITE_MS = 60_000;
const TEST_NAME = "Greets Ada";
const SOLUTION = 'name = input()\nprint("Hello, " + name + "!")';

test("[J-8] [FR-ADM-08] [FR-ADM-11] the owner adds a lesson, previews it, publishes it, and a guest sees it within a minute", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(240_000);
  const stamp = String(Date.now());
  const address = `admin-j8-${stamp}@example.test`;
  const courseSlug = `j8-${stamp}`;
  await signInAsAdmin(page, request, address);

  await createCourse(page, {
    title: "Add a lesson",
    slug: courseSlug,
    summary: "A course made by the J-8 journey.",
    outcome: "Greet someone by name",
  });
  await addChapter(page, "Add a lesson", "Basics");
  await addLesson(page, "Basics", "Greet by name");
  const editorAddress = page.url();
  const [lessonRow] = sqlRows(
    `select l.id, l.slug from public.lessons l join public.courses c on c.id = l.course_id where c.slug = '${courseSlug}'`,
  );
  const [lessonId, lessonSlug] = lessonRow ?? [];
  expect(lessonId).toBeDefined();

  // Instructions, starter, solution, and a test case with no expected output yet.
  await page
    .getByLabel(lessonEditor.instructionsLabel, { exact: true })
    .fill("## Greet by name\n\nAsk for a name, then print `Hello, ` and the name with `!`.");
  await openTab(page, editorFrame.codeAndTests);
  await setCode(page, lessonEditor.starterLabel, "name = input()");
  await setCode(page, lessonEditor.solutionLabel, SOLUTION);
  await page.getByRole("button", { name: testCaseList.add }).click();
  const testCase = page.getByRole("group", { name: testCaseList.group(1) });
  await testCase.getByLabel(testCaseList.nameLabel, { exact: true }).fill(TEST_NAME);
  await testCase.getByLabel(testCaseList.stdinLabel, { exact: true }).fill("Ada");

  // Validate, then fill the expected output from the solution's actual output.
  await page.getByRole("button", { name: validation.validate }).click();
  const fill = page.getByRole("button", { name: validation.fillLabel(TEST_NAME) });
  await expect(fill).toBeVisible({ timeout: PYTHON_READY_MS });
  await fill.click();
  // Exactly what the solution printed, with print's line break
  // (04-content-system.md section 3).
  await expect(testCase.getByLabel(testCaseList.expectedLabel, { exact: true })).toHaveValue(
    "Hello, Ada!\n",
  );
  await page.getByRole("button", { name: validation.validate }).click();
  await expect(page.getByText(validation.status.passed)).toBeVisible({ timeout: PYTHON_READY_MS });
  await expect(page.getByText(editorFrame.validatedAgo(0))).toBeVisible();
  await page.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(page.getByText(editorFrame.allSaved)).toBeVisible();

  // Preview: the saved lesson in the real workspace, recording nothing.
  await page.getByRole("link", { name: editorFrame.preview, exact: true }).click();
  await expect(page).toHaveURL(`${editorAddress}/preview`);
  await expect(page.getByText(words.workspace.previewBody)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Greet by name");
  await expect(page.locator("[data-python]")).toHaveAttribute("data-python", "ready", {
    timeout: PYTHON_READY_MS,
  });
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(SOLUTION);
  await page.getByRole("button", { name: new RegExp(`^${words.workspace.check}`) }).click();
  await expect(page.locator("[data-completion]")).toHaveText(words.workspace.previewComplete);
  await noAxeViolations(page);
  await saveScreen(page, "admin-preview-route", 1280, { workPackage: "WP-5.4" });
  await page.getByRole("link", { name: lessonEditor.backToEditor }).click();
  await expect(page).toHaveURL(editorAddress);

  // Publish the lesson: one click validates the content in the editor, saves it and publishes.
  await page.getByRole("button", { name: editorFrame.saveAndPublish }).click();
  await expect(page.getByText(editorFrame.published)).toBeVisible({ timeout: PYTHON_READY_MS });
  await expect(editorBadge(page, "Greet by name", lessonEditor.statusNow.published)).toBeVisible();

  // Publish the course from its Settings.
  await page
    .getByRole("navigation", { name: editorFrame.breadcrumbLabel })
    .getByRole("link", { name: "Add a lesson" })
    .click();
  // The lesson editor has a Settings tab too: wait for the course editor, or
  // the click can land on the lesson's tab just before the move replaces it.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Add a lesson");
  await openTab(page, editorFrame.settings);
  await page
    .getByRole("button", { name: courseEditor.statusAction.published, exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: courseEditor.statusHeading, exact: true }).getByRole("status"),
  ).toHaveText(courseEditor.statusChanged(courseEditor.statusName.published));
  const publishedAt = Date.now();

  // A guest sees the lesson within a minute, with no deploy.
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  const lessonAddress = `/learn/${courseSlug}/${lessonSlug ?? ""}`;
  await expect
    .poll(
      async () => {
        await guest.goto(lessonAddress);
        return guest.getByRole("heading", { level: 1 }).textContent();
      },
      { timeout: ON_SITE_MS },
    )
    .toBe("Greet by name");
  expect(Date.now() - publishedAt).toBeLessThanOrEqual(ON_SITE_MS);

  // The preview is not a public address: a guest gets the not-found page.
  const previewResponse = await guest.goto(`/admin/lessons/${lessonId ?? ""}/preview`);
  expect(previewResponse?.status()).toBe(404);
  await expect(guest.getByRole("heading", { level: 1 })).toHaveText(words.system.notFound.heading);
  await guestContext.close();

  removeAdmin(address);
});
