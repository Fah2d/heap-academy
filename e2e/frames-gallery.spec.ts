import { expect, test, type Locator, type Page } from "@playwright/test";
import { adminGallery, framesGallery } from "../src/messages/gallery";
import { t, words } from "./messages";
import { hideDevelopmentOverlay, noAxeViolations, noSidewaysScroll } from "./journeys";
import { saveScreen } from "./screens";

// WP-15.3: frames (docs/spec/15-leaderboard-and-frames-plan.md sections 3.3,
// 3.4 and 5) on the development-only pages, with sample answers that never
// reach a server: each frame at each size on a picture and on an initial
// (/dev/frames); the shop with every card state, a new account, frames that
// cannot be read, the buy dialog and each answer (/dev/profile); and framed
// leaderboard rows (/dev/leaderboard). The real pages, with a real learner,
// picture and the Arabic pages, are e2e/frames-journey.spec.ts. Runs in the
// `gallery` project.

const WORK_PACKAGE = "WP-15.3";
// 320 px is the narrowest width NFR-A11Y-05 names; the rest are the screenshot widths.
const WIDTHS = [320, 375, 768, 1280];
const DIALOG_WIDTHS = [375, 768, 1280];
const fr = words.profile.frames;

const main = (page: Page) => page.getByRole("main");
const shop = (page: Page) => page.getByRole("region", { name: fr.heading });
const card = (page: Page, id: keyof typeof fr.name) =>
  shop(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(fr.name[id], { exact: true }) });

/** Every button in the region is at least 44 by 44 px (NFR-A11Y-06). */
async function targetsHold(region: Locator) {
  for (const control of await region.getByRole("button").all()) {
    if (!(await control.isVisible())) continue;
    const box = await control.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function open(page: Page, width: number, path: string, heading: string) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  await hideDevelopmentOverlay(page);
}

async function check(page: Page, name: string, width: number, element?: Locator) {
  await noSidewaysScroll(page);
  await targetsHold(main(page));
  await noAxeViolations(page);
  if (width !== 320) {
    await saveScreen(page, name, width, {
      workPackage: WORK_PACKAGE,
      element: element ?? main(page),
    });
  }
}

test("[FR-FRM-03] each frame at 28, 40, 56 and 96 px, on a picture and on an initial", async ({
  page,
}) => {
  for (const width of WIDTHS) {
    await open(page, width, "/dev/frames", framesGallery.heading);
    // The test pattern is drawn in the browser, then every picture loads.
    // Eight frames, a box with no frame and one with an unknown ID, at four sizes.
    await expect(page.locator("img")).toHaveCount(40);
    await expect
      .poll(() =>
        page
          .locator("img")
          .evaluateAll(
            (images) =>
              images.filter(
                (image) =>
                  image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
              ).length,
          ),
      )
      .toBe(40);
    for (const [size, pixels] of [
      ["header", 28],
      ["row", 40],
      ["shop", 56],
      ["profile", 96],
    ] as const) {
      const boxes = page.locator(`.avatar-frame[data-size="${size}"]`);
      await expect(boxes).toHaveCount(20);
      // The picture keeps its size; the ring and its gap sit outside it.
      const picture = await boxes.first().locator("img, [aria-hidden]").first().boundingBox();
      expect(Math.round(picture?.width ?? 0)).toBe(pixels);
      const ring = { header: 2, row: 2, shop: 3, profile: 4 }[size];
      const box = await boxes.first().boundingBox();
      expect(Math.round(box?.width ?? 0)).toBe(pixels + 4 * ring);
    }
    // No ring moves: no animation or transition on any frame.
    const moving = await page.locator(".avatar-frame").evaluateAll(
      (boxes) =>
        boxes.filter((box) => {
          const ring = getComputedStyle(box, "::before");
          return (
            ring.animationName !== "none" ||
            ring.transitionDuration.split(",").some((d) => parseFloat(d) > 0)
          );
        }).length,
    );
    expect(moving).toBe(0);
    await check(page, "frames-sizes", width);
  }
});

/** Each box's ring as drawn: its border style and colour, per row of /dev/frames. */
function rings(page: Page, row: string) {
  return page.locator(`tr[data-row="${row}"] .avatar-frame`).evaluateAll((boxes) =>
    boxes.map((box) => {
      const ring = getComputedStyle(box, "::before");
      return { style: ring.borderBlockStartStyle, colour: ring.borderBlockStartColor };
    }),
  );
}

const FRAMES = [
  "ring-sky",
  "ring-mint",
  "ring-rose",
  "ring-violet",
  "double-silver",
  "dash-lime",
  "split-sky-rose",
  "split-mint-violet",
];

test("[FR-FRM-03] a box with no frame, or a frame the code does not know, draws no ring", async ({
  page,
}) => {
  await open(page, 1280, "/dev/frames", framesGallery.heading);
  for (const row of ["none", "unknown"]) {
    for (const ring of await rings(page, row)) expect(ring.style, row).toBe("none");
  }
  for (const row of FRAMES) {
    for (const ring of await rings(page, row)) expect(ring.style, row).not.toBe("none");
  }
});

test("[FR-FRM-03] under forced colours each ring is drawn in the text colour, and a bare box keeps none", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, 1280, "/dev/frames", framesGallery.heading);
  // A transparent border is drawn under forced colours; a box with no ring
  // has no border at all (WP-15.3 code review 1).
  for (const row of ["none", "unknown"]) {
    for (const ring of await rings(page, row)) expect(ring.style, row).toBe("none");
  }
  const colours = (await Promise.all(FRAMES.map((row) => rings(page, row))))
    .flat()
    .map((ring) => ring.colour);
  expect(new Set(colours).size).toBe(1);
  expect(colours[0]).not.toBe("rgba(0, 0, 0, 0)");
  await saveScreen(page, "frames-forced-colors", 1280, {
    workPackage: WORK_PACKAGE,
    element: main(page),
  });
});

const states: { name: string; query: string; expectations: (page: Page) => Promise<void> }[] = [
  {
    name: "shop-every-state",
    query: "",
    expectations: async (page) => {
      await expect(card(page, "ring-sky").getByText(fr.wearing)).toBeVisible();
      await expect(card(page, "ring-sky").getByRole("button", { name: fr.takeOff })).toBeVisible();
      await expect(card(page, "ring-mint").getByRole("button", { name: fr.wear })).toBeVisible();
      await expect(card(page, "ring-rose").getByRole("button", { name: fr.buy })).toBeVisible();
      await expect(
        card(page, "split-sky-rose").getByText(t("profile.frames.need", { missing: 30 })),
      ).toBeVisible();
      await expect(card(page, "split-sky-rose").getByRole("button")).toHaveCount(0);
      // The four numbers, two to a row below 768 px.
      await expect(main(page).locator("dl dt")).toHaveText([
        words.profile.xp,
        words.profile.xpToSpend,
        words.profile.currentStreak,
        words.profile.longestStreak,
      ]);
      await expect(main(page).locator("dl dd").nth(1)).toHaveText(t("profile.xpValue", { xp: 90 }));
      // No primary button in the section.
      await expect(shop(page).locator(".bg-accent")).toHaveCount(0);
    },
  },
  {
    name: "shop-new-account",
    query: "state=empty",
    expectations: async (page) => {
      await expect(shop(page).getByRole("button")).toHaveCount(0);
      await expect(shop(page).getByRole("listitem")).toHaveCount(8);
      await expect(
        card(page, "ring-sky").getByText(t("profile.frames.need", { missing: 30 })),
      ).toBeVisible();
    },
  },
  {
    name: "shop-unreadable",
    query: "frames=unreadable",
    expectations: async (page) => {
      await expect(shop(page).getByText(fr.loadFailed)).toBeVisible();
      await expect(main(page).getByText(words.profile.xpToSpend)).toHaveCount(0);
    },
  },
];

for (const state of states) {
  test(`[FR-FRM-01] [FR-FRM-02] [FR-FRM-04] the shop: ${state.name}`, async ({ page }) => {
    for (const width of WIDTHS) {
      await open(page, width, `/dev/profile?${state.query}`, words.profile.heading);
      await state.expectations(page);
      // Two cards to a row below 768 px, four from 768 px.
      if (state.name !== "shop-unreadable") {
        const tops = await shop(page)
          .getByRole("listitem")
          .evaluateAll((items) =>
            items.slice(0, 4).map((item) => item.getBoundingClientRect().top),
          );
        const firstRow = tops.filter((top) => Math.abs(top - (tops[0] ?? 0)) < 1).length;
        expect(firstRow).toBe(width >= 768 ? 4 : 2);
      }
      await check(page, state.name, width, shop(page));
      if (state.name === "shop-unreadable" && width !== 320) {
        // The numbers panel with XP to spend left out.
        await saveScreen(page, "profile-numbers-unreadable", width, {
          workPackage: WORK_PACKAGE,
          element: main(page).locator("dl").locator(".."),
        });
      }
      if (state.name === "shop-every-state" && width !== 320) {
        await saveScreen(page, "profile-four-numbers", width, {
          workPackage: WORK_PACKAGE,
          element: main(page).locator("dl").locator(".."),
        });
      }
    }
  });
}

test("[FR-FRM-02] the buy dialog: the price, the XP left, and buying wears the frame", async ({
  page,
}) => {
  for (const width of DIALOG_WIDTHS) {
    await open(page, width, "/dev/profile", words.profile.heading);
    await card(page, "double-silver").getByRole("button", { name: fr.buy }).click();
    const dialog = page.getByRole("alertdialog", {
      name: t("profile.frames.buyTitle", { frame: fr.name["double-silver"], price: 60 }),
    });
    await expect(dialog).toContainText(t("profile.frames.buyBody", { left: 30 }));
    await noAxeViolations(page);
    await saveScreen(page, "buy-dialog", width, { workPackage: WORK_PACKAGE, fullPage: false });
    await dialog.getByRole("button", { name: fr.cancel }).click();
  }
  await open(page, 1280, "/dev/profile", words.profile.heading);
  await card(page, "double-silver").getByRole("button", { name: fr.buy }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: fr.buy }).click();
  await expect(shop(page).getByRole("status")).toContainText(
    t("profile.frames.bought", { frame: fr.name["double-silver"] }),
  );
  await expect(card(page, "double-silver").getByText(fr.wearing)).toBeVisible();
  await expect(card(page, "ring-sky").getByRole("button", { name: fr.wear })).toBeVisible();
  await expect(main(page).locator("dl dd").nth(1)).toHaveText(t("profile.xpValue", { xp: 30 }));
  await check(page, "shop-bought", 1280, shop(page));
  // Wear and take off, each announced.
  await card(page, "ring-sky").getByRole("button", { name: fr.wear }).click();
  await expect(shop(page).getByRole("status")).toContainText(
    t("profile.frames.nowWearing", { frame: fr.name["ring-sky"] }),
  );
  await card(page, "ring-sky").getByRole("button", { name: fr.takeOff }).click();
  await expect(shop(page).getByRole("status")).toContainText(fr.tookOff);
  await expect(shop(page).getByText(fr.wearing)).toHaveCount(0);
  await check(page, "shop-taken-off", 1280, shop(page));
});

const answers: { name: string; outcome: string; text: string; signIn?: boolean }[] = [
  { name: "answer-fails", outcome: "fails", text: fr.saveFailed },
  { name: "answer-not-enough", outcome: "not_enough_xp", text: fr.notEnough },
  { name: "answer-rate-limited", outcome: "rate_limited", text: fr.rateLimited },
  { name: "answer-signed-out", outcome: "not_signed_in", text: fr.signedOut, signIn: true },
];

for (const answer of answers) {
  test(`[FR-FRM-02] [FR-FRM-03] an answer: ${answer.name}`, async ({ page }) => {
    for (const width of WIDTHS) {
      await open(page, width, `/dev/profile?frames=${answer.outcome}`, words.profile.heading);
      await card(page, "ring-mint").getByRole("button", { name: fr.wear }).click();
      const alert = shop(page).getByRole("alert");
      await expect(alert).toContainText(answer.text);
      if (answer.signIn === true) {
        await expect(alert.getByRole("link", { name: words.account.signIn })).toHaveAttribute(
          "href",
          "/sign-in?returnTo=%2Fprofile",
        );
      }
      await check(page, answer.name, width, shop(page));
    }
  });
}

test("[FR-FRM-03] a change that does not answer stays pending", async ({ page }) => {
  await open(page, 1280, "/dev/profile?frames=hangs", words.profile.heading);
  await card(page, "ring-mint").getByRole("button", { name: fr.wear }).click();
  // The pressed button says it is saving; the others wait.
  await expect(card(page, "ring-mint").getByRole("button")).toHaveAttribute("data-pending", "true");
  await expect(card(page, "ring-mint").getByRole("button")).toHaveText(fr.saving);
  await expect(card(page, "ring-rose").getByRole("button", { name: fr.buy })).toBeDisabled();
  await check(page, "shop-pending", 1280, shop(page));
});

test("[FR-FRM-03] [FR-LDB-01] framed leaderboard rows line up with bare ones", async ({ page }) => {
  for (const width of WIDTHS) {
    await open(page, width, "/dev/leaderboard?list=framed&panel=listed", words.leaderboard.heading);
    const rows = page
      .getByRole("list", { name: words.leaderboard.listLabel })
      .getByRole("listitem");
    await expect(rows.locator(".avatar-frame[data-frame]")).toHaveCount(8);
    const names = await rows
      // The name, not the initial's own bdi inside the avatar.
      .locator("bdi.truncate")
      .evaluateAll((items) => items.slice(0, 12).map((item) => item.getBoundingClientRect().left));
    expect(new Set(names.map((left) => Math.round(left))).size).toBe(1);
    await check(page, "leaderboard-framed-rows", width);
  }
});

test("[FR-FRM-03] each card's button is described by its frame's name", async ({ page }) => {
  await open(page, 1280, "/dev/profile", words.profile.heading);
  await expect(
    card(page, "ring-rose").getByRole("button", { name: fr.buy }),
  ).toHaveAccessibleDescription(fr.name["ring-rose"]);
  await expect(
    card(page, "ring-mint").getByRole("button", { name: fr.wear }),
  ).toHaveAccessibleDescription(fr.name["ring-mint"]);
});

test("[FR-FRM-03] the join dialog shows the learner in the frame they wear", async ({ page }) => {
  for (const width of DIALOG_WIDTHS) {
    await open(
      page,
      width,
      "/dev/leaderboard?list=one&panel=not-joined",
      words.leaderboard.heading,
    );
    await page.getByRole("button", { name: words.leaderboard.join.action }).click();
    const dialog = page.getByRole("alertdialog", { name: words.leaderboard.join.title });
    await expect(dialog.locator(".avatar-frame")).toHaveAttribute(
      "data-frame",
      "split-mint-violet",
    );
    await noAxeViolations(page);
    await saveScreen(page, "join-dialog-framed", width, {
      workPackage: WORK_PACKAGE,
      fullPage: false,
    });
    await dialog.getByRole("button", { name: words.leaderboard.cancel }).click();
  }
});

test("[FR-FRM-03] [FR-LDB-04] the owner's table shows each listed learner's frame", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dev/admin?example=gallery-leaderboard-rows");
  await page.waitForLoadState("networkidle");
  const section = page.getByRole("region", { name: adminGallery.leaderboardRows });
  await expect(section.locator(".avatar-frame[data-frame]")).toHaveCount(2);
  await noAxeViolations(page);
  await saveScreen(page, "admin-leaderboard-framed", 1280, {
    workPackage: WORK_PACKAGE,
    element: section,
  });
});
