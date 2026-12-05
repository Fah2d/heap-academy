import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { words } from "./messages";
import { expectEveryControlReached } from "./keyboard";
import { READY_MS } from "./journeys";

// WP-7.2: the keyboard walkthrough (NFR-A11Y-03) of the catalog's states and
// every admin state, on their development-only pages. Tab reaches each
// control once, in document order, each with its focus ring, and focus is
// never lost. The order on the screen is the document order: no page here
// reorders controls with CSS; the workspace's walk checks its regions by
// name. Runs in the `gallery` project, against the development server. The
// sign-in and not-found pages are walked on the production build, in
// e2e/sign-in.spec.ts and e2e/shell.spec.ts.

const PAGES = [
  { name: "the catalog gallery", path: "/dev/catalog" },
  { name: "the home page with no course", path: "/dev/catalog?state=home-empty", hero: true },
  { name: "the empty course list", path: "/dev/catalog?state=list-empty" },
  { name: "the course list", path: "/dev/catalog?state=list-rows" },
  { name: "the course list with only soon courses", path: "/dev/catalog?state=list-soon-only" },
  { name: "the course page", path: "/dev/catalog?state=course" },
];

for (const { name, path, hero = false } of PAGES) {
  for (const width of [375, 1280]) {
    test(`[NFR-A11Y-03] the keyboard reaches every control on ${name}, in order, at ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      // The home program is typed in once it is in view, then runs
      // (WP-10.2), and the editor's name is its text: the walk starts once
      // the program and its run are complete, so the names hold still.
      if (hero) {
        await page.locator("[data-home-editor]").scrollIntoViewIfNeeded();
        await expect(page.locator("[data-home-editor] [data-typing]")).toHaveCount(0, {
          timeout: 30_000,
        });
        await expect(page.locator("[data-home-editor]").getByTestId("console-output")).toHaveText(
          "Hello, Sara!\nS\na\nr\na\nDone.\n",
          { timeout: READY_MS },
        );
        await page.evaluate(() => {
          window.scrollTo(0, 0);
        });
      }
      await expectEveryControlReached(page);
    });
  }
}

// Every example of the admin gallery's three pages, each opened alone
// (`?example=<id>`), read from the gallery's source so that a new example is
// walked without a list to keep.
const GALLERY_SOURCE = readFileSync(
  "src/features/admin/components/admin-state-gallery.tsx",
  "utf8",
);
const ADMIN_PAGES = [
  { part: "CourseStates", path: "/dev/admin" },
  { part: "LessonStates", path: "/dev/admin/lessons" },
  { part: "ValidationStates", path: "/dev/admin/validation" },
] as const;

/** The source of each top-level function of the gallery, by name. */
const FUNCTIONS = new Map(
  [...GALLERY_SOURCE.matchAll(/^(?:export )?function (\w+)\(/gm)].map((match, index, all) => [
    match[1] ?? "",
    GALLERY_SOURCE.slice(match.index, all[index + 1]?.index),
  ]),
);

/**
 * The ids of the examples a part shows: its own, and those of the gallery's
 * components it renders (such as EmptyLessonExample, in two parts).
 */
function examplesOf(part: string, seen = new Set<string>()): string[] {
  if (seen.has(part)) return [];
  seen.add(part);
  const body = FUNCTIONS.get(part) ?? "";
  const own = [...body.matchAll(/<Example id="([^"]+)"/g)].map((match) => match[1] ?? "");
  const rendered = [...body.matchAll(/<(\w+)[\s/>]/g)]
    .map((match) => match[1] ?? "")
    .filter((name) => name !== part && name !== "Example" && FUNCTIONS.has(name));
  return [...own, ...rendered.flatMap((name) => examplesOf(name, seen))];
}

test("[NFR-A11Y-03] the walked examples are every example in the admin gallery", () => {
  const all = [...GALLERY_SOURCE.matchAll(/<Example id="([^"]+)"/g)].map((match) => match[1]);
  const walked = new Set(ADMIN_PAGES.flatMap(({ part }) => examplesOf(part)));
  expect([...walked].sort()).toEqual([...new Set(all)].sort());
});

for (const { part, path } of ADMIN_PAGES) {
  const examples = examplesOf(part);
  test(`[NFR-A11Y-03] the admin gallery's ${part} has examples to walk`, () => {
    expect(examples.length).toBeGreaterThan(0);
  });
  for (const example of examples) {
    test(`[NFR-A11Y-03] the keyboard reaches every control in the admin example "${example}" on ${path}, in order, at 1280 px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(`${path}?example=${example}`);
      await expect(page.locator(`section[aria-labelledby="${example}"]`)).toBeVisible();
      // Each code editor is built after the page loads, beside its hint.
      const editors = await page
        .getByText(words.lesson.codeEditor.leaveHint, { exact: true })
        .count();
      await expect(page.locator(".cm-editor")).toHaveCount(editors);
      await expectEveryControlReached(page);
    });
  }
}
