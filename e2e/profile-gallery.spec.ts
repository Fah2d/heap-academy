import { expect, test, type Page } from "@playwright/test";
import { MAX_SOURCE_BYTES } from "../src/domain/avatar";
import { profileGallery } from "../src/messages/gallery";
import { DELETE_CONFIRMATION } from "../src/features/profile/confirmation";
import { t, words } from "./messages";
import { hideDevelopmentOverlay, noAxeViolations } from "./journeys";
import { BANDS, canvasPixel, QUARTERS } from "./picture-files";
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
    await hideDevelopmentOverlay(page);
    await expect(page.getByRole("button", { name: words.system.errorPage.retry })).toBeVisible();
    await noAxeViolations(page);
    await saveScreen(page, "profile-could-not-load", width, { workPackage: WORK_PACKAGE });
  });
}

// The profile picture's states (docs/spec/12-profile-picture-plan.md
// section 4; WP-12.1). The sample learner has no picture, and the sample
// actions answer as the address asks: never, yes, no, or "too many changes".
// The real bucket, with a real learner, is e2e/profile-picture-journey.spec.ts.
const PICTURE_PACKAGE = "WP-12.1";
const PICTURE_WIDTHS = [375, 768, 1280];

/**
 * A saved or removed picture refreshes the page, which renders its metadata
 * again. Axe waits for the title to be back, so it never reads the page while
 * the title is being replaced (once, under the full suite's load).
 */
async function refreshed(page: Page) {
  await expect(page).toHaveTitle(new RegExp(profileGallery.title));
}

async function placePicture(page: Page, width: number, outcome: string) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/dev/profile?picture=${outcome}`);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: words.profile.changePicture }).click();
  await (await chooser).setFiles({ name: "quarters.png", mimeType: "image/png", buffer: QUARTERS });
  await expect(page.getByRole("group", { name: words.profile.placeLabel })).toBeFocused();
}

async function chooseFile(
  page: Page,
  width: number,
  file: { name: string; mimeType: string; buffer: Buffer },
) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/dev/profile");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: words.profile.changePicture }).click();
  await (await chooser).setFiles(file);
}

for (const width of PICTURE_WIDTHS) {
  test(`[FR-PRF-02] [NFR-A11Y-05] placing a picture at ${String(width)} px`, async ({ page }) => {
    await placePicture(page, width, "succeeds");
    await expect(page.getByText(words.profile.placeHelp)).toBeVisible();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-placing", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  test(`[FR-PRF-02] a picture being saved at ${String(width)} px`, async ({ page }) => {
    await placePicture(page, width, "hangs");
    await page.getByRole("button", { name: words.profile.savePicture }).click();
    await expect(page.getByRole("button", { name: words.profile.savingPicture })).toBeVisible();
    await expect(page.getByRole("button", { name: words.profile.cancel })).toBeDisabled();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-saving", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  test(`[FR-PRF-02] a saved picture, and the dialog that removes it, at ${String(width)} px`, async ({
    page,
  }) => {
    await placePicture(page, width, "succeeds");
    await page.getByRole("button", { name: words.profile.savePicture }).click();
    await expect(page.getByRole("main").getByText(words.profile.pictureSaved)).toBeVisible();
    await expect(page.getByRole("button", { name: words.profile.changePicture })).toBeFocused();
    const picture = main(page).getByRole("img", { name: profileGallery.sampleName });
    await expect(picture).toHaveAttribute("src", /^data:image\/webp;base64,/);
    await refreshed(page);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-saved", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
    await page.getByRole("button", { name: words.profile.removePicture }).click();
    const dialog = page.getByRole("alertdialog", { name: words.profile.removeTitle });
    await expect(dialog.getByText(words.profile.removeBody)).toBeVisible();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-remove-dialog", width, {
      workPackage: PICTURE_PACKAGE,
      element: dialog,
    });
    await dialog.getByRole("button", { name: words.profile.removePicture }).click();
    await expect(page.getByRole("main").getByText(words.profile.pictureRemoved)).toBeVisible();
    await expect(page.getByRole("button", { name: words.profile.changePicture })).toBeFocused();
    await expect(main(page).getByRole("img", { name: profileGallery.sampleName })).toHaveText(
      profileGallery.sampleName.slice(0, 1).toLocaleUpperCase(),
    );
    await refreshed(page);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-removed", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  for (const { outcome, name, shows } of [
    { outcome: "fails", name: "picture-failed", shows: words.profile.pictureFailed },
    {
      outcome: "rate_limited",
      name: "picture-rate-limited",
      shows: t("profile.pictureRateLimited", { count: 10 }),
    },
  ]) {
    test(`[FR-PRF-02] the picture state ${name} at ${String(width)} px`, async ({ page }) => {
      await placePicture(page, width, outcome);
      await page.getByRole("button", { name: words.profile.savePicture }).click();
      await expect(page.getByRole("main").getByText(shows)).toBeVisible();
      // The placed square stays, so the learner can try again.
      await expect(page.getByRole("button", { name: words.profile.savePicture })).toBeEnabled();
      await expect(page.getByRole("group", { name: words.profile.placeLabel })).toBeVisible();
      await noSidewaysScroll(page);
      await noAxeViolations(page);
      await saveScreen(page, name, width, { workPackage: PICTURE_PACKAGE, element: main(page) });
    });
  }

  test(`[FR-PRF-02] a file that is not a picture at ${String(width)} px`, async ({ page }) => {
    // Named a PNG, but its bytes are not one: the browser cannot draw it.
    await chooseFile(page, width, {
      name: "notes.png",
      mimeType: "image/png",
      buffer: Buffer.from("not a picture"),
    });
    await expect(page.getByRole("main").getByText(words.profile.pictureNotImage)).toBeVisible();
    await expect(page.getByRole("group", { name: words.profile.placeLabel })).toHaveCount(0);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-not-an-image", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  test(`[FR-PRF-02] a picture larger than 10 MB at ${String(width)} px`, async ({ page }) => {
    await chooseFile(page, width, {
      name: "large.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(MAX_SOURCE_BYTES + 1),
    });
    await expect(
      page.getByRole("main").getByText(t("profile.pictureTooLarge", { megabytes: 10 })),
    ).toBeVisible();
    await expect(page.getByRole("group", { name: words.profile.placeLabel })).toHaveCount(0);
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-too-large", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  // A learner who already has a picture: the first save succeeds, and the
  // sample then answers "not now", or never, to every later change.
  async function withPicture(page: Page, outcome: string) {
    await placePicture(page, width, outcome);
    await page.getByRole("button", { name: words.profile.savePicture }).click();
    await expect(page.getByRole("main").getByText(words.profile.pictureSaved)).toBeVisible();
    await refreshed(page);
  }

  test(`[FR-PRF-02] a new picture that cannot be saved keeps the old one at ${String(width)} px`, async ({
    page,
  }) => {
    await withPicture(page, "fails_after_save");
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: words.profile.changePicture }).click();
    await (await chooser).setFiles({ name: "bands.png", mimeType: "image/png", buffer: BANDS });
    await page.getByRole("button", { name: words.profile.savePicture }).click();
    await expect(page.getByRole("main").getByText(words.profile.pictureFailedKept)).toBeVisible();
    // The saved picture still shows, and the new one is still placed.
    await expect(main(page).getByRole("img", { name: profileGallery.sampleName })).toHaveAttribute(
      "src",
      /^data:image\/webp;base64,/,
    );
    await expect(page.getByRole("group", { name: words.profile.placeLabel })).toBeVisible();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "picture-failed-kept", width, {
      workPackage: PICTURE_PACKAGE,
      element: main(page),
    });
  });

  for (const { outcome, name, shows } of [
    { outcome: "hangs_after_save", name: "picture-removing", shows: words.profile.removingPicture },
    {
      outcome: "fails_after_save",
      name: "picture-remove-failed",
      shows: words.profile.removeFailed,
    },
  ]) {
    test(`[FR-PRF-02] the removal state ${name} at ${String(width)} px`, async ({ page }) => {
      await withPicture(page, outcome);
      await page.getByRole("button", { name: words.profile.removePicture }).click();
      const dialog = page.getByRole("alertdialog", { name: words.profile.removeTitle });
      await dialog.getByRole("button", { name: words.profile.removePicture }).click();
      await expect(page.getByRole("main").getByText(shows)).toBeVisible();
      // Until the answer comes, or after a failure, the picture is still there.
      await expect(
        main(page).getByRole("img", { name: profileGallery.sampleName }),
      ).toHaveAttribute("src", /^data:image\/webp;base64,/);
      await noSidewaysScroll(page);
      await noAxeViolations(page);
      await saveScreen(page, name, width, { workPackage: PICTURE_PACKAGE, element: main(page) });
    });
  }
}

// Design review 2, MINOR 7: after a keyboard press, focus moved by the page
// shows the ring, on the round, clipped circle too.
test("[FR-PRF-02] [NFR-A11Y-03] the circle shows its focus ring when a picture is picked from the keyboard, at 375 px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await page.goto("/dev/profile");
  await refreshed(page);
  const change = page.getByRole("button", { name: words.profile.changePicture });
  // Tab from the top of the page until Change picture has focus.
  for (let press = 0; press < 30; press += 1) {
    if (await change.evaluate((element) => element === document.activeElement)) break;
    await page.keyboard.press("Tab");
  }
  await expect(change).toBeFocused();
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles({ name: "quarters.png", mimeType: "image/png", buffer: QUARTERS });
  const circle = page.getByRole("group", { name: words.profile.placeLabel });
  await expect(circle).toBeFocused();
  expect(await circle.evaluate((element) => element.matches(":focus-visible"))).toBe(true);
  await noSidewaysScroll(page);
  await noAxeViolations(page);
  await saveScreen(page, "picture-placing-keyboard", 375, {
    workPackage: PICTURE_PACKAGE,
    element: main(page),
  });
});

// Design review 3, MAJOR 1: the pointer and both Cancel buttons, in the built
// page, not only in the unit tests.
test("[FR-PRF-02] dragging the picture moves what shows in the circle", async ({ page }) => {
  await placePicture(page, 1280, "succeeds");
  const [red = 0, , blue = 0] = await canvasPixel(page, 100, 10);
  expect(red).toBeGreaterThan(blue);
  const circle = page.getByRole("group", { name: words.profile.placeLabel });
  const box = await circle.boundingBox();
  if (box === null) throw new Error("the circle has no box");
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  // Dragging the picture left shows more of its right side, as ArrowLeft does.
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  await page.mouse.move(middle.x - box.width / 2, middle.y, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => {
      const [movedRed = 0, , movedBlue = 0] = await canvasPixel(page, 100, 10);
      return movedBlue > movedRed;
    })
    .toBe(true);
});

test("[FR-PRF-02] Cancel leaves the placing step, saves nothing, and gives focus back to Change picture", async ({
  page,
}) => {
  await placePicture(page, 1280, "succeeds");
  await page.getByRole("button", { name: words.profile.cancel }).click();
  await expect(page.getByRole("group", { name: words.profile.placeLabel })).toHaveCount(0);
  await expect(page.getByRole("button", { name: words.profile.changePicture })).toBeFocused();
  await expect(page.getByRole("main").getByText(words.profile.pictureSaved)).toHaveCount(0);
  await expect(main(page).getByRole("img", { name: profileGallery.sampleName })).toHaveText(
    profileGallery.sampleName.slice(0, 1).toLocaleUpperCase(),
  );
  await noAxeViolations(page);
});

test("[FR-PRF-02] Cancel in the remove dialog keeps the picture and gives focus back to Remove picture", async ({
  page,
}) => {
  await placePicture(page, 1280, "succeeds");
  await page.getByRole("button", { name: words.profile.savePicture }).click();
  await expect(page.getByRole("main").getByText(words.profile.pictureSaved)).toBeVisible();
  await refreshed(page);
  const remove = page.getByRole("button", { name: words.profile.removePicture });
  await remove.click();
  const dialog = page.getByRole("alertdialog", { name: words.profile.removeTitle });
  await dialog.getByRole("button", { name: words.profile.cancel }).click();
  await expect(dialog).toHaveCount(0);
  await expect(remove).toBeFocused();
  await expect(main(page).getByRole("img", { name: profileGallery.sampleName })).toHaveAttribute(
    "src",
    /^data:image\/webp;base64,/,
  );
  await noAxeViolations(page);
});
