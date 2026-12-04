import { expect, test, type Page } from "@playwright/test";
import {
  editorFrame,
  lessonEditor,
  lessonStatus,
  testCaseList,
  validation,
} from "../src/messages/admin";
import { TIME_LIMIT_MS } from "../src/runtime/controller";
import { removeAdmin, signInAsAdmin } from "./admin-helpers";
import {
  addChapter,
  addLesson,
  createCourse,
  editorBadge,
  openTab,
  setCode,
} from "./admin-content";
import { noAxeViolations } from "./journeys";

// J-13 against the local stack (FR-GRD-05, FR-ADM-06, FR-ADM-07, FR-ADM-09):
// an admin at aal2 writes a lesson whose solution fails its test case, then one
// whose starter already passes. Save and publish validates first and refuses
// both, saving nothing and naming the failed rule. Once every rule passes, the
// same one click saves and puts the lesson on the site, the status survives a
// reload, and Move back to draft asks first. Validation runs in the learners'
// Python, so the first one waits for it to load.

const PYTHON_READY_MS = 60_000;
// Once Python is loaded, a validation here runs the solution and the starter,
// and the runtime lets each run for up to the time limit before it stops it.
const VALIDATION_MS = 2 * TIME_LIMIT_MS;
const TEST_NAME = "Greets Ada";

function rule(page: Page, text: string) {
  return page
    .getByRole("list", { name: validation.checklistLabel })
    .getByRole("listitem")
    .filter({ hasText: text });
}

const publishButton = (page: Page) =>
  page.getByRole("button", { name: editorFrame.saveAndPublish, exact: true });
/** The status sentence on Settings, which names the status and says who can see the lesson. */
const statusLine = (status: "draft" | "published") =>
  `${lessonStatus.now(lessonStatus.name[status])} ${lessonStatus.explain[status]}`;

test("[J-13] [FR-GRD-05] [T-22] [FR-ADM-06] [FR-ADM-07] [FR-ADM-09] a broken lesson cannot go live; a validated one is published with one click and moved back to draft", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const address = `admin-publish-${Date.now()}@example.test`;
  await signInAsAdmin(page, request, address);

  await createCourse(page, {
    title: "Publish check",
    slug: `publish-check-${Date.now()}`,
    summary: "A course made by the publish journey.",
    outcome: "Publish a lesson",
  });
  await addChapter(page, "Publish check", "Basics");
  await addLesson(page, "Basics", "Greet Ada");

  await page
    .getByLabel(lessonEditor.instructionsLabel, { exact: true })
    .fill("## Greet Ada\n\nPrint `Hello, Ada!` on one line.");
  await openTab(page, editorFrame.codeAndTests);
  await page.getByRole("button", { name: testCaseList.add }).click();
  const testCase = page.getByRole("group", { name: testCaseList.group(1) });
  await testCase.getByLabel(testCaseList.nameLabel, { exact: true }).fill(TEST_NAME);
  await testCase.getByLabel(testCaseList.expectedLabel, { exact: true }).fill("Hello, Ada!");

  // 1. The solution fails its test case: nothing is saved, and the rule is named.
  await setCode(page, lessonEditor.starterLabel, "# Print the greeting here");
  await setCode(page, lessonEditor.solutionLabel, 'print("Hello, Ada")');
  await publishButton(page).click();
  await expect(page.getByText(editorFrame.notPublished)).toBeVisible({
    timeout: PYTHON_READY_MS,
  });
  // Named under the notice, and in the checklist on Code and tests.
  await expect(page.getByText(validation.rule.solution_passes, { exact: true })).toHaveCount(2);
  await expect(rule(page, validation.rule.solution_passes)).toContainText(validation.state.failed);
  await expect(rule(page, validation.rule.solution_passes)).toContainText(
    validation.solutionFailed([validation.testCaseRef(1, TEST_NAME)]),
  );
  await expect(page.getByText(editorFrame.unsaved)).toBeVisible();
  await expect(editorBadge(page, "Greet Ada", lessonEditor.statusNow.draft)).toBeVisible();
  await noAxeViolations(page);

  // 2. The starter already passes: refused, because a learner has nothing to do.
  await setCode(page, lessonEditor.solutionLabel, 'print("Hello, Ada!")');
  await setCode(page, lessonEditor.starterLabel, 'print("Hello, Ada!")');
  await publishButton(page).click();
  await expect(rule(page, validation.rule.starter_fails)).toContainText(validation.state.failed, {
    timeout: VALIDATION_MS,
  });
  await expect(rule(page, validation.rule.solution_passes)).toContainText(validation.state.passed);
  await expect(rule(page, validation.rule.starter_fails)).toContainText(validation.starterPasses);
  await expect(page.getByText(editorFrame.notPublished)).toBeVisible();

  // 3. Every rule passes: one click validates, saves, and publishes.
  await setCode(page, lessonEditor.starterLabel, 'print("Hello")');
  await publishButton(page).click();
  await expect(page.getByText(editorFrame.published)).toBeVisible({ timeout: VALIDATION_MS });
  await expect(editorBadge(page, "Greet Ada", lessonEditor.statusNow.published)).toBeVisible();
  await expect(page.getByText(editorFrame.allSaved)).toBeVisible();
  await expect(page.getByText(editorFrame.validatedAgo(0))).toBeVisible();
  await noAxeViolations(page);

  // The database holds the status: it survives a reload.
  await page.reload();
  await openTab(page, editorFrame.settings);
  await expect(page.getByText(statusLine("published"), { exact: true })).toBeVisible();

  // 4. Moving it back to draft asks first and says what learners will see.
  await page.getByRole("button", { name: lessonStatus.action.draft, exact: true }).click();
  const dialog = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.draft });
  await expect(dialog).toContainText(lessonStatus.confirmBody.draft);
  await noAxeViolations(page);
  await dialog.getByRole("button", { name: lessonStatus.action.draft, exact: true }).click();
  await expect(page.getByText(statusLine("draft"), { exact: true })).toBeVisible();

  removeAdmin(address);
});
