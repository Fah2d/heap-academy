import { expect, type Locator, test } from "@playwright/test";
import { noAxeViolations, noSidewaysScroll } from "./journeys";
import { arT, arWords, t, words } from "./messages";
import { saveScreen } from "./screens";

// WP-14.3 (docs/spec/14-launch-gaps-plan.md section 3): the links out on the
// real pages, in English and Arabic, on the production build against the
// local stack. The site has no community address yet (section 4, O-2), so no
// page shows a community link or room for one; the states with one set are in
// e2e/links-out-gallery.spec.ts. Runs in the `stack` project.

const WORK_PACKAGE = "WP-14.3";
const TARGET = 44;
const SOCIAL = [
  ["youtube", "https://www.youtube.com/@heap_dev"],
  ["tiktok", "https://www.tiktok.com/@heap.dev"],
  ["instagram", "https://www.instagram.com/heap.dev"],
] as const;
const LANGUAGES = [
  { code: "en", prefix: "", w: words, tr: t },
  { code: "ar", prefix: "/ar", w: arWords, tr: arT },
] as const;

async function targetsAreLargeEnough(links: Locator) {
  for (const link of await links.all()) {
    const box = await link.boundingBox();
    const name = await link.textContent();
    expect(box?.width, `${String(name)} width`).toBeGreaterThanOrEqual(TARGET);
    expect(box?.height, `${String(name)} height`).toBeGreaterThanOrEqual(TARGET);
  }
}

for (const { code, prefix, w, tr } of LANGUAGES) {
  const newTab = (label: string) => tr("shell.newTab", { label });
  const socialLabels = SOCIAL.map(([key]) => w.shell.footer[key]);

  /** The footer's links out: the three social ones, each opening a new tab. */
  async function footerLinksOut(footer: Locator) {
    const follow = footer.getByRole("navigation", { name: w.shell.footer.follow });
    await expect(follow.getByRole("link")).toHaveText(socialLabels);
    for (const [key, href] of SOCIAL) {
      const link = follow.getByRole("link", { name: newTab(w.shell.footer[key]) });
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    // The legal links come first, as before.
    await expect(footer.getByRole("link")).toHaveText([
      w.shell.footer.privacy,
      w.shell.footer.terms,
      ...socialLabels,
    ]);
    await expect(footer.getByRole("link", { name: w.shell.footer.community })).toHaveCount(0);
  }

  for (const width of [320, 375, 768, 1280]) {
    test(`[FR-SYS-03] [FR-LND-02] [NFR-A11Y-02] the home page's closing section and footer links out (${code}, ${String(width)} px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${prefix}/`);
      const closing = page.getByRole("region", { name: w.catalog.home.closing.heading });
      await expect(closing.getByText(w.catalog.home.closing.body)).toBeVisible();
      // The same first lesson as the hero (section 3.3).
      const hero = page.getByRole("region", { name: w.catalog.home.heading });
      const heroBegin = await hero
        .getByRole("link", { name: w.catalog.common.action.begin })
        .getAttribute("href");
      expect(heroBegin).toMatch(new RegExp(`^${prefix}/learn/`));
      await expect(
        closing.getByRole("link", { name: w.catalog.common.action.begin }),
      ).toHaveAttribute("href", heroBegin ?? "");
      // No community link while its address is not set, and no room for one.
      await expect(page.getByRole("link", { name: w.catalog.home.closing.community })).toHaveCount(
        0,
      );
      await expect(closing.getByRole("link")).toHaveText([
        w.catalog.common.action.begin,
        ...socialLabels,
      ]);
      const social = closing.getByRole("list", { name: w.catalog.home.closing.follow });
      for (const [key, href] of SOCIAL) {
        const link = social.getByRole("link", { name: newTab(w.shell.footer[key]) });
        await expect(link).toHaveAttribute("href", href);
        await expect(link).toHaveAttribute("target", "_blank");
        await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      }
      await footerLinksOut(page.getByRole("contentinfo"));

      await targetsAreLargeEnough(closing.getByRole("link"));
      await targetsAreLargeEnough(page.getByRole("contentinfo").getByRole("link"));
      await noSidewaysScroll(page);
      await noAxeViolations(page);
      if (width !== 320) {
        await expect(page.locator("[data-home-editor] .cm-editor")).toBeVisible();
        // The editor types its program first; the screen shows it whole.
        await expect(page.locator("[data-home-editor] [data-typing]")).toHaveCount(0);
        await saveScreen(page, `home-${code}`, width, { workPackage: WORK_PACKAGE });
      }
    });
  }

  test(`[FR-SYS-03] the course list has the footer's links out, and a lesson has no footer (${code})`, async ({
    page,
  }) => {
    await page.goto(`${prefix}/courses`);
    await footerLinksOut(page.getByRole("contentinfo"));
    await noAxeViolations(page);
    // A lesson's workspace has no footer (13 section 2.7). The seeded lesson,
    // not the course list's first card: the other journeys on the same stack
    // add, reorder and archive courses while this one runs.
    await page.goto(`${prefix}/learn/sample-course/print-a-message`);
    await expect(page.locator("[data-workspace]")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await expect(page.getByRole("link", { name: newTab(w.shell.footer.youtube) })).toHaveCount(0);
  });
}
