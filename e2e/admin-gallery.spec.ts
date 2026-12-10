import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, test, type Page } from "@playwright/test";
import { HARNESS_OUTPUT_LIMIT } from "../src/grader/harness";
import { CHECK_TEST_LIMIT } from "../src/grader/test-case";
import {
  adminArea,
  arabicFields,
  contentTree,
  courseEditor,
  dashboard,
  editorFrame,
  leaderboardAdmin,
  learners,
  lessonEditor,
  lessonSettings,
  lessonStatus,
  secondStep,
  structure,
  testCaseList,
  transfer,
  validation,
} from "../src/messages/admin";
import { adminGallery } from "../src/messages/gallery";
import { t, words } from "./messages";
import { TIME_LIMIT_MS } from "../src/runtime/controller";
import { fileText, lessonFile } from "../src/features/admin/lesson-file";
import { saveScreen } from "./screens";
import { noAxeViolations } from "./journeys";

// The admin states the J-12 journey cannot reach (WP-2.3 design review 1),
// on the development-only page /dev/admin. Runs in the `gallery` project,
// against the development server.

/**
 * Opens one example of a gallery page by itself (`?example=`), so that each
 * axe run and full-page screenshot covers that editor alone and costs the
 * same however many examples the page holds. Leaving an example with unsaved
 * changes is meant here, so the browser's question on the way out is answered.
 */
async function openExample(page: Page, address: string, name: string) {
  if (!leavesWithoutAsking.has(page)) {
    leavesWithoutAsking.add(page);
    page.on("dialog", (dialog) =>
      dialog.type() === "beforeunload" ? dialog.accept() : dialog.dismiss(),
    );
  }
  await page.goto(address);
  // Once the page's code has loaded, a press reaches the control.
  await page.waitForLoadState("networkidle");
  const example = page.getByRole("region", { name });
  await expect(example).toBeVisible();
  // The example is in the server's HTML before its code runs, and a field
  // filled then is filled again by the page (the lesson editor's
  // instructions read "## Changed## Ask, then answer"). Each code editor is
  // built by an effect, beside its hint, so once every one is built the
  // page's code has run.
  const editors = await example
    .getByText(words.lesson.codeEditor.leaveHint, { exact: true })
    .count();
  await expect(example.locator(".cm-editor")).toHaveCount(editors);
  return example;
}

const leavesWithoutAsking = new WeakSet<Page>();

test("[FR-ADM-02] every admin state shows, with no axe violation, at 1280 px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/admin");
  await page.waitForLoadState("networkidle");
  await expect(page.getByRole("heading", { level: 1 }).first()).toHaveText(
    adminGallery.pages.course.title,
  );
  await expect(page.getByText(dashboard.empty)).toBeVisible();
  await expect(page.getByText(dashboard.loadFailed)).toBeVisible();
  await expect(page.getByRole("rowheader", { name: adminGallery.sampleCourse })).toBeVisible();

  await page.getByRole("button", { name: secondStep.start }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: secondStep.setupUnavailable }),
  ).toBeVisible();

  const forms = page.getByRole("textbox", { name: secondStep.codeLabel });
  const buttons = page.getByRole("button", { name: secondStep.verify });
  await forms.nth(0).fill("123456");
  await buttons.nth(0).click();
  await expect(
    page.getByRole("alert").filter({ hasText: secondStep.tooManyAttempts }),
  ).toBeVisible();
  await forms.nth(1).fill("123456");
  await buttons.nth(1).click();
  await expect(page.getByRole("button", { name: secondStep.checking })).toBeDisabled();

  // This page also holds the course editors, each with its breadcrumb and
  // its section, as the dashboard shows one at a time; each is checked alone
  // in the tests below, and here the examples this test drives.
  for (const id of ["empty", "failed", "rows", "setup", "limited", "checking"]) {
    const result = await new AxeBuilder({ page })
      .include(`section:has(> #gallery-${id})`)
      .analyze();
    expect(result.violations).toEqual([]);
  }
  // This page holds every admin state, so each picture is of one example.
  for (const [region, name] of [
    [adminGallery.courseListEmpty, "admin-courses-empty"],
    [adminGallery.courseListFailed, "admin-courses-failed"],
    [adminGallery.courseListRows, "admin-courses-rows"],
    [adminGallery.setupFailed, "admin-setup-failed"],
    [adminGallery.codeLimited, "admin-code-limited"],
    [adminGallery.codeChecking, "admin-code-checking"],
  ] as const) {
    await saveScreen(page, name, 1280, {
      workPackage: "WP-2.3",
      element: page.getByRole("region", { name: region }),
    });
  }
});

/** Shows one tab of the editor inside an example. */
async function showTab(region: Locator, name: string) {
  const tab = region.getByRole("tab", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

test("[FR-ADM-03] [FR-ADM-10] the course editor's refusals and empty states, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string, element: Locator) =>
    saveScreen(page, name, 1280, { workPackage: "WP-10.4", element });

  const refusing = await openExample(
    page,
    "/dev/admin?example=gallery-editor-refusing",
    adminGallery.editorRefusing,
  );
  await showTab(refusing, editorFrame.settings);
  await refusing.getByRole("button", { name: courseEditor.statusAction.published }).click();
  await expect(refusing.getByRole("alert")).toContainText(structure.failure.no_published_lesson);
  await refusing.getByRole("button", { name: courseEditor.save }).click();
  await expect(refusing.getByRole("alert").first()).toContainText(structure.failure.stale);
  await expect(refusing.getByRole("button", { name: structure.reload })).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-course-settings-refusals", refusing);
  await showTab(refusing, editorFrame.chapters);
  await refusing
    .getByRole("button", { name: structure.moveDown(adminGallery.sampleChapter) })
    .click();
  await expect(
    refusing.getByRole("alert").filter({ hasText: structure.failure.cannot_move }),
  ).toBeVisible();
  // A chapter with lessons offers no Delete; an empty one does.
  await expect(
    refusing.getByRole("button", { name: courseEditor.deleteChapter(adminGallery.sampleChapter) }),
  ).toHaveCount(0);
  await expect(
    refusing.getByRole("button", { name: courseEditor.deleteChapter(adminGallery.secondChapter) }),
  ).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-course-chapters-refusals", refusing);

  const empty = await openExample(
    page,
    "/dev/admin?example=gallery-editor-empty",
    adminGallery.editorEmpty,
  );
  await showTab(empty, editorFrame.chapters);
  await expect(empty.getByText(courseEditor.chaptersEmpty)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-course-chapters-empty", empty);

  const created = await openExample(
    page,
    "/dev/admin?example=gallery-new-course",
    adminGallery.newCourse,
  );
  await created.getByRole("button", { name: courseEditor.create }).click();
  await expect(created.getByText(courseEditor.fieldInvalid.title)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-new-course-form-invalid", created);

  const rows = await openExample(
    page,
    "/dev/admin?example=gallery-rows",
    adminGallery.courseListRows,
  );
  await rows.getByRole("button", { name: structure.moveDown(adminGallery.sampleCourse) }).click();
  await expect(rows.getByRole("alert")).toContainText(structure.failure.cannot_move);
  await noAxeViolations(page);
  await shot("admin-courses-move-refused", rows);
});

test("[FR-ADM-03] [FR-ADM-09] [FR-ADM-10] the course editor's pending, saved, question and failure states, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // A question is saved at the window's size, as a dialog is seen, and any
  // other state as its one example.
  const shot = (name: string, element?: Locator) =>
    saveScreen(page, name, 1280, {
      workPackage: "WP-10.4",
      ...(element === undefined ? { fullPage: false } : { element }),
    });

  // A published course: its own moves, and each question before it acts.
  const published = await openExample(
    page,
    "/dev/admin?example=gallery-editor-published",
    adminGallery.editorPublished,
  );
  await showTab(published, editorFrame.settings);
  await expect(
    published.getByText(courseEditor.statusNow(courseEditor.statusName.published)),
  ).toBeVisible();
  await expect(
    published.getByRole("button", { name: courseEditor.statusAction.draft }),
  ).toBeVisible();
  await published.getByRole("button", { name: courseEditor.statusAction.archived }).click();
  const archive = page.getByRole("alertdialog", { name: courseEditor.confirmStatusTitle.archived });
  await expect(archive).toContainText(courseEditor.confirmStatusBody.archived);
  await noAxeViolations(page);
  await shot("admin-course-archive-question");
  await archive.getByRole("button", { name: courseEditor.cancel }).click();
  await published.getByRole("button", { name: courseEditor.statusAction.draft }).click();
  const draft = page.getByRole("alertdialog", { name: courseEditor.confirmStatusTitle.draft });
  await expect(draft).toContainText(courseEditor.confirmStatusBody.draft);
  await shot("admin-course-draft-question");
  await draft.getByRole("button", { name: courseEditor.cancel }).click();
  await showTab(published, editorFrame.chapters);
  await published
    .getByRole("button", { name: courseEditor.deleteChapter(adminGallery.secondChapter) })
    .click();
  const remove = page.getByRole("alertdialog", { name: courseEditor.deleteConfirmTitle });
  await expect(remove).toContainText(courseEditor.deleteConfirmBody(adminGallery.secondChapter));
  await shot("admin-chapter-delete-question");
  await remove.getByRole("button", { name: courseEditor.cancel }).click();

  // Rename in place takes focus; the saves never answer, so the pending states stay.
  await published
    .getByRole("button", { name: courseEditor.renameChapter(adminGallery.sampleChapter) })
    .click();
  await expect(
    published.getByLabel(courseEditor.renameTitleLabel(adminGallery.sampleChapter)),
  ).toBeFocused();
  await published.getByRole("button", { name: courseEditor.saveChapter }).click();
  await expect(published.getByRole("button", { name: courseEditor.savingChapter })).toBeFocused();
  await showTab(published, editorFrame.english);
  await published.getByLabel(courseEditor.summaryLabel, { exact: true }).fill("Changed.");
  await published.getByRole("button", { name: courseEditor.save }).click();
  await expect(published.getByRole("button", { name: courseEditor.saving })).toBeFocused();
  await noAxeViolations(page);
  await shot("admin-course-editor-pending", published);

  // Saves that succeed: the saved line, and focus on the new status.
  const saving = await openExample(
    page,
    "/dev/admin?example=gallery-editor-saving",
    adminGallery.editorSaving,
  );
  await saving.getByLabel(courseEditor.summaryLabel, { exact: true }).fill("Saved here.");
  await saving.getByRole("button", { name: courseEditor.save }).click();
  await expect(saving.getByRole("status").filter({ hasText: courseEditor.saved })).toBeVisible();
  await showTab(saving, editorFrame.settings);
  await saving.getByRole("button", { name: courseEditor.statusAction.published }).click();
  await expect(
    saving.getByText(courseEditor.statusNow(courseEditor.statusName.published)),
  ).toBeFocused();
  await noAxeViolations(page);
  await shot("admin-course-editor-saved", saving);

  const failed = await openExample(
    page,
    "/dev/admin?example=gallery-editor-failed",
    adminGallery.editorFailed,
  );
  await expect(failed.getByText(courseEditor.loadFailed)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-course-failures", failed);

  const taken = await openExample(
    page,
    "/dev/admin?example=gallery-new-course-taken",
    adminGallery.newCourseTaken,
  );
  await taken.getByLabel(courseEditor.titleLabel, { exact: true }).fill("Taken");
  await taken.getByLabel(courseEditor.slugLabel).fill("sample-course");
  await taken
    .getByLabel(courseEditor.summaryLabel, { exact: true })
    .fill("A course whose address is taken.");
  await taken.getByRole("button", { name: courseEditor.create }).click();
  await expect(taken.getByLabel(courseEditor.slugLabel)).toBeFocused();
  await expect(taken.getByText(structure.failure.slug_taken)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-new-course-taken", taken);
});

test("[FR-ADM-12] [T-23] export and import: every state, with no axe violation, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/admin");
  await page.waitForLoadState("networkidle");
  // This page holds every admin state, so each picture is of one example.
  const shot = async (region: Locator, name: string) => {
    if (!["chromium", "gallery"].includes(test.info().project.name)) return;
    await region.screenshot({ path: `docs/reports/screens/WP-6.4/${name}-1280.png` });
  };
  const file = (name: string, text: string) => ({
    name,
    mimeType: "application/json",
    buffer: Buffer.from(text),
  });
  const lesson = lessonFile({
    title: "Say hello by name",
    slug: "say-hello-by-name",
    xp: 10,
    instructionsMd: "## Ask",
    hints: [],
    titleAr: null,
    instructionsMdAr: null,
    hintsAr: null,
    starterCode: "",
    solutionCode: "print(input())",
    wrongAnswers: [],
    testCases: [],
  });

  // The file's own faults, each named on the field, which takes focus.
  const succeeding = page.getByRole("region", { name: adminGallery.transferSucceeding });
  const field = succeeding.getByLabel(transfer.fileLabel);
  const importButton = succeeding.getByRole("button", { name: transfer.importLesson });
  await importButton.click();
  await expect(succeeding.getByText(transfer.fileMissing)).toBeVisible();
  await expect(field).toBeFocused();
  await field.setInputFiles(file("notes.json", "{ title"));
  await importButton.click();
  await expect(succeeding.getByText(transfer.notJson)).toBeVisible();
  await field.setInputFiles(file("l.json", JSON.stringify({ ...lesson, xp: 99 })));
  await importButton.click();
  await expect(succeeding.getByText(transfer.fieldInvalid("xp"))).toBeVisible();
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(field).toBeFocused();
  // This page holds every admin state, and these examples show one panel
  // three times, so each is checked alone, as the course editor holds one.
  const axe = async () => {
    const found = [];
    for (const example of ["succeeding", "pending", "failing"]) {
      const result = await new AxeBuilder({ page })
        .include(`section:has(> #gallery-transfer-${example})`)
        .analyze();
      found.push(...result.violations);
    }
    return { violations: found };
  };
  expect((await axe()).violations).toEqual([]);
  await shot(succeeding, "admin-transfer-field-error");

  // Success: the file is saved, the draft is named, with its new address and its link.
  await succeeding.getByRole("button", { name: transfer.exportCourse }).click();
  await expect(succeeding.getByText(transfer.exported("sample-course.json"))).toBeVisible();
  await field.setInputFiles(file("l.json", fileText(lesson)));
  await succeeding.getByLabel(transfer.chapterLabel).selectOption({ index: 0 });
  await importButton.click();
  await expect(
    succeeding.getByText(transfer.slugChanged("say-hello-by-name-2", "say-hello-by-name"), {
      exact: false,
    }),
  ).toBeVisible();
  await expect(
    succeeding.getByRole("link", { name: transfer.openLesson(lesson.title) }),
  ).toBeVisible();
  await expect(field).toHaveValue("");

  // Failures from the server.
  const failing = page.getByRole("region", { name: adminGallery.transferFailing });
  await failing.getByRole("button", { name: transfer.exportCourse }).click();
  await expect(failing.getByRole("alert").filter({ hasText: transfer.exportBroken })).toBeVisible();
  await failing.getByLabel(transfer.fileLabel).setInputFiles(file("l.json", fileText(lesson)));
  await failing.getByRole("button", { name: transfer.importLesson }).click();
  await expect(
    failing.getByRole("alert").filter({ hasText: transfer.failure.import_left_draft }),
  ).toBeVisible();

  // Every press waits: the actions never answer. Last, because React holds
  // every other transition on the page until a pending one ends.
  const pending = page.getByRole("region", { name: adminGallery.transferPending });
  await pending.getByRole("button", { name: transfer.exportCourse }).click();
  await expect(pending.getByRole("status").filter({ hasText: transfer.exporting })).toBeVisible();
  await pending.getByLabel(transfer.fileLabel).setInputFiles(file("l.json", fileText(lesson)));
  await pending.getByRole("button", { name: transfer.importLesson }).click();
  await expect(pending.getByRole("status").filter({ hasText: transfer.importing })).toBeVisible();
  await expect(pending.getByLabel(transfer.fileLabel)).toBeDisabled();

  // A course with no chapter cannot take a lesson yet.
  const empty = page.getByRole("region", { name: adminGallery.editorEmpty });
  await showTab(empty, editorFrame.settings);
  await expect(empty.getByText(transfer.importNeedsChapter)).toBeVisible();

  expect((await axe()).violations).toEqual([]);
  await shot(succeeding, "admin-transfer-imported");
  await shot(failing, "admin-transfer-failed");
  await shot(pending, "admin-transfer-pending");
});

for (const width of [375, 800]) {
  test(`[FR-ADM-01] below 1024 px the admin frame asks for a wider window (${width} px)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/dev/admin");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(adminArea.narrowHeading);
    await expect(page.getByText(adminArea.narrowScreen)).toBeVisible();
    expect(await page.getByRole("heading", { level: 1 }).count()).toBe(1);
    await noAxeViolations(page);
    await saveScreen(page, "admin-narrow", width, { workPackage: "WP-2.3" });
  });
}

test("[FR-ADM-04] [FR-ADM-10] the lesson editor's states, at 1280 px", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });

  // Saves that succeed, and a preview that renders as the learner sees it.
  const editing = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-editor",
    adminGallery.lessonEditor,
  );
  // The header's link to the lesson in the real workspace (FR-ADM-08).
  await expect(
    editing.getByRole("link", { name: editorFrame.preview, exact: true }),
  ).toHaveAttribute("href", /^\/admin\/lessons\/[^/]+\/preview$/);
  await expect(editing.getByTestId("instructions-preview").getByRole("heading")).toHaveText(
    adminGallery.previewHeading,
  );
  await editing.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("Renamed");
  await expect(editing.getByText(editorFrame.unsaved)).toBeVisible();
  await editing.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(
    editing.getByRole("status").filter({ hasText: editorFrame.savedDraft }),
  ).toBeVisible();
  await expect(editing.getByText(editorFrame.allSaved)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-saved");

  // A refused save and a preview that fails keep what was typed.
  const refusing = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-refusing",
    adminGallery.lessonRefusing,
  );
  const instructions = refusing.getByLabel(lessonEditor.instructionsLabel, { exact: true });
  await instructions.fill("## Changed");
  await expect(refusing.getByText(lessonEditor.previewFailed).first()).toBeVisible();
  await refusing.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(refusing.getByRole("alert").first()).toContainText(lessonEditor.failure.stale);
  await expect(refusing.getByRole("button", { name: structure.reload })).toBeVisible();
  await expect(instructions).toHaveValue("## Changed");
  await noAxeViolations(page);
  await shot("admin-lesson-refused");

  // A published lesson says how its code changes are saved; a save that never answers stays pending.
  const published = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-published",
    adminGallery.lessonPublished,
  );
  await showTab(published, editorFrame.codeAndTests);
  await expect(published.getByText(lessonEditor.publishedCodeNote)).toBeVisible();
  await showTab(published, editorFrame.english);
  await published.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("Pending");
  await expect(published.getByRole("button", { name: editorFrame.saveDraft })).toHaveCount(0);
  await published.getByRole("button", { name: editorFrame.saveAndPublish }).click();
  // Only the title changed, so the published lesson saves without validating.
  await expect(published.getByRole("button", { name: editorFrame.saving })).toBeVisible();
  await shot("admin-lesson-pending");

  // An empty lesson: the empty preview and no wrong answers; invalid fields are named.
  const empty = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-empty",
    adminGallery.lessonEmpty,
  );
  await expect(empty.getByText(lessonEditor.previewEmpty).first()).toBeVisible();
  await empty.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("");
  await empty.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(empty.getByText(lessonEditor.fieldInvalid.title)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-empty");
  await showTab(empty, editorFrame.codeAndTests);
  await expect(empty.getByText(lessonEditor.wrongAnswersEmpty)).toBeVisible();
});

test("[FR-ADM-04] [NFR-I18N-04] the lesson editor's Arabic and Settings tabs, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
  const editing = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-editor",
    adminGallery.lessonEditor,
  );

  // Arabic: missing until the title and instructions are written; the preview is right to left.
  await showTab(editing, editorFrame.arabicMissing);
  await editing
    .getByLabel(arabicFields.titleLabel, { exact: true })
    .fill(adminGallery.previewHeadingAr);
  // The source of the gallery renderer's Arabic sample, so the field and the preview agree.
  await editing
    .getByLabel(arabicFields.instructionsLabel, { exact: true })
    .fill(
      `## ${adminGallery.previewHeadingAr}\n\n${adminGallery.previewTextAr}\`${adminGallery.previewCode}\`${adminGallery.previewTailAr}`,
    );
  await expect(editing.getByRole("tab", { name: editorFrame.arabic, exact: true })).toBeVisible();
  const preview = editing.getByTestId("instructions-preview-ar");
  await expect(preview).toHaveAttribute("dir", "rtl");
  await expect(preview.getByRole("heading")).toHaveText(adminGallery.previewHeadingAr);
  await noAxeViolations(page);
  await shot("admin-lesson-arabic");

  // Settings: address, XP, chapter, status, place, Duplicate, Export JSON and Delete.
  await showTab(editing, editorFrame.settings);
  await expect(editing.getByLabel(lessonEditor.slugLabel, { exact: true })).toBeVisible();
  await expect(editing.getByRole("button", { name: lessonSettings.duplicate })).toBeVisible();
  await expect(editing.getByRole("button", { name: lessonSettings.exportLesson })).toBeVisible();
  await expect(editing.getByRole("button", { name: lessonSettings.delete })).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-settings");
  await editing.getByRole("button", { name: lessonSettings.delete }).click();
  const remove = page.getByRole("alertdialog", { name: lessonSettings.deleteTitle });
  await expect(remove).toBeVisible();
  await noAxeViolations(page);
  await saveScreen(page, "admin-lesson-delete-question", 1280, {
    workPackage: "WP-10.4",
    fullPage: false,
  });
  await remove.getByRole("button", { name: lessonSettings.cancel }).click();
});

test("[FR-ADM-04] [FR-ADM-10] the lesson editor's failures, limits and learner content, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });

  // Three wrong answers: no Add; a save that fails says so and keeps the text.
  const full = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-full",
    adminGallery.lessonFull,
  );
  await showTab(full, editorFrame.codeAndTests);
  await expect(full.getByRole("button", { name: lessonEditor.addWrongAnswer })).toHaveCount(0);
  await showTab(full, editorFrame.english);
  await full.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("Kept");
  await full.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(full.getByRole("alert").first()).toContainText(lessonEditor.failure.unavailable);
  await expect(full.getByLabel(lessonEditor.titleLabel, { exact: true })).toHaveValue("Kept");
  await shot("admin-lesson-save-failed");

  // A taken address is said once, under its field, on Settings.
  const taken = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-taken",
    adminGallery.lessonTaken,
  );
  await taken.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(taken.getByRole("tab", { name: editorFrame.settings })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(taken.getByText(lessonEditor.failure.slug_taken)).toHaveCount(1);
  await expect(taken.getByLabel(lessonEditor.slugLabel, { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await shot("admin-lesson-slug-taken");

  // A starter over the limit: Code and tests shows, and the editor is invalid, focused and described.
  const tooLong = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-too-long",
    adminGallery.lessonTooLong,
  );
  await tooLong.getByRole("button", { name: editorFrame.saveDraft }).click();
  const starter = tooLong.getByRole("textbox", { name: lessonEditor.starterLabel });
  await expect(starter).toHaveAttribute("aria-invalid", "true");
  await expect(starter).toBeFocused();
  await expect(tooLong.getByText(lessonEditor.fieldInvalid.starterCode)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-code-invalid");

  // The editor's chrome is the design's, not CodeMirror's light theme
  // (DESIGN.md section 4.4): a focused editor has the 2 px focus ring, the
  // gutter sits on the editor surface, and the text is in the mono face.
  const editor = starter.locator("xpath=ancestor::*[contains(@class, 'cm-editor')][1]");
  const chrome = await editor.evaluate((element) => {
    const surface = getComputedStyle(element).backgroundColor;
    const gutters = element.querySelector(".cm-gutters");
    const scroller = element.querySelector(".cm-scroller");
    const style = getComputedStyle(element);
    return {
      surface,
      gutter: gutters === null ? "" : getComputedStyle(gutters).backgroundColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      font: scroller === null ? "" : getComputedStyle(scroller).fontFamily,
      dark: element.classList.contains("cm-light") === false,
    };
  });
  expect(chrome.gutter).toBe(chrome.surface);
  expect(chrome.outlineStyle).toBe("solid");
  expect(chrome.outlineWidth).toBe("2px");
  expect(chrome.font).not.toBe("monospace");
  expect(chrome.dark).toBe(true);

  // A lesson's instructions as learners see them.
  const content = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-content",
    adminGallery.lessonContent,
  );
  // docs/spec/13-lesson-declutter-plan.md section 1: the example and its
  // output in one panel, the task in its own, and no copy control.
  await expect(
    content.getByRole("group", {
      name: t("lesson.content.codeBlockWithOutput", { language: "Python" }),
    }),
  ).toBeVisible();
  await expect(content.getByRole("region", { name: words.lesson.content.table })).toBeVisible();
  await expect(
    content.getByRole("region", { name: adminGallery.contentTaskHeading }),
  ).toBeVisible();
  await expect(content.getByText(adminGallery.contentTarget)).toHaveCSS("font-size", "18px");
  await expect(content.getByRole("button")).toHaveCount(0);
  await expect(content.getByRole("link")).toContainText(words.lesson.content.opensInNewTab);
  await shot("admin-lesson-content");
});

test("[FR-ADM-05] the test case list: empty, full, and a test case with problems, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });

  // No test case yet: the empty sentence, and Add opens a new one with its name focused.
  const empty = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-empty",
    adminGallery.lessonEmpty,
  );
  await showTab(empty, editorFrame.codeAndTests);
  await expect(empty.getByText(testCaseList.empty)).toBeVisible();
  await shot("admin-test-cases-empty");
  await empty.getByRole("button", { name: testCaseList.add }).click();
  const added = empty.getByRole("group", { name: testCaseList.group(1) });
  await expect(added.getByRole("textbox", { name: testCaseList.nameLabel })).toBeFocused();
  await expect(empty.getByText(editorFrame.unsaved)).toBeVisible();
  // The Arabic name and hint are collapsed until opened.
  const arabic = added.getByRole("button", { name: arabicFields.testCaseArabic });
  await expect(arabic).toHaveAttribute("aria-expanded", "false");
  await arabic.click();
  await expect(added.getByLabel(arabicFields.testNameLabel(1), { exact: true })).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-test-case-open");

  // Twelve: no Add and no Duplicate, and the sentence that says why.
  const full = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-tests-full",
    adminGallery.lessonTestCasesFull,
  );
  await showTab(full, editorFrame.codeAndTests);
  await expect(full.getByText(testCaseList.full(CHECK_TEST_LIMIT))).toBeVisible();
  await expect(full.getByRole("button", { name: testCaseList.add })).toHaveCount(0);
  await full
    .getByRole("button", { name: testCaseList.title(1, adminGallery.sampleTestName) })
    .click();
  await expect(full.getByRole("button", { name: /^Duplicate: / })).toHaveCount(0);
  await shot("admin-test-cases-full");

  // Save opens the test case with problems, focuses its name, and names each field.
  const problem = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-test-problem",
    adminGallery.lessonTestCaseProblem,
  );
  await problem.getByRole("button", { name: editorFrame.saveDraft }).click();
  const second = problem.getByRole("group", { name: testCaseList.group(2) });
  await expect(second.getByRole("textbox", { name: testCaseList.nameLabel })).toBeFocused();
  await expect(second.getByText(testCaseList.problem.nameMissing)).toBeVisible();
  await expect(second.getByText(testCaseList.problem.tooLong.expected(5_000))).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-test-case-problems");
});

/** The checklist on Code and tests, which Validate shows. */
const checklist = (region: Locator) =>
  region.getByRole("list", { name: validation.checklistLabel });

// The Validate states are split by example, so that each test runs a few
// axe checks and screenshots, not a dozen; every check is kept.
test("[FR-ADM-06] [FR-ADM-07] Validate: Python loading, stopped, could not start, validating, and could not run, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
  const validate = (region: Locator) =>
    region.getByRole("button", { name: validation.validate }).click();

  // Python loading: Validate waits for it, and Stop ends the wait.
  const loading = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-python-loading",
    adminGallery.lessonPythonLoading,
  );
  await showTab(loading, editorFrame.codeAndTests);
  await expect(loading.getByText(validation.python.loading)).toBeVisible();
  await validate(loading);
  await expect(loading.getByRole("button", { name: validation.stop })).toBeVisible();
  await checklist(loading).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validate-python-loading");
  await loading.getByRole("button", { name: validation.stop }).click();
  await expect(loading.getByText(validation.status.stopped)).toBeVisible();
  await checklist(loading).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-stopped");

  // Python could not start: Try again, and Validate says nothing was checked.
  const failed = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-python-failed",
    adminGallery.lessonPythonFailed,
  );
  await showTab(failed, editorFrame.codeAndTests);
  await expect(failed.getByRole("button", { name: validation.retry })).toBeVisible();
  await validate(failed);
  await expect(failed.getByText(validation.unavailableStart)).toBeVisible();
  await checklist(failed).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validate-python-failed");

  // Validating: the pending Validate and Stop, and Code and tests shown.
  const running = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-validating",
    adminGallery.lessonValidating,
  );
  await validate(running);
  await expect(running.getByText(validation.status.running)).toBeVisible();
  await expect(running.getByRole("tab", { name: editorFrame.codeAndTests })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await checklist(running).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validating");

  // Python started but could not run the programs: nothing was checked.
  const cannotRun = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-python-cannot-run",
    adminGallery.lessonPythonCannotRun,
  );
  await validate(cannotRun);
  await expect(cannotRun.getByText(validation.unavailable)).toBeVisible();
  await checklist(cannotRun).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-python-cannot-run");
});

test("[FR-ADM-06] [FR-ADM-07] Validate: a failed rule, its test case and verdict, Fill from solution, and a pass, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
  const validate = (region: Locator) =>
    region.getByRole("button", { name: validation.validate }).click();

  // A failed rule names the test case; its verdict shows what the solution printed.
  const wrong = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-validation-failed",
    adminGallery.lessonValidationFailed,
  );
  await validate(wrong);
  await expect(wrong.getByText(validation.status.failed(1))).toBeVisible();
  // The result takes the validated line's place in the header.
  await expect(wrong.getByText(editorFrame.notValidated)).toHaveCount(0);
  await checklist(wrong).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-failed");
  // Open, under the failed rule, opens the test case and focuses its title.
  await wrong
    .getByRole("button", {
      name: validation.openTestCase(validation.testCaseRef(2, adminGallery.sampleTestName2)),
    })
    .click();
  const second = wrong.getByRole("group", { name: testCaseList.group(2) });
  const secondTitle = wrong.getByRole("button", {
    name: testCaseList.title(2, adminGallery.sampleTestName2),
  });
  await expect(secondTitle).toBeFocused();
  await expect(secondTitle).toHaveAttribute("aria-expanded", "true");
  await noAxeViolations(page);
  await shot("admin-test-case-opened");
  await expect(second.getByText(validation.reason.mismatch)).toBeVisible();
  await second.getByRole("heading", { name: validation.solutionHeading }).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-test-case-verdict");
  await second
    .getByRole("button", { name: validation.fillLabel(adminGallery.sampleTestName2) })
    .click();
  await expect(second.getByRole("textbox", { name: testCaseList.expectedLabel })).toBeFocused();
  await expect(second.getByText(validation.verdictOutdated)).toBeVisible();
  await expect(wrong.getByText(validation.outdated)).toBeVisible();
  await second.getByRole("heading", { name: validation.solutionHeading }).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-verdict-outdated");
  await checklist(wrong).scrollIntoViewIfNeeded();
  await shot("admin-validation-outdated");

  // Validate again: every rule passes, and the header says when.
  await validate(wrong);
  await expect(wrong.getByText(validation.status.passed)).toBeVisible();
  await expect(wrong.getByText(editorFrame.validatedAgo(0))).toBeVisible();
  await checklist(wrong).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-passed");
});

test("[FR-ADM-06] [FR-ADM-07] Validate: an empty lesson names what is missing, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });

  // An empty lesson: rule 1 names what is missing, and nothing runs.
  const empty = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-empty",
    adminGallery.lessonEmpty,
  );
  await empty.getByRole("button", { name: validation.validate }).click();
  await expect(
    empty.getByText(validation.missing([validation.part.instructions, validation.part.test_cases])),
  ).toBeVisible();
  await checklist(empty).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-missing");
});

test("[FR-ADM-06] [FR-ADM-07] [T-07] Validate: a time limit, an error on a line, and cut and cleaned output, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });

  // The starter reaches the time limit; the solution fails three ways.
  const odd = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-odd-results",
    adminGallery.lessonOddResults,
  );
  await odd.getByRole("button", { name: validation.validate }).click();
  await expect(
    odd.getByText(validation.timedOut(TIME_LIMIT_MS / 1000, [validation.program.starter])),
  ).toBeVisible();
  await checklist(odd).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-validation-time-limit");

  // Output with escape sequences is shown without them, and Fill is not offered.
  await odd
    .getByRole("button", { name: testCaseList.title(1, adminGallery.sampleTestName) })
    .click();
  const first = odd.getByRole("group", { name: testCaseList.group(1) });
  await expect(first.getByText(validation.cleaned)).toBeVisible();
  await expect(first.getByTestId("solution-output")).toHaveText(adminGallery.sampleTestExpected);
  await expect(
    first.getByRole("button", { name: validation.fillLabel(adminGallery.sampleTestName) }),
  ).toHaveCount(0);
  await first.getByRole("heading", { name: validation.solutionHeading }).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-verdict-cleaned");

  // An error names its line.
  await odd
    .getByRole("button", { name: testCaseList.title(2, adminGallery.sampleTestName2) })
    .click();
  const second = odd.getByRole("group", { name: testCaseList.group(2) });
  await expect(second.getByText(validation.reason.program_error)).toBeVisible();
  await expect(second.getByText(validation.error(adminGallery.oddErrorMessage, 2))).toBeVisible();
  await second.getByRole("heading", { name: validation.solutionHeading }).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-verdict-error-line");

  // Output past the limit is cut, said so, and not fillable.
  await odd.getByRole("button", { name: testCaseList.title(3, adminGallery.oddTestName3) }).click();
  const third = odd.getByRole("group", { name: testCaseList.group(3) });
  await expect(third.getByText(validation.reason.output_limit(HARNESS_OUTPUT_LIMIT))).toBeVisible();
  await expect(third.getByText(validation.truncated(HARNESS_OUTPUT_LIMIT))).toBeVisible();
  await expect(
    third.getByRole("button", { name: validation.fillLabel(adminGallery.oddTestName3) }),
  ).toHaveCount(0);
  // The whole cut output scrolls inside a box of a fixed height.
  const cut = await third
    .getByTestId("solution-output")
    .evaluate((box) => ({ shown: box.clientHeight, whole: box.scrollHeight }));
  expect(cut.whole).toBeGreaterThan(cut.shown);
  expect(cut.shown).toBeLessThan(400);
  await third.getByRole("heading", { name: validation.solutionHeading }).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-verdict-truncated");
});

test("[FR-ADM-06] [FR-ADM-07] Save and publish validates first, and saves nothing when it cannot pass, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
  const publish = (region: Locator) =>
    region.getByRole("button", { name: editorFrame.saveAndPublish }).click();

  // Save and publish validates first; Stop saves nothing.
  const validating = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-save-validating",
    adminGallery.lessonSaveValidating,
  );
  await publish(validating);
  await expect(validating.getByText(validation.status.running)).toBeVisible();
  await expect(validating.getByRole("button", { name: validation.stop })).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-publish-validating");
  await validating.getByRole("button", { name: validation.stop }).click();
  await expect(validating.getByText(editorFrame.notPublishedStopped)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-publish-refused-stopped");

  // Python could not start: nothing is saved.
  const noPython = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-save-python-failed",
    adminGallery.lessonSavePythonFailed,
  );
  await publish(noPython);
  await expect(noPython.getByText(editorFrame.notPublishedStart)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-publish-refused-python");

  // Python started but could not run the programs: nothing is saved.
  const cannotRun = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-save-python-cannot-run",
    adminGallery.lessonSavePythonCannotRun,
  );
  await publish(cannotRun);
  await expect(cannotRun.getByText(editorFrame.notPublishedUnavailable)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-publish-refused-cannot-run");

  // A rule failed: nothing is saved, the failed rule is named, and the checklist says what to fix.
  const ruleFailed = await openExample(
    page,
    "/dev/admin/validation?example=gallery-lesson-save-rule-failed",
    adminGallery.lessonSaveRuleFailed,
  );
  await publish(ruleFailed);
  await expect(ruleFailed.getByText(editorFrame.notPublished)).toBeVisible();
  await expect(ruleFailed.getByRole("button", { name: editorFrame.openChecklist })).toBeVisible();
  await expect(ruleFailed.getByText(validation.status.failed(1))).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-publish-refused-rule");
});

test("[FR-ADM-09] [FR-ADM-07] the lesson status: published with one click, refused, published, archived, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
  const statusGroup = (region: Locator) =>
    region.getByRole("group", { name: lessonStatus.heading });

  // A draft: Save and publish validates, saves and publishes in one press.
  const draft = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-editor",
    adminGallery.lessonEditor,
  );
  await expect(draft.getByText(editorFrame.notValidated)).toBeVisible();
  await draft.getByRole("button", { name: editorFrame.saveAndPublish }).click();
  await expect(draft.getByRole("status").filter({ hasText: editorFrame.published })).toBeVisible();
  await expect(draft.getByText(lessonEditor.statusNow.published, { exact: true })).toBeVisible();
  await expect(draft.getByText(editorFrame.validatedAgo(0))).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-published-now");

  // The status change is refused: the reason, in the Status group.
  const refusing = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-refusing",
    adminGallery.lessonRefusing,
  );
  await showTab(refusing, editorFrame.settings);
  await refusing.getByRole("button", { name: lessonStatus.action.archived }).click();
  const confirm = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.archived });
  await expect(confirm.getByText(lessonStatus.confirmBody.archived)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-archive-confirm");
  await confirm.getByRole("button", { name: lessonStatus.action.archived }).click();
  await expect(refusing.getByText(lessonStatus.failure.status_not_allowed)).toBeVisible();
  await statusGroup(refusing).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-lesson-status-refused");

  // A published lesson: Move back to draft asks and says what learners will see.
  const published = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-published",
    adminGallery.lessonPublished,
  );
  await showTab(published, editorFrame.settings);
  await published.getByRole("button", { name: lessonStatus.action.draft }).click();
  const unpublish = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.draft });
  await expect(unpublish.getByText(lessonStatus.confirmBody.draft)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-unpublish-confirm");
  await unpublish.getByRole("button", { name: lessonStatus.cancel }).click();
  await statusGroup(published).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-lesson-published");

  // An archived lesson: Save, no Save and publish, and Restore as draft asks first.
  const archived = await openExample(
    page,
    "/dev/admin/lessons?example=gallery-lesson-archived",
    adminGallery.lessonArchived,
  );
  await expect(
    archived.getByRole("button", { name: editorFrame.saveArchived, exact: true }),
  ).toBeVisible();
  await expect(archived.getByRole("button", { name: editorFrame.saveAndPublish })).toHaveCount(0);
  await showTab(archived, editorFrame.settings);
  await archived.getByRole("button", { name: lessonStatus.action.restore }).click();
  const restore = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.restore });
  await expect(restore.getByText(lessonStatus.confirmBody.restore)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-lesson-restore-confirm");
  await restore.getByRole("button", { name: lessonStatus.cancel }).click();
  await statusGroup(archived).scrollIntoViewIfNeeded();
  await noAxeViolations(page);
  await shot("admin-lesson-archived");
});

test("[FR-ADM-03] [FR-ADM-13] the content tree and the Learners page when they could not load, are empty, or refuse a change, at 1280 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const shot = (name: string, element: Locator) =>
    saveScreen(page, name, 1280, { workPackage: "WP-10.4", element });

  const failed = await openExample(
    page,
    "/dev/admin?example=gallery-tree-failed",
    adminGallery.treeFailed,
  );
  await expect(failed.getByText(contentTree.loadFailed)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-tree-failed", failed);

  const empty = await openExample(
    page,
    "/dev/admin?example=gallery-tree-empty",
    adminGallery.treeEmpty,
  );
  await expect(empty.getByText(contentTree.empty)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-tree-empty", empty);

  // A drop the server refuses: picked up, moved, dropped, then put back with a notice.
  const refusing = await openExample(
    page,
    "/dev/admin?example=gallery-tree-refusing",
    adminGallery.treeRefusing,
  );
  await refusing
    .getByRole("button", { name: contentTree.showCourse(adminGallery.sampleCourse) })
    .click();
  const handle = refusing.getByRole("button", {
    name: contentTree.reorder(adminGallery.sampleLesson),
  });
  await handle.focus();
  await page.keyboard.press("Space");
  await expect(
    refusing.getByText(contentTree.pickedUp(adminGallery.sampleLesson, 0, 2)),
  ).toBeAttached();
  await page.keyboard.press("ArrowDown");
  // dnd-kit announces each step in its own live region, at the end of the page.
  await expect(page.getByText(contentTree.movedTo(adminGallery.sampleLesson, 1, 2))).toBeAttached();
  await noAxeViolations(page);
  await shot("admin-tree-moving", refusing);
  await page.keyboard.press("Space");
  await expect(refusing.getByRole("alert")).toContainText(contentTree.moveStale);
  await expect(
    refusing.getByRole("link").filter({ hasText: adminGallery.secondLesson }),
  ).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-tree-move-refused", refusing);

  // A lesson the server could not make: nothing opens, and the tree says so.
  await refusing
    .getByRole("button", { name: contentTree.addLessonLabel(adminGallery.sampleChapter) })
    .click();
  await expect(refusing.getByRole("alert")).toContainText(contentTree.addLessonFailed);
  await noAxeViolations(page);
  await shot("admin-tree-add-refused", refusing);

  const noCounts = await openExample(
    page,
    "/dev/admin?example=gallery-learners-failed",
    adminGallery.learnersFailed,
  );
  await expect(noCounts.getByText(learners.loadFailed)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-learners-failed", noCounts);

  const noCourse = await openExample(
    page,
    "/dev/admin?example=gallery-learners-empty",
    adminGallery.learnersEmpty,
  );
  await expect(noCourse.getByText(learners.empty)).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-learners-empty", noCourse);

  const counts = await openExample(
    page,
    "/dev/admin?example=gallery-learners-rows",
    adminGallery.learnersRows,
  );
  await expect(
    counts.getByRole("table", { name: learners.tableCaption(adminGallery.sampleCourse) }),
  ).toBeVisible();
  await noAxeViolations(page);
  await shot("admin-learners-rows", counts);

  // docs/spec/15-leaderboard-and-frames-plan.md sections 2.7 and 5.
  const board = (name: string, element: Locator) =>
    saveScreen(page, name, 1280, { workPackage: "WP-15.2", element });
  const listed = await openExample(
    page,
    "/dev/admin?example=gallery-leaderboard-rows",
    adminGallery.leaderboardRows,
  );
  await expect(listed.getByRole("table", { name: leaderboardAdmin.listedCaption })).toBeVisible();
  const removed = listed.getByRole("table", { name: leaderboardAdmin.removedCaption });
  await expect(removed.getByText(adminGallery.leaderboardRemoved, { exact: true })).toBeVisible();
  await expect(removed.locator("img")).toHaveCount(0);
  await noAxeViolations(page);
  await board("admin-leaderboard-rows", listed);
  await listed
    .getByRole("button", { name: leaderboardAdmin.removeLabel(adminGallery.leaderboardNames[0]) })
    .click();
  const question = page.getByRole("alertdialog", {
    name: leaderboardAdmin.removeTitle(adminGallery.leaderboardNames[0]),
  });
  await expect(question).toBeVisible();
  await noAxeViolations(page);
  await saveScreen(page, "admin-leaderboard-remove-question", 1280, { workPackage: "WP-15.2" });
  await question.getByRole("button", { name: leaderboardAdmin.remove }).click();
  await expect(listed.getByRole("alert")).toContainText(leaderboardAdmin.saveFailed);
  await noAxeViolations(page);
  await board("admin-leaderboard-refused", listed);

  const none = await openExample(
    page,
    "/dev/admin?example=gallery-leaderboard-none",
    adminGallery.leaderboardNone,
  );
  await expect(none.getByText(leaderboardAdmin.noneListed)).toBeVisible();
  await expect(none.getByText(leaderboardAdmin.noneRemoved)).toBeVisible();
  await noAxeViolations(page);
  await board("admin-leaderboard-none", none);

  const boardFailed = await openExample(
    page,
    "/dev/admin?example=gallery-leaderboard-failed",
    adminGallery.leaderboardFailed,
  );
  await expect(boardFailed.getByText(leaderboardAdmin.loadFailed)).toBeVisible();
  await noAxeViolations(page);
  await board("admin-leaderboard-failed", boardFailed);
});
