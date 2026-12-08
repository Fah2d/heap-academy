import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { arWords, words } from "./messages";
import { saveScreen } from "./screens";

// The two interface languages on the production build (WP-10.1, ADR-0035):
// English at the addresses it always had, Arabic under /ar, right to left,
// with Western digits, and a switch between them that keeps the page.

const WIDTHS = [375, 768, 1280];
// Arabic-Indic and extended Arabic-Indic digits. The interface uses 0 to 9.
const EASTERN_DIGITS = /[٠-٩۰-۹]/;

async function expectDocument(page: Page, lang: "en" | "ar", dir: "ltr" | "rtl") {
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", lang);
  await expect(html).toHaveAttribute("dir", dir);
}

test("[NFR-I18N-03] an English address answers in English, left to right, without a prefix", async ({
  page,
}) => {
  for (const path of ["/", "/courses", "/privacy"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    expect(new URL(page.url()).pathname, path).toBe(path);
    await expectDocument(page, "en", "ltr");
    await expect(page.getByRole("navigation", { name: words.shell.mainNavigation })).toBeVisible();
  }
});

test("[NFR-I18N-03] the same pages under /ar answer in Arabic, right to left", async ({ page }) => {
  for (const path of ["/ar", "/ar/courses", "/ar/privacy", "/ar/sign-in"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expectDocument(page, "ar", "rtl");
    await expect(
      page.getByRole("navigation", { name: arWords.shell.mainNavigation }),
      path,
    ).toBeVisible();
    await expect(page.getByRole("link", { name: arWords.shell.skipLink })).toBeAttached();
  }
});

test("[NFR-I18N-03] an /en address goes to the English address without the prefix", async ({
  page,
}) => {
  await page.goto("/en/courses");
  expect(new URL(page.url()).pathname).toBe("/courses");
  await expectDocument(page, "en", "ltr");
});

test("[NFR-I18N-03] an address under /ar that does not exist answers 404 in Arabic", async ({
  page,
}) => {
  const response = await page.goto("/ar/no-such-page");
  expect(response?.status()).toBe(404);
  await expectDocument(page, "ar", "rtl");
  await expect(
    page.getByRole("heading", { level: 1, name: arWords.system.notFound.heading }),
  ).toBeVisible();
});

test("[NFR-I18N-03] the language switch keeps the page, both ways, and is remembered", async ({
  page,
}) => {
  await page.goto("/privacy");
  await page.getByRole("link", { name: words.shell.languageSwitch }).click();
  await expect(page).toHaveURL(/\/ar\/privacy$/);
  await expectDocument(page, "ar", "rtl");

  // The choice is kept: the English address now leads to the Arabic page.
  await page.goto("/courses");
  await expect(page).toHaveURL(/\/ar\/courses$/);

  await page.getByRole("link", { name: arWords.shell.languageSwitch }).click();
  await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/courses$/);
  await expectDocument(page, "en", "ltr");
});

test("[NFR-I18N-03] Arabic pages show Western digits", async ({ page }) => {
  for (const path of ["/ar", "/ar/courses", "/ar/privacy"]) {
    await page.goto(path);
    const text = await page.locator("body").innerText();
    expect(text, path).not.toMatch(EASTERN_DIGITS);
  }
});

// One test per review width: each walks the same ten pages, so a longer page
// (the home page's closing section, WP-14.3) does not push the whole sweep
// past one test's time.
for (const width of WIDTHS) {
  test(`[NFR-A11Y-02] the pages pass axe in both languages at ${String(width)} px`, async ({
    page,
  }) => {
    const screens = [
      ["home", "/"],
      ["courses", "/courses"],
      ["sign-in", "/sign-in"],
      ["privacy", "/privacy"],
      ["not-found", "/no-such-page"],
    ] as const;
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of screens) {
      for (const locale of ["en", "ar"] as const) {
        // Prefixed in both languages, as the switch links: after an Arabic
        // page the remembered choice would send a bare address to Arabic.
        const address = `/${locale}${path === "/" ? "" : path}`;
        await page.goto(address);
        await expectDocument(page, locale, locale === "ar" ? "rtl" : "ltr");
        const results = await new AxeBuilder({ page }).analyze();
        expect(results.violations, `${address} at ${String(width)} px`).toEqual([]);
        await saveScreen(page, `${name}-${locale}`, width, { workPackage: "WP-10.1" });
      }
    }
  });
}

test("[FR-AUTH-01] files in public/ are served as they are, outside the locale routing", async ({
  request,
}) => {
  for (const name of ["sign-in-with-google-dark.svg"]) {
    const response = await request.get(`/third-party/google/${name}`);
    expect(response.status(), name).toBe(200);
    expect(response.headers()["content-type"], name).toContain("image/svg+xml");
  }
});

for (const path of ["/", "/ar"]) {
  test(`[FR-WSP-03] [NFR-I18N-03] the home editor on ${path} reads left to right and colours a built-in call`, async ({
    page,
  }) => {
    await page.goto(path);
    const line = page.locator("[data-home-editor] .cm-line").nth(1);
    await expect(line).toHaveText('print("Hello, " + name + "!")');
    await expect(page.locator("[data-home-editor] .cm-content")).toHaveCSS("direction", "ltr");
    const builtin = line.getByText("print", { exact: true });
    const accent = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "var(--code-builtin)";
      document.body.append(probe);
      const color = getComputedStyle(probe).color;
      probe.remove();
      return color;
    });
    await expect(builtin).toHaveCSS("color", accent);
  });
}
