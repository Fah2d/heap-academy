import { expect, test, type Locator, type Page } from "@playwright/test";
import { leaderboardGallery } from "../src/messages/gallery";
import { t, words } from "./messages";
import { hideDevelopmentOverlay, noAxeViolations, noSidewaysScroll } from "./journeys";
import { saveScreen } from "./screens";

// WP-15.2: the leaderboard page's states (docs/spec/15-leaderboard-and-
// frames-plan.md sections 2.3, 2.4 and 5) on the development-only page
// /dev/leaderboard, with sample learners and answers that never reach a
// server: every list and every panel, both dialogs, and each answer to a join
// or a leave. The real page, with real learners, pictures and the Arabic
// pages, is e2e/leaderboard-journey.spec.ts. Runs in the `gallery` project.

const WORK_PACKAGE = "WP-15.2";
// 320 px is the narrowest width NFR-A11Y-05 names; the rest are the screenshot widths.
const WIDTHS = [320, 375, 768, 1280];
const DIALOG_WIDTHS = [375, 768, 1280];
const lb = words.leaderboard;

// The page is a development page inside the real layout; the screens are of
// the main region, and the real header's states are the journey's.
const main = (page: Page) => page.getByRole("main");
const list = (page: Page) => page.getByRole("list", { name: lb.listLabel });

/** Every control in the main region is at least 44 by 44 px (NFR-A11Y-06). */
async function targetsHold(region: Locator) {
  for (const control of await region.getByRole("button").all()) {
    const box = await control.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(44);
  }
  for (const link of await region.getByRole("link").all()) {
    const inline = await link.evaluate((element) => element.closest("p, [role=status]") !== null);
    if (inline) continue;
    const box = await link.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
}

async function open(page: Page, width: number, query: string) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(`/dev/leaderboard?${query}`);
  await expect(page.getByRole("heading", { level: 1, name: lb.heading })).toBeVisible();
  await hideDevelopmentOverlay(page);
}

async function check(page: Page, name: string, width: number) {
  await noSidewaysScroll(page);
  await targetsHold(main(page));
  await noAxeViolations(page);
  if (width !== 320) {
    await saveScreen(page, name, width, { workPackage: WORK_PACKAGE, element: main(page) });
  }
}

const states: { name: string; query: string; expectations: (page: Page) => Promise<void> }[] = [
  {
    name: "guest-fifty",
    query: "list=fifty&panel=guest",
    expectations: async (page) => {
      await expect(list(page).getByRole("listitem")).toHaveCount(50);
      await expect(main(page).getByRole("status").first()).toHaveText(lb.guest);
      await expect(page.getByRole("link", { name: words.account.signIn }).last()).toBeVisible();
    },
  },
  {
    name: "not-joined-one",
    query: "list=one&panel=not-joined",
    expectations: async (page) => {
      await expect(list(page).getByRole("listitem")).toHaveCount(1);
      // The live region is empty but displayed, so a join's sentence is announced.
      const region = main(page).getByRole("status").first();
      await expect(region).toBeEmpty();
      expect(await region.evaluate((element) => getComputedStyle(element).display)).not.toBe(
        "none",
      );
      await expect(page.getByRole("button", { name: lb.join.action })).toBeVisible();
    },
  },
  {
    name: "empty",
    query: "list=empty&panel=not-joined",
    expectations: async (page) => {
      await expect(page.getByText(lb.empty)).toBeVisible();
      await expect(main(page).getByRole("list")).toHaveCount(0);
    },
  },
  {
    name: "load-failed",
    query: "list=failed&panel=guest",
    expectations: async (page) => {
      await expect(main(page).getByText(lb.loadFailed)).toBeVisible();
      await expect(main(page).getByRole("status").first()).toHaveText(lb.guest);
    },
  },
  {
    name: "long-names",
    query: "list=long-names&panel=guest",
    expectations: async (page) => {
      for (const name of leaderboardGallery.longNames) {
        await expect(main(page).getByText(name, { exact: true })).toBeVisible();
      }
    },
  },
  {
    name: "viewer-in-list",
    query: "list=viewer-in&panel=listed",
    expectations: async (page) => {
      const mine = list(page).locator("[aria-current=true]");
      await expect(mine).toContainText(leaderboardGallery.viewerName);
      await expect(mine).toContainText(lb.you);
      await expect(page.getByRole("button", { name: lb.leave.action })).toBeVisible();
    },
  },
  {
    name: "viewer-below",
    query: "list=viewer-below&panel=listed-below",
    expectations: async (page) => {
      await expect(page.getByRole("heading", { level: 2, name: lb.yourPlace })).toBeVisible();
      const own = page.getByRole("list", { name: lb.yourPlace });
      await expect(own.locator("[aria-current=true]")).toContainText(
        t("leaderboard.place", { place: 73 }),
      );
    },
  },
  {
    name: "joined-no-xp",
    query: "list=fifty&panel=need-xp",
    expectations: async (page) => {
      await expect(main(page).getByRole("status").first()).toHaveText(lb.join.needXp);
    },
  },
  {
    name: "name-hidden",
    query: "list=fifty&panel=name-hidden",
    expectations: async (page) => {
      await expect(main(page).getByRole("status").first()).toContainText(
        "characters the leaderboard cannot show",
      );
    },
  },
  {
    name: "removed",
    query: "list=fifty&panel=blocked",
    expectations: async (page) => {
      await expect(main(page).getByRole("status").first()).toContainText(
        lb.blocked.split("<ltr>")[0] ?? "",
      );
      await expect(main(page).getByRole("button")).toHaveCount(0);
    },
  },
  {
    name: "standing-failed",
    query: "list=fifty&panel=unavailable",
    expectations: async (page) => {
      await expect(main(page).getByText(lb.standingFailed)).toBeVisible();
    },
  },
];

for (const state of states) {
  for (const width of WIDTHS) {
    test(`[FR-LDB-01] [FR-LDB-02] [NFR-A11Y-05] ${state.name} at ${String(width)} px`, async ({
      page,
    }) => {
      await open(page, width, state.query);
      await state.expectations(page);
      await check(page, state.name, width);
    });
  }
}

for (const width of DIALOG_WIDTHS) {
  test(`[FR-LDB-02] the join dialog shows the name and picture as everyone sees them, at ${String(width)} px`, async ({
    page,
  }) => {
    await open(page, width, "list=one&panel=not-joined");
    await page.getByRole("button", { name: lb.join.action }).click();
    const dialog = page.getByRole("alertdialog", { name: lb.join.title });
    await expect(dialog).toContainText(lb.join.body);
    await expect(dialog.getByText(leaderboardGallery.viewerName, { exact: true })).toBeVisible();
    await expect(dialog.getByRole("link", { name: lb.join.edit })).toBeVisible();
    await expect(dialog.getByRole("button", { name: lb.cancel })).toBeFocused();
    await noAxeViolations(page);
    await saveScreen(page, "join-dialog", width, { workPackage: WORK_PACKAGE });
  });

  test(`[FR-LDB-02] the leave dialog, at ${String(width)} px`, async ({ page }) => {
    await open(page, width, "list=viewer-in&panel=listed");
    await page.getByRole("button", { name: lb.leave.action }).click();
    const dialog = page.getByRole("alertdialog", { name: lb.leave.title });
    await expect(dialog).toContainText(lb.leave.body);
    await noAxeViolations(page);
    await saveScreen(page, "leave-dialog", width, { workPackage: WORK_PACKAGE });
  });
}

const answers = [
  ["fails", lb.saveFailed],
  ["rate_limited", lb.rateLimited],
  ["not_signed_in", lb.signedOut],
] as const;

for (const [answer, text] of answers) {
  test(`[FR-LDB-02] a join that answers ${answer} is announced, at 375, 768 and 1280 px`, async ({
    page,
  }) => {
    await open(page, 1280, `list=one&panel=not-joined&answer=${answer}`);
    await page.getByRole("button", { name: lb.join.action }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: lb.join.action }).click();
    await expect(main(page).getByRole("alert")).toContainText(text);
    if (answer === "not_signed_in") {
      await expect(
        main(page).getByRole("alert").getByRole("link", { name: words.account.signIn }),
      ).toHaveAttribute("href", "/sign-in?returnTo=%2Fleaderboard");
      await expect(page.getByRole("button", { name: lb.join.action })).toHaveCount(0);
    }
    for (const width of [375, 768, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await noSidewaysScroll(page);
      await noAxeViolations(page);
      await saveScreen(page, `join-${answer.replaceAll("_", "-")}`, width, {
        workPackage: WORK_PACKAGE,
        element: main(page),
      });
    }
  });
}

test("[FR-LDB-02] a join that is still being saved shows the button as busy", async ({ page }) => {
  await open(page, 1280, "list=one&panel=not-joined&answer=hangs");
  await page.getByRole("button", { name: lb.join.action }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: lb.join.action }).click();
  await expect(page.getByRole("button", { name: lb.join.action })).toHaveAttribute(
    "data-pending",
    "true",
  );
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await noAxeViolations(page);
    await saveScreen(page, "join-pending", width, {
      workPackage: WORK_PACKAGE,
      element: main(page),
    });
  }
});

test("[FR-LDB-02] a leave that goes through is announced", async ({ page }) => {
  await open(page, 1280, "list=viewer-in&panel=listed");
  await page.getByRole("button", { name: lb.leave.action }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: lb.leave.action }).click();
  await expect(main(page).getByRole("status").last()).toContainText(lb.leave.done);
  // The panel moves on as the real page's fresh standing would.
  await expect(page.getByRole("button", { name: lb.join.action })).toBeVisible();
  await expect(list(page).locator("[aria-current=true]")).toHaveCount(0);
  for (const width of [375, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await noAxeViolations(page);
    await saveScreen(page, "left", width, { workPackage: WORK_PACKAGE, element: main(page) });
  }
});
