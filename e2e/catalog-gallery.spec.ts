import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { t, words } from "./messages";
import { catalogGallery } from "../src/messages/gallery";
import { saveScreen } from "./screens";

// The catalog's states that need an empty database or sample content
// (WP-5.1), on the development-only page /dev/catalog. Each state has its own
// address and is drawn alone as its whole page, so the axe check and the
// screen see that page and nothing else. Runs in the `gallery` project,
// against the development server. A read that fails ends on the shared error
// page, which e2e/catalog-outage.spec.ts checks on the catalog's own pages
// against the production build. The published pages
// themselves are in e2e/catalog-journey.spec.ts, against the local stack.

// 320 px is the narrowest width NFR-A11Y-05 names; the rest are the screenshot widths.
const WIDTHS = [320, 375, 768, 1280];

const STATES: { state: string; tags: string; check: (page: Page) => Promise<void> }[] = [
  {
    state: "home-empty",
    tags: "[FR-LND-02] [FR-CAT-04]",
    check: async (page) => {
      await expect(
        page.getByRole("heading", { level: 1, name: words.catalog.home.heading }),
      ).toBeVisible();
      await expect(page.getByText(words.catalog.courseList.empty)).toBeVisible();
      await expect(page.getByText(words.catalog.home.steps.read.body)).toBeVisible();
      // An empty list draws no card.
      await expect(
        page.getByRole("region", { name: words.catalog.home.coursesHeading }).getByRole("listitem"),
      ).toHaveCount(0);
    },
  },
  {
    state: "list-empty",
    tags: "[FR-CAT-04]",
    check: async (page) => {
      await expect(
        page.getByRole("heading", { level: 1, name: words.catalog.courseList.heading }),
      ).toBeVisible();
      await expect(page.getByText(words.catalog.courseList.empty)).toBeVisible();
      await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(0);
    },
  },
  {
    state: "list-rows",
    tags: "[FR-CAT-01] [FR-CAT-02]",
    check: async (page) => {
      await expect(
        page.getByRole("link", { name: catalogGallery.longCourse, exact: true }),
      ).toBeVisible();
      // A new browser has completed nothing on this device (WP-5.4), so the
      // card gives the lesson count, not "0 of 3" (WP-10.2).
      await expect(
        page.getByText(t("catalog.common.lessonCount", { count: 3 }), { exact: true }),
      ).toBeVisible();
      // A one-line title takes the height of its line, not of its 44 px
      // target, so rows with one-line and wrapped titles are spaced alike.
      const title = page.getByRole("heading", { level: 2, name: catalogGallery.sampleCourse });
      const { height, lineHeight } = await title.evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        lineHeight: Number.parseFloat(getComputedStyle(element).lineHeight),
      }));
      expect(Math.abs(height - lineHeight)).toBeLessThan(1);
    },
  },
  {
    state: "list-soon-only",
    tags: "[FR-CAT-01] [FR-CAT-04]",
    check: async (page) => {
      await expect(page.getByText(words.catalog.courseList.onlySoon)).toBeVisible();
      await expect(page.getByText(words.catalog.courseList.empty)).toHaveCount(0);
      const cards = page
        .getByRole("list", { name: words.catalog.courseList.heading })
        .getByRole("listitem");
      await expect(cards).toHaveCount(2);
      for (const title of [catalogGallery.soonCourse, catalogGallery.laterCourse]) {
        await expect(
          cards.filter({ hasText: title }).getByText(words.catalog.common.soon, { exact: true }),
        ).toBeVisible();
      }
      await expect(page.getByRole("main").getByRole("link")).toHaveCount(0);
    },
  },
  {
    state: "course",
    tags: "[FR-CRS-01]",
    check: async (page) => {
      await expect(
        page.getByRole("heading", { level: 1, name: catalogGallery.sampleCourse }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: words.catalog.coursePage.outcomesHeading }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("list", { name: words.catalog.coursePage.chaptersHeading }),
      ).toBeVisible();
    },
  },
];

test("the catalog gallery lists every state", async ({ page }) => {
  await page.goto("/dev/catalog");
  await expect(page).toHaveTitle(new RegExp(catalogGallery.title));
  await expect(page.getByRole("heading", { level: 1, name: catalogGallery.title })).toBeVisible();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(STATES.length);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});

for (const { state, tags, check } of STATES) {
  for (const width of WIDTHS) {
    test(`${tags} [NFR-A11Y-05] the catalog state ${state} at ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`/dev/catalog?state=${state}`);
      await check(page);
      // The page alone: one main heading, no gallery text around it.
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      await expect(page.getByText(catalogGallery.intro)).toHaveCount(0);

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBe(0);
      const axe = await new AxeBuilder({ page }).analyze();
      expect(axe.violations).toEqual([]);
      // An id named twice is reported as "incomplete", not as a violation.
      expect(axe.incomplete.filter((result) => result.id === "duplicate-id-aria")).toEqual([]);
      if (width !== 320) {
        // The home page's editor arrives after the page loads; the screen
        // shows it as a learner sees it (WP-9.1 design review, m13).
        if (state.startsWith("home")) {
          await expect(page.locator("[data-home-editor] .cm-editor")).toBeVisible();
        }
        await saveScreen(page, `catalog-${state}`, width, {
          // The soon-only state came with the soon cards (WP-11.4).
          workPackage: state === "list-soon-only" ? "WP-11.4" : "WP-5.1",
        });
      }
    });
  }
}

// Focus on the catalog's links, seen (R-32): the course title and Courses in
// the header, reached with Tab alone, each with a visible ring and a target
// at least 44 px tall. Saved at the size of the viewport, where focus is.
const FOCUS_TARGETS = [
  {
    name: "course-title",
    link: (page: Page) => page.getByRole("link", { name: catalogGallery.longCourse, exact: true }),
  },
  {
    name: "courses",
    link: (page: Page) => page.getByRole("link", { name: words.catalog.common.coursesLink }),
  },
];

for (const { name, link } of FOCUS_TARGETS) {
  for (const width of [375, 1280]) {
    test(`[NFR-A11Y-03] [NFR-A11Y-06] the ${name} link shows focus at ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/dev/catalog?state=list-rows");
      const target = link(page);
      let reached = false;
      for (let presses = 0; presses < 20 && !reached; presses += 1) {
        await page.keyboard.press("Tab");
        reached = await target.evaluate((element) => element === document.activeElement);
      }
      expect(reached).toBe(true);
      await expect(target).toBeFocused();
      const outline = await target.evaluate((element) => {
        const style = getComputedStyle(element);
        return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
      });
      expect(outline.style).not.toBe("none");
      expect(outline.width).toBeGreaterThan(0);
      const box = await target.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      await saveScreen(page, `catalog-focus-${name}`, width, {
        fullPage: false,
        workPackage: "WP-5.1",
      });
    });
  }
}

// The learner's progress, read from this device (WP-5.4; FR-CAT-02,
// FR-CRS-02). The gallery's lessons have fixed IDs, so completions for them
// are put in the device's real IndexedDB, then the page is loaded again.
const HELLO = "5eed0000-0000-4000-8000-000000000601";
const SUMS = "5eed0000-0000-4000-8000-000000000603";
const FILES = "5eed0000-0000-4000-8000-000000000604";

async function complete(page: Page, lessonIds: string[]) {
  // Wait until the page's own code has opened the device's database at the
  // app's version, with its stores, so this open (no version) cannot create
  // an empty version 1 first. A guest's course card reads the same before and
  // after (WP-10.2), so the database itself is asked.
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
  }, lessonIds);
  await page.reload();
}

for (const width of [375, 1280]) {
  test(`[FR-CAT-02] [FR-CRS-02] the course page shows progress from the device at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/catalog?state=course");
    const action = page
      .locator("main header")
      .getByRole("link", { name: words.catalog.common.action.begin });
    await expect(action).toHaveAttribute("href", "/learn/python-basics/hello");
    // Nothing completed on this device: the first lesson is next up.
    await expect(
      page.getByText(t("catalog.common.progress", { completed: 0, total: 3 })),
    ).toBeVisible();
    const chapters = page.getByRole("list", { name: words.catalog.coursePage.chaptersHeading });
    await expect(chapters.getByText(words.catalog.coursePage.lessonState.next)).toHaveCount(1);
    await expect(chapters.getByText(words.catalog.coursePage.lessonState.open)).toHaveCount(2);
    await complete(page, [HELLO, SUMS]);
    await expect(
      page.getByText(t("catalog.common.progress", { completed: 2, total: 3 })),
    ).toBeVisible();
    const lessons = page.getByRole("list", { name: words.catalog.coursePage.chaptersHeading });
    await expect(
      page.locator("main header").getByRole("link", { name: words.catalog.common.action.continue }),
    ).toHaveAttribute("href", "/learn/python-basics/names");
    await expect(lessons.getByText(words.catalog.coursePage.lessonState.completed)).toHaveCount(2);
    await expect(lessons.getByText(words.catalog.coursePage.lessonState.next)).toHaveCount(1);
    await expect(lessons.getByText(words.catalog.coursePage.lessonState.open)).toHaveCount(0);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await saveScreen(page, "catalog-course-progress", width, { workPackage: "WP-5.4" });
  });

  test(`[FR-CAT-02] the course list labels each action by progress at ${String(width)} px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/dev/catalog?state=list-rows");
    await complete(page, [HELLO, FILES]);
    const rows = page.getByRole("main").getByRole("listitem");
    await expect(
      rows.nth(0).getByRole("link", { name: words.catalog.common.action.continue }),
    ).toHaveAttribute("href", "/learn/python-basics/names");
    await expect(
      rows.nth(0).getByText(t("catalog.common.progress", { completed: 1, total: 3 })),
    ).toBeVisible();
    await expect(
      rows.nth(1).getByRole("link", { name: words.catalog.common.action.review }),
    ).toHaveAttribute("href", "/learn/text-files/read-lines");
    await expect(
      rows.nth(1).getByText(t("catalog.common.progress", { completed: 1, total: 1 })),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await saveScreen(page, "catalog-list-progress", width, { workPackage: "WP-5.4" });
  });
}
