import { expect, test, type Page } from "@playwright/test";
import { MALICIOUS } from "../src/content/markdown/malicious-fixtures";
import { contentTree, editorFrame, lessonEditor } from "../src/messages/admin";
import { removeAdmin, signInAsAdmin } from "./admin-helpers";
import { addChapter, createCourse, openTab, tree } from "./admin-content";
import { saveScreen } from "./screens";
import { noAxeViolations } from "./journeys";

// WP-4.2, redrawn in WP-10.4, against the local stack (FR-ADM-04, FR-ADM-10,
// NFR-SEC-07, T-06): an admin at aal2 adds a lesson to a new chapter from the
// content tree, writes its instructions while
// the preview renders them through the server's renderer, is shown none of
// the hostile Markdown as markup, types code in the code editor with no
// policy violation, saves, has a stale save refused, and is asked before
// leaving unsaved changes. Screens at 1280 px.

/** Every policy violation the page reports, from before its first script (as e2e/csp.spec.ts). */
async function watchViolations(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    Object.assign(window, { __violations: seen });
    document.addEventListener("securitypolicyviolation", (event) => {
      seen.push(`${event.effectiveDirective} ${event.blockedURI}`);
    });
  });
  return () => page.evaluate(() => (window as unknown as { __violations: string[] }).__violations);
}

test("[FR-ADM-04] [FR-ADM-10] [NFR-SEC-07] [T-06] add a lesson, write it with a live preview, save it, and meet a stale save", async ({
  page,
  request,
  browser,
}) => {
  test.setTimeout(180_000);
  const address = `admin-lesson-${Date.now()}@example.test`;
  const violations = await watchViolations(page);
  const dialogs: string[] = [];
  await signInAsAdmin(page, request, address);

  await createCourse(page, {
    title: "Lesson check",
    slug: `lesson-check-${Date.now()}`,
    summary: "A course made by the lesson journey.",
    outcome: "Write a lesson",
  });
  await addChapter(page, "Lesson check", "Basics");

  // The tree's Lesson adds a draft with the default title and opens its editor.
  await tree(page)
    .getByRole("button", { name: contentTree.addLessonLabel("Basics"), exact: true })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(contentTree.newLessonTitle);
  await expect(page.getByText(lessonEditor.previewEmpty).first()).toBeVisible();
  await openTab(page, editorFrame.settings);
  await expect(page.getByLabel(lessonEditor.slugLabel, { exact: true })).toHaveValue("new-lesson");
  await openTab(page, editorFrame.english);
  await page.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("Ask, then answer");

  // Hostile Markdown: the preview shows text, never markup, and nothing runs.
  page.on("dialog", (dialog) => {
    dialogs.push(dialog.message());
    void dialog.dismiss();
  });
  const instructions = page.getByLabel(lessonEditor.instructionsLabel, { exact: true });
  const preview = page.getByTestId("instructions-preview");
  for (const [name, markdown] of MALICIOUS) {
    await instructions.fill(`${markdown}\n\nMarker ${name}`);
    await expect(preview, name).toContainText(`Marker ${name}`);
    const found = await preview.evaluate((root) => ({
      elements: [
        ...root.querySelectorAll("script, iframe, img, object, embed, style, svg, form, input"),
      ].filter(
        // Not from the Markdown: the icon the page draws after a link that
        // leaves the site.
        (element) => !element.matches('a[target="_blank"] > svg[aria-hidden="true"]:last-child'),
      ).length,
      handlers: [...root.querySelectorAll("*")].flatMap((element) =>
        element.getAttributeNames().filter((attribute) => attribute.startsWith("on")),
      ),
      links: [...root.querySelectorAll("a")]
        .map((link) => link.getAttribute("href") ?? "")
        .filter((href) => !href.startsWith("https://")),
    }));
    expect(found, name).toEqual({ elements: 0, handlers: [], links: [] });
  }
  expect(dialogs).toEqual([]);

  await instructions.fill(
    "## Ask, then answer\n\nAsk for a name with `input()`, then greet that person.\n\n```python\nname = input()\n```",
  );
  // The lesson's own headings sit one level under the preview's.
  await expect(preview.getByRole("heading", { level: 3 })).toHaveText("Ask, then answer");

  // The code editor: typed code is kept, and its styles break no policy.
  await openTab(page, editorFrame.codeAndTests);
  const solution = page.getByRole("textbox", { name: lessonEditor.solutionLabel });
  await solution.click();
  await page.keyboard.type('name = input("Name? ")\nprint(f"Hello, {name}!")');
  await expect(solution).toContainText('print(f"Hello, {name}!")');
  await page.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(page.getByRole("status").filter({ hasText: editorFrame.savedDraft })).toBeVisible();
  await expect(page.getByText(editorFrame.allSaved)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ask, then answer");
  await noAxeViolations(page);
  await saveScreen(page, "admin-lesson-code", 1280, { workPackage: "WP-10.4" });
  await openTab(page, editorFrame.english);
  await noAxeViolations(page);
  await saveScreen(page, "admin-lesson-english", 1280, { workPackage: "WP-10.4" });

  // A second tab saves first; this tab's save is refused with a prompt.
  const other = await browser.newContext({ storageState: await page.context().storageState() });
  const otherPage = await other.newPage();
  await otherPage.goto(page.url());
  await otherPage
    .getByLabel(lessonEditor.titleLabel, { exact: true })
    .fill("Saved in the other tab");
  await otherPage.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(
    otherPage.getByRole("status").filter({ hasText: editorFrame.savedDraft }),
  ).toBeVisible();
  await other.close();
  await page.getByLabel(lessonEditor.titleLabel, { exact: true }).fill("Saved in this tab");
  await page.getByRole("button", { name: editorFrame.saveDraft }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(lessonEditor.failure.stale);
  await expect(page.getByText(editorFrame.unsaved)).toBeVisible();
  await noAxeViolations(page);
  await saveScreen(page, "admin-lesson-stale", 1280, { workPackage: "WP-10.4" });

  // Leaving with the unsaved change asks first; staying keeps the page.
  page.removeAllListeners("dialog");
  page.once("dialog", (dialog) => {
    expect(dialog.message()).toBe(lessonEditor.unsavedWarning);
    void dialog.dismiss();
  });
  await page
    .getByRole("navigation", { name: editorFrame.breadcrumbLabel })
    .getByRole("link", { name: "Lesson check" })
    .click();
  await expect(page.getByLabel(lessonEditor.titleLabel, { exact: true })).toHaveValue(
    "Saved in this tab",
  );
  page.once("dialog", (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.getByLabel(lessonEditor.titleLabel, { exact: true })).toHaveValue(
    "Saved in the other tab",
  );

  expect(await violations()).toEqual([]);
  removeAdmin(address);
});
