import { readFile } from "node:fs/promises";
import { expect, type Locator, test, type Page } from "@playwright/test";
import {
  adminNav,
  arabicFields,
  contentTree,
  courseEditor,
  courseSettings,
  editorFrame,
  learners,
  lessonEditor,
  lessonSettings,
  lessonStatus,
  transfer,
} from "../src/messages/admin";
import { removeAdmin, signInAsAdmin } from "./admin-helpers";
import {
  addChapter,
  addLesson,
  createCourse,
  editorBadge,
  openTab,
  tree,
  writeLesson,
} from "./admin-content";
import { noAxeViolations } from "./journeys";
import { words } from "./messages";
import { saveScreen } from "./screens";

// J-15 "Admin edits content" against the local stack
// (docs/spec/10-redesign-plan.md section 5; FR-ADM-03, FR-ADM-04, FR-ADM-09,
// FR-ADM-11, FR-ADM-12, FR-ADM-13, NFR-I18N-04): an admin at aal2 creates a
// course from the content tree, adds a chapter and two lessons, reorders the
// lessons by dragging and by the keyboard, writes one lesson in Arabic,
// publishes each with one click, sees the lesson on the public site in English
// and in Arabic, archives one and restores it, duplicates one twice, exports
// the course, and reads the Learners page. While the course is a draft, the
// admin shows it as soon on the catalog, and a guest sees its card with no
// way in; publishing turns that off (WP-11.4). axe runs on every screen, and each
// is saved at 1280 px. Validation runs in the learners' Python, so the first
// one waits for it to load.

const PYTHON_READY_MS = 60_000;
/** FR-ADM-11: a published change is on the site within one minute. */
const ON_SITE_MS = 60_000;
const shot = (page: Page, name: string) => saveScreen(page, name, 1280, { workPackage: "WP-10.4" });
/** The screens of the "Show as soon" switch (docs/spec/11-arabic-and-catalog-plan.md section 5.2). */
const soonShot = (page: Page, name: string) =>
  saveScreen(page, name, 1280, { workPackage: "WP-11.4" });

/** The lessons of the open course in the tree, in their order. */
const lessonOrder = (page: Page) =>
  tree(page)
    .getByRole("link", { name: /^Say (hello|goodbye)/ })
    .filter({ visible: true })
    .evaluateAll((links) =>
      links.map((link) => (link.textContent ?? "").replace(/\s+/g, " ").trim()),
    );

/** Sets the open lesson's address on Settings, saves it as a draft, and comes back to English. */
async function setAddress(page: Page, slug: string) {
  await openTab(page, editorFrame.settings);
  await page.getByLabel(lessonEditor.slugLabel, { exact: true }).fill(slug);
  await page.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(page.getByText(editorFrame.allSaved)).toBeVisible();
  await openTab(page, editorFrame.english);
}

/** Opens a lesson from the tree. */
async function openLesson(page: Page, title: string) {
  await openTreeLink(
    page,
    tree(page)
      .getByRole("link", { name: new RegExp(`^${title}\\s*(,|$)`) })
      .first(),
    title,
  );
}

/**
 * Follows a link in the tree and waits for its address: a copy has the same
 * title as the lesson it came from, so the heading alone does not say the
 * new page is open.
 */
async function openTreeLink(page: Page, link: Locator, title: string) {
  const href = await link.getAttribute("href");
  expect(href).not.toBeNull();
  await link.click();
  await expect(page).toHaveURL((url) => url.pathname === href);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
}

test("[J-15] [FR-ADM-03] [FR-ADM-04] [FR-ADM-09] [FR-ADM-11] [FR-ADM-12] [FR-ADM-13] [NFR-I18N-04] the owner builds, publishes, archives, restores, duplicates and exports content from the two-pane dashboard", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(360_000);
  const stamp = String(Date.now());
  const address = `admin-j15-${stamp}@example.test`;
  const course = `Content journey ${stamp.slice(-5)}`;
  const courseSlug = `j15-${stamp}`;
  await signInAsAdmin(page, request, address);

  // The dashboard: the content tree beside the course list, under Content and Learners.
  const dashboardNav = page.getByRole("navigation", { name: adminNav.label });
  await expect(dashboardNav.getByRole("link", { name: adminNav.content })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(dashboardNav.getByRole("link", { name: adminNav.learners })).toBeVisible();
  await expect(tree(page)).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-dashboard");

  // A course from the tree's "Course".
  await tree(page).getByRole("link", { name: contentTree.addCourseLabel }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(courseEditor.newTitle);
  await noAxeViolations(page);
  await shot(page, "admin-new-course");
  await page.goBack();
  await createCourse(page, {
    title: course,
    slug: courseSlug,
    summary: "A course made by the J-15 journey.",
    outcome: "Say hello and goodbye",
  });
  await expect(page.getByRole("tab", { name: editorFrame.arabicMissing })).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-course-english");

  // The course in Arabic, and its level.
  await openTab(page, editorFrame.arabicMissing);
  await page.getByLabel(arabicFields.titleLabel, { exact: true }).fill("رحلة المحتوى");
  await page.getByLabel(arabicFields.summaryLabel, { exact: true }).fill("دورة صنعتها الرحلة.");
  await expect(page.getByRole("tab", { name: editorFrame.arabic, exact: true })).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-course-arabic");
  await openTab(page, editorFrame.settings);
  await page.getByLabel(courseSettings.levelLabel, { exact: true }).selectOption("beginner");
  // The draft shows as soon on the catalog.
  const announce = page.getByRole("switch", { name: courseSettings.announceLabel });
  await expect(announce).not.toBeChecked();
  await expect(announce).toBeEnabled();
  await page.getByText(courseSettings.announceLabel, { exact: true }).click();
  await expect(announce).toBeChecked();
  await page.getByRole("button", { name: courseEditor.save }).click();
  await expect(page.getByRole("status").filter({ hasText: courseEditor.saved })).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-course-settings");
  await soonShot(page, "admin-course-show-as-soon");

  // A guest sees its soon card within a minute: Soon and the title, and no
  // link. Its address answers not-found.
  {
    const guestContext = await browser.newContext();
    const guest = await guestContext.newPage();
    const card = guest.getByRole("listitem").filter({ hasText: course });
    await expect
      .poll(
        async () => {
          await guest.goto("/courses");
          return card.count();
        },
        { timeout: ON_SITE_MS },
      )
      .toBe(1);
    await expect(card).toHaveAttribute("data-soon", "");
    await expect(card.getByRole("heading", { level: 2 })).toHaveText(
      `${words.catalog.common.soon}${words.catalog.common.soonSeparator}${course}`,
    );
    await expect(card.getByRole("link")).toHaveCount(0);
    expect((await request.get(`/courses/${courseSlug}`)).status()).toBe(404);
    await guestContext.close();
  }

  // A chapter, then two lessons, each written so that it passes validation.
  await addChapter(page, course, "Basics");
  await noAxeViolations(page);
  await shot(page, "admin-course-chapters");
  for (const [title, slug, word] of [
    ["Say hello", "say-hello", "Hello"],
    ["Say goodbye", "say-goodbye", "Goodbye"],
  ] as const) {
    await addLesson(page, "Basics", title);
    await setAddress(page, slug);
    await writeLesson(page, {
      instructions: `## ${title}\n\nPrint \`${word}!\` on one line.`,
      starter: `# Print ${word} here`,
      solution: `print("${word}!")`,
      test: `Prints ${word}!`,
      expected: `${word}!`,
    });
    await page.getByRole("button", { name: editorFrame.saveDraft }).click();
    await expect(page.getByText(editorFrame.allSaved)).toBeVisible();
  }
  expect(await lessonOrder(page)).toEqual([
    `Say hello, ${contentTree.status.draft}`,
    `Say goodbye, ${contentTree.status.draft}`,
  ]);

  // Reorder by dragging: Say goodbye's handle above Say hello. The order is saved.
  const goodbyeHandle = tree(page).getByRole("button", {
    name: contentTree.reorder("Say goodbye"),
  });
  const helloHandle = tree(page).getByRole("button", { name: contentTree.reorder("Say hello") });
  // The tree scrolls inside its pane; the mouse needs both handles in view.
  await helloHandle.scrollIntoViewIfNeeded();
  await goodbyeHandle.scrollIntoViewIfNeeded();
  const from = await goodbyeHandle.boundingBox();
  const to = await helloHandle.boundingBox();
  if (from === null || to === null) throw new Error("The reorder handles are not laid out.");
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2 - 8, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 4, { steps: 12 });
  await page.mouse.up();
  await expect(tree(page).getByText(contentTree.moved)).toBeAttached();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say goodbye, ${contentTree.status.draft}`,
      `Say hello, ${contentTree.status.draft}`,
    ]);
  await page.reload();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say goodbye, ${contentTree.status.draft}`,
      `Say hello, ${contentTree.status.draft}`,
    ]);

  // Reorder by the keyboard: Space, Down, Space puts Say goodbye back second.
  await tree(page)
    .getByRole("button", { name: contentTree.reorder("Say goodbye") })
    .focus();
  await page.keyboard.press("Space");
  await expect(page.getByText(contentTree.pickedUp("Say goodbye", 0, 2))).toBeAttached();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByText(contentTree.movedTo("Say goodbye", 1, 2))).toBeAttached();
  await page.keyboard.press("Space");
  await expect(page.getByText(contentTree.dropped("Say goodbye", 1, 2))).toBeAttached();
  await expect(tree(page).getByText(contentTree.moved)).toBeAttached();
  await page.reload();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say hello, ${contentTree.status.draft}`,
      `Say goodbye, ${contentTree.status.draft}`,
    ]);
  await openTab(page, editorFrame.codeAndTests);
  await noAxeViolations(page);
  await shot(page, "admin-lesson-code-and-tests");

  // Say hello in Arabic: the tab says missing until the title and instructions are written.
  await openLesson(page, "Say hello");
  await noAxeViolations(page);
  await shot(page, "admin-lesson-editor");
  await openTab(page, editorFrame.arabicMissing);
  await page.getByLabel(arabicFields.titleLabel, { exact: true }).fill("قل مرحبا");
  await page
    .getByLabel(arabicFields.instructionsLabel, { exact: true })
    .fill("## قل مرحبا\n\nاطبع `Hello!` في سطر واحد.");
  await expect(page.getByRole("tab", { name: editorFrame.arabic, exact: true })).toBeVisible();
  const arabicPreview = page.getByTestId("instructions-preview-ar");
  await expect(arabicPreview).toHaveAttribute("dir", "rtl");
  await expect(arabicPreview.getByRole("heading", { level: 3 })).toHaveText("قل مرحبا");
  await noAxeViolations(page);
  await shot(page, "admin-lesson-arabic-tab");

  // Publish with one click: validate, save and publish, for each lesson.
  await page.getByRole("button", { name: editorFrame.saveAndPublish }).click();
  await expect(page.getByText(editorFrame.published)).toBeVisible({ timeout: PYTHON_READY_MS });
  await expect(editorBadge(page, "Say hello", lessonEditor.statusNow.published)).toBeVisible();
  await expect(page.getByText(editorFrame.validatedAgo(0))).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-lesson-published");
  await openLesson(page, "Say goodbye");
  await page.getByRole("button", { name: editorFrame.saveAndPublish }).click();
  await expect(page.getByText(editorFrame.published)).toBeVisible({ timeout: PYTHON_READY_MS });

  // The course goes live from its Settings.
  await tree(page).getByRole("link", { name: course, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(course);
  await openTab(page, editorFrame.settings);
  await page
    .getByRole("button", { name: courseEditor.statusAction.published, exact: true })
    .click();
  await expect(
    page.getByText(courseEditor.statusNow(courseEditor.statusName.published)),
  ).toBeVisible();
  const publishedAt = Date.now();
  // Published, it is no longer soon, and only a draft can be.
  await expect(announce).not.toBeChecked();
  await expect(announce).toBeDisabled();
  await expect(page.getByText(courseSettings.announceDraftOnly)).toBeVisible();
  await soonShot(page, "admin-course-show-as-soon-disabled");

  // A guest sees the lesson within a minute, in English and in Arabic.
  const guestContext = await browser.newContext();
  const guest = await guestContext.newPage();
  for (const [path, heading] of [
    [`/learn/${courseSlug}/say-hello`, "Say hello"],
    [`/ar/learn/${courseSlug}/say-hello`, "قل مرحبا"],
  ] as const) {
    await expect
      .poll(
        async () => {
          await guest.goto(path);
          return guest.getByRole("heading", { level: 1 }).textContent();
        },
        { timeout: ON_SITE_MS },
      )
      .toBe(heading);
  }
  await expect(guest.locator("html")).toHaveAttribute("dir", "rtl");
  expect(Date.now() - publishedAt).toBeLessThanOrEqual(2 * ON_SITE_MS);
  await guestContext.close();

  // Archive Say goodbye: it asks first, and leaves the tree until Show archived.
  await openLesson(page, "Say goodbye");
  await openTab(page, editorFrame.settings);
  await page.getByRole("button", { name: lessonStatus.action.archived, exact: true }).click();
  const archive = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.archived });
  await expect(archive).toContainText(lessonStatus.confirmBody.archived);
  await noAxeViolations(page);
  await shot(page, "admin-lesson-archive-question");
  await archive.getByRole("button", { name: lessonStatus.action.archived, exact: true }).click();
  await expect(editorBadge(page, "Say goodbye", lessonEditor.statusNow.archived)).toBeVisible();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([`Say hello, ${contentTree.status.published}`]);
  await tree(page).getByRole("checkbox", { name: contentTree.showArchived }).check();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say hello, ${contentTree.status.published}`,
      `Say goodbye, ${contentTree.status.archived}`,
    ]);
  await noAxeViolations(page);
  await shot(page, "admin-tree-archived");

  // Restore it as a draft: it asks first too.
  await page.getByRole("button", { name: lessonStatus.action.restore, exact: true }).click();
  const restore = page.getByRole("alertdialog", { name: lessonStatus.confirmTitle.restore });
  await expect(restore).toContainText(lessonStatus.confirmBody.restore);
  await restore.getByRole("button", { name: lessonStatus.action.restore, exact: true }).click();
  await expect(editorBadge(page, "Say goodbye", lessonEditor.statusNow.draft)).toBeVisible();
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say hello, ${contentTree.status.published}`,
      `Say goodbye, ${contentTree.status.draft}`,
    ]);

  // Duplicate Say hello twice: the copies open as drafts at -copy, then -copy-2.
  for (const slug of ["say-hello-copy", "say-hello-copy-2"]) {
    await openLesson(page, "Say hello");
    await openTab(page, editorFrame.settings);
    await page.getByRole("button", { name: lessonSettings.duplicate }).click();
    await expect(page.getByLabel(lessonEditor.slugLabel, { exact: true })).toHaveValue(slug);
    await expect(editorBadge(page, "Say hello", lessonEditor.statusNow.draft)).toBeVisible();
  }
  await openTab(page, editorFrame.settings);
  await noAxeViolations(page);
  await shot(page, "admin-lesson-settings-copy");

  // Export the second copy alone: one lesson file, named for its address.
  const lessonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: lessonSettings.exportLesson }).click();
  const lessonFile = await lessonDownload;
  expect(lessonFile.suggestedFilename()).toBe("say-hello-copy-2.lesson.json");
  const exportedLesson = JSON.parse(await readFile(await lessonFile.path(), "utf8")) as {
    slug: string;
    title: string;
  };
  expect(exportedLesson).toMatchObject({ slug: "say-hello-copy-2", title: "Say hello" });
  await expect(
    page.getByText(lessonSettings.exported("say-hello-copy-2.lesson.json")),
  ).toBeVisible();

  // Export the course: one JSON file with every lesson, named for its address.
  await tree(page).getByRole("link", { name: course, exact: true }).click();
  await openTab(page, editorFrame.settings);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: transfer.exportCourse }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toBe(`${courseSlug}.json`);
  const exported = JSON.parse(await readFile(await download.path(), "utf8")) as {
    title: string;
    chapters: { lessons: { slug: string }[] }[];
  };
  expect(exported.title).toBe(course);
  expect(exported.chapters.flatMap((chapter) => chapter.lessons.map((l) => l.slug))).toEqual([
    "say-hello",
    "say-goodbye",
    "say-hello-copy",
    "say-hello-copy-2",
  ]);
  await expect(page.getByText(transfer.exported(`${courseSlug}.json`))).toBeVisible();

  // Delete the second copy, a draft no learner completed: it asks, then the course opens without it.
  await openTreeLink(
    page,
    tree(page)
      .getByRole("link", { name: new RegExp(`^Say hello\\s*, ${contentTree.status.draft}$`) })
      .last(),
    "Say hello",
  );
  await openTab(page, editorFrame.settings);
  await expect(page.getByLabel(lessonEditor.slugLabel, { exact: true })).toHaveValue(
    "say-hello-copy-2",
  );
  await page.getByRole("button", { name: lessonSettings.delete }).click();
  const removing = page.getByRole("alertdialog", { name: lessonSettings.deleteTitle });
  await expect(removing).toContainText(lessonSettings.deleteBody("Say hello", "say-hello-copy-2"));
  await noAxeViolations(page);
  await shot(page, "admin-lesson-delete-question");
  await removing.getByRole("button", { name: lessonSettings.delete }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(course);
  await expect
    .poll(() => lessonOrder(page))
    .toEqual([
      `Say hello, ${contentTree.status.published}`,
      `Say goodbye, ${contentTree.status.draft}`,
      `Say hello, ${contentTree.status.draft}`,
    ]);
  // The copy left is the first one: Delete removed the lesson it was asked for.
  await openTreeLink(
    page,
    tree(page)
      .getByRole("link", { name: new RegExp(`^Say hello\\s*, ${contentTree.status.draft}$`) })
      .last(),
    "Say hello",
  );
  await openTab(page, editorFrame.settings);
  await expect(page.getByLabel(lessonEditor.slugLabel, { exact: true })).toHaveValue(
    "say-hello-copy",
  );

  // Learners: each course's totals and the last seven days, from the database.
  await dashboardNav.getByRole("link", { name: adminNav.learners }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(learners.title);
  await expect(page.getByRole("table", { name: learners.tableCaption(course) })).toBeVisible();
  await noAxeViolations(page);
  await shot(page, "admin-learners");

  removeAdmin(address);
});
