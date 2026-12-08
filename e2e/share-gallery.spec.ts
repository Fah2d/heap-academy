import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { shareGallery } from "../src/messages/gallery";

// The development page that draws the social image and the icons
// (docs/spec/14-launch-gaps-plan.md section 1.2; FR-SEO-01): each is drawn at
// its exact size, and the page passes axe. It saves no picture: an element's
// screenshot rounds a box that starts between two pixels outward, so the
// review folder holds copies of the shipped files instead (WP-14.1 design
// review, MAJOR 1).

const SIZES = [
  { name: "social", width: 1200, height: 630 },
  { name: "apple-icon", width: 180, height: 180 },
  { name: "favicon", width: 32, height: 32 },
] as const;

test("[FR-SEO-01] /dev/share draws the social image and the icons at their exact sizes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1400 });
  await page.goto("/dev/share");
  await expect(page.getByRole("heading", { level: 1, name: shareGallery.title })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const { name, width, height } of SIZES) {
    const element = page.locator(`[data-capture="${name}"]`);
    const box = await element.boundingBox();
    expect(box?.width, name).toBe(width);
    expect(box?.height, name).toBe(height);
  }
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
