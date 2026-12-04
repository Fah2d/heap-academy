import { expect, test, type Page } from "@playwright/test";
import { profileGallery } from "../src/messages/gallery";
import { DELETE_CONFIRMATION } from "../src/features/profile/confirmation";
import { words } from "./messages";
import { noAxeViolations } from "./journeys";
import { saveScreen } from "./screens";

// The profile's states (docs/spec/03-experience.md sections 5.5 and 8) on the
// development-only page /dev/profile, with sample numbers and answers that
// never reach a server, so each state can be checked with axe and seen
// (WP-8.1 design review, B3). The real page, with a real account and a real
// deletion, is J-10 (e2e/j10-delete-account-journey.spec.ts). Runs in the
// `gallery` project, against the development server.

const WORK_PACKAGE = "WP-8.2";
// 320 px is the narrowest width NFR-A11Y-05 names; the rest are the screenshot widths.
const WIDTHS = [320, 375, 768, 1280];
const DIALOG_WIDTHS = [375, 1280];

// The page is a development page inside the real layout, whose header shows
// the visitor's own state (a guest, beside a Sign out button). So the screens
// are of the main region and of the dialog only; the real header's states
// have their own screens (WP-9.1 design review, m3).
const main = (page: Page) => page.getByRole("main");

async function noSidewaysScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

for (const width of WIDTHS) {
  test(`[FR-PRF-01] [NFR-A11Y-05] a learner's profile with progress at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/profile");
    await expect(
      page.getByRole("heading", { level: 1, name: words.profile.heading }),
    ).toBeVisible();
    await expect(page.getByText(profileGallery.sampleName, { exact: true })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: words.profile.coursesHeading }),
    ).toBeVisible();
    await expect(page.getByText(words.profile.empty)).toHaveCount(0);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    if (width !== 320)
      await saveScreen(page, "profile-filled", width, {
        workPackage: WORK_PACKAGE,
        element: main(page),
      });
  });

  test(`[FR-PRF-01] [NFR-A11Y-05] a new learner's profile at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/profile?state=empty");
    await expect(page.getByText(words.profile.empty)).toBeVisible();
    await expect(page.getByRole("link", { name: words.profile.coursesLink })).toBeVisible();
    await expect(
      page.getByRole("heading", { level: 2, name: words.profile.coursesHeading }),
    ).toHaveCount(0);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    if (width !== 320)
      await saveScreen(page, "profile-empty", width, {
        workPackage: WORK_PACKAGE,
        element: main(page),
      });
  });

  test(`[FR-PRF-02] [NFR-A11Y-05] a display name that cannot be saved says why at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/profile");
    await page.getByRole("button", { name: words.profile.changeName }).click();
    const field = page.getByRole("textbox", { name: words.profile.nameLabel });
    await field.fill("");
    await page.getByRole("button", { name: words.profile.saveName }).click();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(page.getByText(words.profile.nameProblem.empty)).toBeVisible();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    if (width !== 320) {
      await saveScreen(page, "profile-name-error", width, {
        workPackage: WORK_PACKAGE,
        element: main(page),
      });
    }
  });
}

async function openDeletion(page: Page, width: number, deletion: string) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/dev/profile?deletion=${deletion}`);
  await page.getByRole("button", { name: words.profile.deleteAccount }).click();
  const dialog = page.getByRole("dialog", { name: words.profile.deleteTitle });
  await expect(dialog.getByText(words.profile.deleteWarning, { exact: true })).toBeVisible();
  // Once the account is deleted the dialog's title names the outcome, so the
  // states after it find the one dialog by its role alone.
  return page.getByRole("dialog");
}

for (const width of DIALOG_WIDTHS) {
  test(`[FR-PRF-03] the delete dialog, and a mistyped word, at ${String(width)} px`, async ({
    page,
  }) => {
    const dialog = await openDeletion(page, width, "succeeds");
    await noAxeViolations(page);
    await saveScreen(page, "profile-delete-dialog", width, {
      workPackage: WORK_PACKAGE,
      element: dialog,
    });
    await dialog.getByRole("textbox", { name: words.profile.confirmLabel }).fill("delete");
    await dialog.getByRole("button", { name: words.profile.deleteAccount }).click();
    await expect(dialog.getByText(words.profile.confirmProblem, { exact: true })).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "profile-delete-mistyped", width, {
      workPackage: WORK_PACKAGE,
      element: dialog,
    });
  });

  for (const { deletion, name, shows } of [
    { deletion: "hangs", name: "profile-deleting", shows: words.profile.deleting },
    { deletion: "succeeds", name: "profile-deleted", shows: words.profile.deleted },
    { deletion: "fails", name: "profile-delete-failed", shows: words.profile.deleteFailed },
  ]) {
    test(`[FR-PRF-03] the deletion state ${name} at ${String(width)} px`, async ({ page }) => {
      const dialog = await openDeletion(page, width, deletion);
      await dialog
        .getByRole("textbox", { name: words.profile.confirmLabel })
        .fill(DELETE_CONFIRMATION);
      await dialog.getByRole("button", { name: words.profile.deleteAccount }).click();
      // A failure is a notice, which names its kind before the sentence.
      await expect(dialog).toContainText(shows);
      if (deletion === "succeeds") {
        await expect(dialog).toHaveAccessibleName(words.profile.deletedTitle);
        await expect(dialog.getByRole("link", { name: words.profile.deletedHome })).toBeVisible();
      }
      await noAxeViolations(page);
      await saveScreen(page, name, width, { workPackage: WORK_PACKAGE, element: dialog });
    });
  }
}

// A profile that cannot be read ends on the shared error page with Try again
// (src/features/profile/components/profile-page.tsx; section 8). The
// development page that fails on purpose shows that same page.
for (const width of [375, 1280]) {
  test(`[FR-SYS-01] a profile that could not load shows the shared error page at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/error");
    await expect(
      page.getByRole("heading", { level: 1, name: words.system.errorPage.heading }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: words.system.errorPage.retry })).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "profile-could-not-load", width, { workPackage: WORK_PACKAGE });
  });
}
