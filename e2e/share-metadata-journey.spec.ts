import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { arWords, words } from "./messages";
import { savesScreens } from "./screens";

// WP-14.1 against the local stack (docs/spec/14-launch-gaps-plan.md section
// 1.4; FR-SEO-01): the head of every public page, in both languages, as the
// production build renders it, carries the social preview tags with absolute
// addresses on the production origin and the icon links; the pages that are
// not indexed carry the icons and no social tag; a lesson's description is
// its own; the sitemap lists the seed's published lessons with both language
// addresses. The heads are saved as text for the review.

const ORIGIN = "https://heapacademy.dev";
const COURSE = "sample-course";
// The seed's published lessons of its sample course (supabase/seed.sql).
const LESSONS = ["say-hello-by-name", "print-a-message", "print-several-lines", "write-comments"];
const LESSON = `/learn/${COURSE}/print-a-message`;
const PUBLIC_PATHS = ["/", "/courses", `/courses/${COURSE}`, LESSON, "/privacy", "/terms"];
const SCREENS = join("docs", "reports", "screens", "WP-14.1");

const arabicPath = (path: string) => (path === "/" ? "/ar" : `/ar${path}`);

/** Every `og:`, `twitter:` and description tag, and every icon link, as `name content` lines. */
async function headTags(page: Page): Promise<string[]> {
  return page.locator("head").evaluate((head) =>
    [
      ...head.querySelectorAll<HTMLElement>(
        'title, meta[name="description"], link[rel="canonical"], meta[property^="og:"], meta[name^="twitter:"], link[rel="icon"], link[rel="apple-touch-icon"]',
      ),
    ].map((element) => {
      if (element.tagName === "TITLE") return `title ${element.textContent ?? ""}`;
      if (element.tagName === "LINK") {
        const sizes = element.getAttribute("sizes");
        return `link ${element.getAttribute("rel") ?? ""} ${element.getAttribute("href") ?? ""}${sizes === null ? "" : ` sizes=${sizes}`}`;
      }
      const name = element.getAttribute("property") ?? element.getAttribute("name") ?? "";
      return `${name} ${element.getAttribute("content") ?? ""}`;
    }),
  );
}

async function meta(page: Page, key: string): Promise<string | null> {
  const selector = key.startsWith("og:") ? `meta[property="${key}"]` : `meta[name="${key}"]`;
  const element = page.locator(`head ${selector}`);
  return (await element.count()) === 0 ? null : element.first().getAttribute("content");
}

async function expectIconLinks(page: Page, path: string) {
  const head = page.locator("head");
  await expect(head.locator('link[rel="icon"][href^="/favicon.ico"]'), path).toHaveCount(1);
  await expect(head.locator('link[rel="icon"][href^="/icon.svg"]'), path).toHaveCount(1);
  await expect(
    head.locator('link[rel="apple-touch-icon"][href^="/apple-icon.png"]'),
    path,
  ).toHaveCount(1);
}

for (const locale of ["en", "ar"] as const) {
  const catalog = locale === "ar" ? arWords : words;
  for (const englishPath of PUBLIC_PATHS) {
    const path = locale === "ar" ? arabicPath(englishPath) : englishPath;
    test(`[FR-SEO-01] ${path} carries every social preview tag and the icons`, async ({
      page,
    }, testInfo) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      const title = await page.title();
      const description = await meta(page, "description");
      const canonical = await page.locator('head link[rel="canonical"]').getAttribute("href");
      expect(description).toBeTruthy();
      expect(canonical).toMatch(new RegExp(`^${ORIGIN}(/|$)`));

      expect(await meta(page, "og:title")).toBe(title);
      expect(await meta(page, "og:description")).toBe(description);
      expect(await meta(page, "og:url")).toBe(canonical);
      expect(await meta(page, "og:site_name")).toBe(words.shell.productName);
      expect(await meta(page, "og:type")).toBe("website");
      expect(await meta(page, "og:locale")).toBe(locale === "ar" ? "ar_SA" : "en_US");
      expect(await meta(page, "og:locale:alternate")).toBe(locale === "ar" ? "en_US" : "ar_SA");
      expect(await meta(page, "og:image")).toBe(`${ORIGIN}/opengraph-image.png`);
      expect(await meta(page, "og:image:width")).toBe("1200");
      expect(await meta(page, "og:image:height")).toBe("630");
      expect(await meta(page, "og:image:alt")).toBe(catalog.catalog.home.title);
      expect(await meta(page, "twitter:card")).toBe("summary_large_image");
      expect(await meta(page, "twitter:image")).toBe(`${ORIGIN}/twitter-image.png`);
      expect(await meta(page, "twitter:image:alt")).toBe(catalog.catalog.home.title);
      await expectIconLinks(page, path);

      if (
        savesScreens(testInfo.project.name) &&
        englishPath !== "/privacy" &&
        englishPath !== "/terms"
      ) {
        const name =
          englishPath === "/"
            ? "home"
            : englishPath === LESSON
              ? "lesson"
              : englishPath === "/courses"
                ? "course-list"
                : "course";
        mkdirSync(SCREENS, { recursive: true });
        writeFileSync(
          join(SCREENS, `head-${name}-${locale}.txt`),
          `${path}\n\n${(await headTags(page)).join("\n")}\n`,
        );
      }
    });
  }
}

test("[FR-SEO-01] a lesson page describes itself from its own instructions, in each language", async ({
  page,
}) => {
  const descriptions: string[] = [];
  for (const path of [LESSON, arabicPath(LESSON)]) {
    await page.goto(path);
    const description = (await meta(page, "description")) ?? "";
    expect(description.length, path).toBeGreaterThan(0);
    expect(description.length, path).toBeLessThanOrEqual(155);
    expect(description, path).not.toBe(words.shell.description);
    expect(description, path).not.toBe(arWords.shell.description);
    descriptions.push(description);
  }
  // The Arabic page reads the lesson's Arabic instructions.
  expect(descriptions[1]).toMatch(/[؀-ۿ]/);
  expect(descriptions[0]).not.toMatch(/[؀-ۿ]/);
});

for (const path of ["/sign-in", "/ar/sign-in", "/profile", "/no-such-page", "/ar/no-such-page"]) {
  test(`[FR-SEO-01] ${path} carries the icons and no social preview tag`, async ({ page }) => {
    await page.goto(path);
    const head = page.locator("head");
    await expect(head.locator('meta[property^="og:"]')).toHaveCount(0);
    await expect(head.locator('meta[name^="twitter:"]')).toHaveCount(0);
    await expectIconLinks(page, path);
  });
}

test("[FR-SEO-01] the sitemap lists each published lesson with its English and Arabic addresses", async ({
  request,
}) => {
  const sitemap = await (await request.get("/sitemap.xml")).text();
  for (const lesson of LESSONS) {
    const english = `${ORIGIN}/learn/${COURSE}/${lesson}`;
    const arabic = `${ORIGIN}/ar/learn/${COURSE}/${lesson}`;
    expect(sitemap).toContain(`<loc>${english}</loc>`);
    expect(sitemap).toContain(`hreflang="en"\nhref="${english}"`.replace("\n", " "));
    expect(sitemap).toContain(`hreflang="ar"\nhref="${arabic}"`.replace("\n", " "));
  }
  // The legal pages' canonical address stays English (ADR-0035): no Arabic alternate.
  for (const path of ["/privacy", "/terms"]) {
    expect(sitemap).toContain(`<loc>${ORIGIN}${path}</loc>`);
    expect(sitemap).not.toContain(`${ORIGIN}/ar${path}`);
  }
});
