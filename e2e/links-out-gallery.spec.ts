import { expect, type Locator, type Page, test } from "@playwright/test";
import { workspaceGallery } from "../src/messages/gallery";
import { DEV_WORKSPACE, noAxeViolations, noSidewaysScroll, passLesson } from "./journeys";
import { t, words } from "./messages";
import { saveScreen } from "./screens";

// WP-14.3 (docs/spec/14-launch-gaps-plan.md sections 3 and 5): the links out
// with every link set, with none, and with the community alone. The site
// itself has no community address yet (section 4, O-2), so these states are
// drawn on the development pages: /dev/links, the home page and its footer
// with the gallery's links, and /dev/workspace?links=community, the
// course-complete block with the community line. Runs in the `gallery`
// project, against the development server, which draws development pages in
// English only. The real pages, in both languages, are in
// e2e/links-out-journey.spec.ts.

const WORK_PACKAGE = "WP-14.3";
// 320 px is the narrowest width NFR-A11Y-05 names; the rest are the screenshot widths.
const WIDTHS = [320, 375, 768, 1280];
const TARGET = 44;
const COMMUNITY = "https://join.heapacademy.dev/";
const SOCIAL = [
  [words.shell.footer.youtube, "https://www.youtube.com/@heap_dev"],
  [words.shell.footer.tiktok, "https://www.tiktok.com/@heap.dev"],
  [words.shell.footer.instagram, "https://www.instagram.com/heap.dev"],
] as const;
const newTab = (label: string) => t("shell.newTab", { label });

const STATES = [
  {
    state: "all",
    footer: [[words.shell.footer.community, COMMUNITY], ...SOCIAL],
    community: true,
    social: true,
  },
  { state: "none", footer: [], community: false, social: false },
  {
    state: "community",
    footer: [[words.shell.footer.community, COMMUNITY]],
    community: true,
    social: false,
  },
] as const;

/** Every link out on the page opens a new tab, with no opener and no referrer. */
async function opensNewTabs(links: Locator) {
  for (const link of await links.all()) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    const text = (await link.textContent()) ?? "";
    await expect(link).toHaveAccessibleName(newTab(text));
  }
}

async function targetsAreLargeEnough(links: Locator) {
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    const name = await link.textContent();
    expect(box?.width, `${String(name)} width`).toBeGreaterThanOrEqual(TARGET);
    expect(box?.height, `${String(name)} height`).toBeGreaterThanOrEqual(TARGET);
  }
}

for (const { state, footer, community, social } of STATES) {
  for (const width of WIDTHS) {
    test(`[FR-SYS-03] [FR-LND-02] [NFR-A11Y-02] the footer and the home page's closing section with links "${state}" at ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/dev/links?links=${state}`);
      await expect(
        page.getByRole("heading", { level: 1, name: words.catalog.home.heading }),
      ).toBeVisible();

      // The footer: the legal links, then the links out that are set, in their own nav.
      const contentinfo = page.getByRole("contentinfo");
      const follow = contentinfo.getByRole("navigation", { name: words.shell.footer.follow });
      if (footer.length === 0) {
        await expect(follow).toHaveCount(0);
        await expect(contentinfo.getByRole("link")).toHaveText([
          words.shell.footer.privacy,
          words.shell.footer.terms,
        ]);
      } else {
        await expect(follow.getByRole("link")).toHaveText(footer.map(([label]) => label));
        for (const [label, href] of footer) {
          await expect(follow.getByRole("link", { name: newTab(label) })).toHaveAttribute(
            "href",
            href,
          );
        }
        await opensNewTabs(follow.getByRole("link"));
      }

      // The closing section: the first lesson, the community beside it, the social line.
      const closing = page.getByRole("region", { name: words.catalog.home.closing.heading });
      await expect(closing.getByText(words.catalog.home.closing.body)).toBeVisible();
      await expect(
        closing.getByRole("link", { name: words.catalog.common.action.begin }),
      ).toHaveAttribute("href", "/learn/python-basics/hello");
      const communityLink = closing.getByRole("link", {
        name: newTab(words.catalog.home.closing.community),
      });
      await expect(communityLink).toHaveCount(community ? 1 : 0);
      if (community) await expect(communityLink).toHaveAttribute("href", COMMUNITY);
      const socialList = closing.getByRole("list", { name: words.catalog.home.closing.follow });
      await expect(socialList).toHaveCount(social ? 1 : 0);
      await expect(closing.getByText(words.catalog.home.closing.follow)).toHaveCount(
        social ? 1 : 0,
      );
      if (social) await expect(socialList.getByRole("link")).toHaveText(SOCIAL.map(([l]) => l));
      if (community) await opensNewTabs(communityLink);
      if (social) await opensNewTabs(socialList.getByRole("link"));

      // Below 640 px the footer's two groups stack; from 640 px they share a row.
      if (footer.length > 0) {
        const legal = contentinfo.getByRole("link", { name: words.shell.footer.terms });
        const legalBox = await legal.boundingBox();
        const followBox = await follow.boundingBox();
        if (width < 640) {
          expect(followBox?.y ?? 0).toBeGreaterThanOrEqual(
            (legalBox?.y ?? 0) + (legalBox?.height ?? 0),
          );
        } else {
          expect(followBox?.y).toBe(legalBox?.y);
        }
      }

      await targetsAreLargeEnough(contentinfo.getByRole("link"));
      await targetsAreLargeEnough(closing.getByRole("link"));
      await noSidewaysScroll(page);
      await noAxeViolations(page);
      if (width !== 320) {
        // The home page's editor arrives after the page loads; the screen
        // shows it as a learner sees it.
        await expect(page.locator("[data-home-editor] .cm-editor")).toBeVisible();
        // The editor types its program first; the screen shows it whole.
        await expect(page.locator("[data-home-editor] [data-typing]")).toHaveCount(0);
        await saveScreen(page, `links-${state}`, width, { workPackage: WORK_PACKAGE });
      }
    });
  }
}

// The gallery's lessons around the example lesson have fixed IDs
// (src/features/catalog/components/workspace-gallery.tsx), so completions for
// them are put in the device's real IndexedDB; the example lesson's pass then
// completes the course.
const OTHER_LESSONS = [
  "00000000-0000-4000-8000-00000000e000",
  "00000000-0000-4000-8000-00000000e002",
];

async function completeOtherLessons(page: Page, address: string) {
  await page.goto(address);
  // Wait until the page's own code has opened the device's database at the
  // app's version, with its stores, so this open (no version) cannot create
  // an empty version 1 first.
  await expect
    .poll(() =>
      page.evaluate(async () =>
        (await indexedDB.databases()).some((database) => database.name === "heap-academy"),
      ),
    )
    .toBe(true);
  await page.evaluate(async (ids) => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const open = indexedDB.open("heap-academy");
      open.onsuccess = () => resolve(open.result);
      open.onerror = () => reject(open.error ?? new Error("open failed"));
    });
    const transaction = database.transaction("completions", "readwrite");
    for (const lessonId of ids) {
      transaction
        .objectStore("completions")
        .put({ lessonId, completedAt: Date.now(), code: "print(1)", synced: false }, lessonId);
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("write failed"));
    });
    database.close();
  }, OTHER_LESSONS);
}

const COMPLETE = t("workspace.courseComplete", {
  total: 3,
  course: workspaceGallery.courseTitle,
});

for (const { name, query, offered } of [
  { name: "community", query: "?links=community", offered: true },
  { name: "no-community", query: "", offered: false },
] as const) {
  for (const width of [375, 768, 1280]) {
    // A phone taps, as the journeys do there.
    test.describe(() => {
      test.use({ hasTouch: width < 768 });
      test(`[FR-SYS-03] [FR-WSP-25] the course-complete block ${offered ? "offers" : "does not offer"} the community at ${String(width)} px`, async ({
        page,
      }) => {
        const phone = width < 768;
        await page.setViewportSize({ width, height: 900 });
        const address = `${DEV_WORKSPACE.address}${query}`;
        await completeOtherLessons(page, address);
        await passLesson(page, { phone }, { ...DEV_WORKSPACE, address });
        const output = page.getByRole("region", { name: words.workspace.output });
        await expect(output.locator("[data-course-ending]")).toHaveText(COMPLETE);
        const action = output.getByRole("link", { name: words.workspace.backToCourse });
        await expect(action).toBeVisible();
        const line = output.locator("[data-completion-community]");
        if (offered) {
          await expect(line).toHaveText(
            `${words.workspace.courseCompleteCommunity}${words.shell.footer.community}`,
          );
          const link = line.getByRole("link", { name: newTab(words.shell.footer.community) });
          await expect(link).toHaveAttribute("href", COMMUNITY);
          await opensNewTabs(line.getByRole("link"));
          await targetsAreLargeEnough(line.getByRole("link"));
          // Under the action, and in view without a scroll by the learner
          // (section 2.1: the end of the block is brought into view).
          const actionBox = await action.boundingBox();
          const linkBox = await link.boundingBox();
          expect(linkBox?.y ?? 0).toBeGreaterThan(actionBox?.y ?? 0);
          await expect(link).toBeInViewport();
          if (!phone) {
            const panel = await output.boundingBox();
            expect((linkBox?.y ?? 0) + (linkBox?.height ?? 0)).toBeLessThanOrEqual(
              (panel?.y ?? 0) + (panel?.height ?? 0),
            );
          }
        } else {
          await expect(line).toHaveCount(0);
          await expect(page.getByText(words.workspace.courseCompleteCommunity)).toHaveCount(0);
        }
        // The lesson workspace still has no footer (13 section 2.7).
        await expect(page.getByRole("contentinfo")).toHaveCount(0);
        await noSidewaysScroll(page);
        await noAxeViolations(page);
        await saveScreen(page, `course-complete-${name}`, width, {
          workPackage: WORK_PACKAGE,
          fullPage: false,
        });
      });
    });
  }
}
