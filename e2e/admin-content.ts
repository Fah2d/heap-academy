import { expect, type Page } from "@playwright/test";
import {
  contentTree,
  courseEditor,
  editorFrame,
  lessonEditor,
  testCaseList,
} from "../src/messages/admin";

// Steps the admin journeys share on the two-pane dashboard
// (docs/spec/10-redesign-plan.md section 5.1): a course made from the tree's
// "Course", a chapter and a lesson added from the tree and renamed, a tab
// opened, code typed into a code editor, and a lesson written so that it
// passes validation.

/** The tree on the dashboard's left. */
export const tree = (page: Page) =>
  page.getByRole("navigation", { name: contentTree.label, exact: true });

/** Opens one tab of the open editor. */
export async function openTab(page: Page, name: string) {
  const tab = page.getByRole("tab", { name, exact: true });
  await tab.click();
  await expect(tab).toHaveAttribute("aria-selected", "true");
}

/** Makes a course from the tree's "Course", and waits for its editor. */
export async function createCourse(
  page: Page,
  course: { title: string; slug: string; summary: string; outcome: string },
) {
  await tree(page).getByRole("link", { name: contentTree.addCourseLabel }).click();
  await page.getByLabel(courseEditor.titleLabel, { exact: true }).fill(course.title);
  await page.getByLabel(courseEditor.slugLabel, { exact: true }).fill(course.slug);
  await page.getByLabel(courseEditor.summaryLabel, { exact: true }).fill(course.summary);
  await page.getByLabel(courseEditor.outcomeLabel(1), { exact: true }).fill(course.outcome);
  await page.getByRole("button", { name: courseEditor.create }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(course.title);
}

/** Adds a chapter to a course from the tree, then renames it from "New chapter". */
export async function addChapter(page: Page, course: string, title: string) {
  await tree(page)
    .getByRole("button", { name: contentTree.addChapterLabel(course), exact: true })
    .click();
  const rename = page.getByLabel(courseEditor.renameTitleLabel(contentTree.newChapterTitle), {
    exact: true,
  });
  await rename.fill(title);
  await page.getByRole("button", { name: courseEditor.saveChapter }).click();
  await expect(page.getByRole("heading", { level: 3, name: title })).toBeVisible();
  // Other courses, collapsed, may hold a chapter of the same name.
  await expect(
    tree(page).getByText(title, { exact: false }).filter({ visible: true }).first(),
  ).toBeVisible();
}

/** Adds a lesson to a chapter from the tree, then renames it from "New lesson". */
export async function addLesson(page: Page, chapter: string, title: string) {
  await tree(page)
    .getByRole("button", { name: contentTree.addLessonLabel(chapter), exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(contentTree.newLessonTitle);
  await page.getByLabel(lessonEditor.titleLabel, { exact: true }).fill(title);
  await page.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}

/** Replaces the whole content of one code editor with `code`. */
export async function setCode(page: Page, label: string, code: string) {
  const editor = page.getByRole("textbox", { name: label, exact: true });
  await editor.click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.insertText(code);
  await expect(editor).toHaveText(code.replaceAll("\n", ""));
}

/**
 * Writes a lesson that passes validation: instructions on English, then a
 * starter that fails, a solution that passes, and one test case on Code and
 * tests. Leaves Code and tests open.
 */
export async function writeLesson(
  page: Page,
  lesson: {
    instructions: string;
    starter: string;
    solution: string;
    test: string;
    expected: string;
  },
) {
  await openTab(page, editorFrame.english);
  await page.getByLabel(lessonEditor.instructionsLabel, { exact: true }).fill(lesson.instructions);
  await openTab(page, editorFrame.codeAndTests);
  await setCode(page, lessonEditor.starterLabel, lesson.starter);
  await setCode(page, lessonEditor.solutionLabel, lesson.solution);
  await page.getByRole("button", { name: testCaseList.add }).click();
  const testCase = page.getByRole("group", { name: testCaseList.group(1) });
  await testCase.getByLabel(testCaseList.nameLabel, { exact: true }).fill(lesson.test);
  await testCase.getByLabel(testCaseList.expectedLabel, { exact: true }).fill(lesson.expected);
}

/** The status badge beside the open editor's title. */
export const editorBadge = (page: Page, title: string, status: string) =>
  page
    .getByRole("region", { name: title, exact: true })
    .getByText(status, { exact: true })
    .filter({ visible: true })
    .first();
