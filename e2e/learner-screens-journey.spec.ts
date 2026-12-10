import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { sql, sqlRows } from "./admin-helpers";
import { arT, arWords, t, words } from "./messages";
import { noAxeViolations, READY_MS, type Target } from "./journeys";
import { saveScreen } from "./screens";
import { latestCode, signInWithCode } from "./sign-in-helpers";
import { stackCourse } from "./stack-course";

// WP-10.2 (docs/spec/10-redesign-plan.md section 3): every learner screen in
// both languages at 375, 768 and 1280 px, with axe on each, saved as
// docs/reports/screens/wp-10.2/<screen>-<locale>-<width>.png. The error page
// is in e2e/catalog-outage.spec.ts, which serves the build with no database.
// States that only a development page can reach (an empty catalog, too many
// codes or tries, sign-in not working, the profile's waits and failures) are
// in the galleries, in English: e2e/catalog-gallery.spec.ts,
// sign-in-gallery.spec.ts and profile-gallery.spec.ts. A profile that cannot
// load is the shared error page above.
// Motion is reduced here so each screen is captured at rest: the home program
// appears at once and runs, and check results appear together. Runs in the
// `stack` project, with the seed's sample course.
test.describe.configure({ timeout: 180_000 });

const WORK_PACKAGE = "wp-10.2";
const WIDTHS = [375, 768, 1280] as const;
const LOCALES = ["en", "ar"] as const;
type Locale = (typeof LOCALES)[number];

const COURSE = "/courses/sample-course";
const TRANSLATED = "/learn/sample-course/say-hello-by-name";
const SOLUTION = 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n';
// Close to the solution, with the comma left out: both tests fail.
const NEAR_MISS = 'name = input("What is your name? ")\nprint("Hello " + name + "!")\n';

const catalogs = { en: words, ar: arWords } as const;
const translators = { en: t, ar: arT } as const;
// Prefixed in both languages, as the language switch links: after an Arabic
// page the remembered choice would send a bare address to Arabic.
const address = (locale: Locale, path: string) => `/${locale}${path === "/" ? "" : path}`;

async function shot(page: Page, screen: string, locale: Locale, width: number) {
  // The pointer rests off the page's links, so nothing is drawn hovered.
  await page.mouse.move(0, 0);
  await noAxeViolations(page);
  await saveScreen(page, `${screen}-${locale}`, width, { workPackage: WORK_PACKAGE });
}

/**
 * Whether the header's parts share one row, as they do on every signed-out
 * page from 768 px. With Leaderboard after Courses
 * (docs/spec/15-leaderboard-and-frames-plan.md section 2.2) the wordmark,
 * both links, the language switch and Sign in need about 390 px of content,
 * so below 640 px the site's pages take a second row of their own;
 * e2e/leaderboard-journey.spec.ts holds the header to no sideways scroll and
 * 44 px targets at 320 px.
 */
async function headerOnOneRow(page: Page): Promise<boolean> {
  return page
    .getByRole("banner")
    .locator(":scope > div")
    .evaluate((row) => {
      // Parts that are not drawn, such as the phone row's break, do not count.
      const tops = [...row.children]
        .filter((part) => part.getBoundingClientRect().width > 0)
        .map((part) => Math.round(part.getBoundingClientRect().top));
      return new Set(tops).size === 1;
    });
}

async function check(page: Page, locale: Locale, phone: boolean, program = SOLUTION, passed = 2) {
  const m = catalogs[locale].workspace;
  if (phone) await page.getByRole("tab", { name: m.viewCode }).click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(program);
  await expect(page.locator("[data-python]")).toHaveAttribute("data-python", "ready", {
    timeout: READY_MS,
  });
  await page.getByRole("button", { name: new RegExp(`^${m.check}`) }).click();
  await expect(
    page.getByRole("heading", {
      name: translators[locale]("workspace.summary", { passed, total: 2 }),
    }),
  ).toBeVisible();
}

test.use({ reducedMotion: "reduce" });

for (const locale of LOCALES) {
  const m = catalogs[locale];
  for (const width of WIDTHS) {
    const phone = width < 768;

    test(`[NFR-A11Y-02] [NFR-I18N-03] the public screens in ${locale} at ${String(width)} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      // A fresh visit: the language comes from the address alone.
      await page.context().clearCookies();

      await page.goto(address(locale, "/"));
      await expect(
        page.getByRole("heading", { level: 1, name: m.catalog.home.heading }),
      ).toBeVisible();
      // Under reduced motion the program is there at once, and runs.
      await expect(page.locator("[data-home-editor]").getByTestId("console-output")).toHaveText(
        "Hello, Sara!\nS\na\nr\na\nDone.\n",
        { timeout: READY_MS },
      );
      expect(await headerOnOneRow(page)).toBe(width >= 768);
      await shot(page, "home", locale, width);

      await page.goto(address(locale, "/courses"));
      await expect(
        page.getByRole("heading", { level: 1, name: m.catalog.courseList.heading }),
      ).toBeVisible();
      // The track tint starts at the card's inline start: the left in
      // English, the right in Arabic.
      const card = page.locator(".card-track").first();
      expect(await card.evaluate((element) => getComputedStyle(element).backgroundImage)).toMatch(
        new RegExp(`^linear-gradient\\(${locale === "ar" ? "270" : "90"}deg`),
      );
      expect(await headerOnOneRow(page)).toBe(width >= 768);
      await shot(page, "courses", locale, width);

      await page.goto(address(locale, COURSE));
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await headerOnOneRow(page)).toBe(width >= 768);
      await shot(page, "course", locale, width);

      await page.goto(address(locale, TRANSLATED));
      await expect(page.locator("[data-lesson-bar] h1")).toBeVisible();
      await shot(page, "lesson", locale, width);
      // A first check that fails, before any pass: Check stays the main action.
      await check(page, locale, phone, NEAR_MISS, 0);
      // The first failure is open, with the words that name the near miss.
      await expect(page.getByText(m.workspace.nearMiss.punctuation).first()).toBeVisible();
      await expect(page.locator("[data-test-status='failed'] [aria-expanded='true']")).toHaveCount(
        1,
      );
      await shot(page, "lesson-failed", locale, width);
      await check(page, locale, phone);
      if (!phone) {
        // The summary takes focus, and the panel scrolls to the end of the
        // completion block, then back as far as the lesson-complete line and
        // the action need: where the panel is too short for all of it, the
        // action and the lesson-complete line win over the summary and the
        // rows (docs/spec/14-launch-gaps-plan.md section 2.1, which replaces
        // "the focused summary stays in view"). The action lies inside the
        // output pane, not cut off at its edge. Previous and next
        // no longer have a row under the work
        // (docs/spec/13-lesson-declutter-plan.md section 1.5).
        const summary = page.getByRole("heading", {
          name: translators[locale]("workspace.summary", { passed: 2, total: 2 }),
        });
        await expect(summary).toBeFocused();
        await expect(page.locator("[data-completion]")).toBeInViewport({ ratio: 1 });
        const action = page.locator("[data-completion-action] a");
        await expect(action).toBeInViewport({ ratio: 1 });
        const actionBox = await action.boundingBox();
        const output = await page.getByRole("region", { name: m.workspace.output }).boundingBox();
        expect(actionBox).not.toBeNull();
        expect(output).not.toBeNull();
        if (actionBox !== null && output !== null) {
          expect(actionBox.y + actionBox.height).toBeLessThanOrEqual(output.y + output.height);
        }
      } else {
        // Below 768 px nothing changes (plan 14 section 2.1): the focused
        // summary stays in view, as before WP-14.2.
        const summary = page.getByRole("heading", {
          name: translators[locale]("workspace.summary", { passed: 2, total: 2 }),
        });
        await expect(summary).toBeFocused();
        await expect(summary).toBeInViewport({ ratio: 1 });
      }
      await shot(page, "lesson-checked", locale, width);

      // Python's files cannot be fetched: the lesson says so and offers Retry.
      await page.route("**/_runtime/**", (route) => route.abort());
      await page.goto(address(locale, TRANSLATED));
      await expect(page.getByText(m.workspace.failed).first()).toBeVisible({ timeout: READY_MS });
      const retry = page.getByRole("button", { name: m.workspace.retry }).first();
      await expect(retry).toBeVisible();
      // The failed sentence wraps; the workspace never grows past the page,
      // and Retry sits inside the page, clear of both edges.
      const box = await retry.boundingBox();
      expect(box).not.toBeNull();
      if (box !== null) {
        expect(box.x).toBeGreaterThanOrEqual(8);
        expect(box.x + box.width).toBeLessThanOrEqual(width - 8);
      }
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        ),
      ).toBe(0);
      await shot(page, "lesson-python-failed", locale, width);
      await page.unroute("**/_runtime/**");

      await page.goto(address(locale, "/sign-in"));
      await expect(page.getByRole("heading", { level: 1, name: m.signIn.title })).toBeVisible();
      // The bot check has drawn and answered, so every capture shows it alike.
      await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
        timeout: 15_000,
      });
      expect(await headerOnOneRow(page)).toBe(width >= 768);
      await shot(page, "sign-in", locale, width);

      for (const legal of ["privacy", "terms"] as const) {
        await page.goto(address(locale, `/${legal}`));
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await shot(page, legal, locale, width);
      }

      const missing = await page.goto(address(locale, "/no-such-page"));
      expect(missing?.status()).toBe(404);
      await expect(
        page.getByRole("heading", { level: 1, name: m.system.notFound.heading }),
      ).toBeVisible();
      await shot(page, "not-found", locale, width);
    });
  }
}

// Every seeded lesson has its Arabic since WP-11.3, so the lesson with none
// is in a course this file writes (docs/spec/11-arabic-and-catalog-plan.md
// section 4).
test.describe("a lesson with no Arabic", () => {
  const stamp = String(Date.now());
  const english = stackCourse(
    `screens-english-${stamp}`,
    `Screens English ${stamp}`,
    [{ slug: "leave-a-comment", title: "Leave a comment" }],
    "A course with no Arabic, for the lesson screens.",
  );
  const [lesson] = english.lessons as [Target];

  test.beforeAll(() => {
    english.write();
  });

  test.afterAll(() => {
    english.remove();
  });

  for (const width of WIDTHS) {
    test(`[NFR-A11Y-02] [NFR-I18N-04] the lesson with no Arabic in ar at ${String(width)} px`, async ({
      page,
      request,
    }) => {
      await english.onSite(request, { arabic: true });
      await page.setViewportSize({ width, height: 900 });
      await page.goto(address("ar", lesson.address));
      await expect(page.getByText(arWords.workspace.untranslated)).toBeVisible();
      await shot(page, "lesson-untranslated", "ar", width);
    });
  }
});

test.describe("signed in", () => {
  const email = `screens-${randomUUID().replaceAll("-", "").slice(0, 16)}@example.test`;

  test.afterAll(() => {
    // The account's profile and completions go with it (on delete cascade).
    sql(`delete from auth.users where email = '${email}';`);
  });

  test("[NFR-A11Y-02] [NFR-I18N-03] the profile in both languages, empty and with a completed lesson", async ({
    page,
    request,
  }) => {
    await signInWithCode(page, request, email);
    for (const state of ["profile-empty", "profile"] as const) {
      if (state === "profile") {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(address("en", TRANSLATED));
        await check(page, "en", false);
        await expect(page.locator("[data-completion]")).toBeVisible();
        // The line shows once the device has the pass; the profile reads the
        // database, which the sync reaches a moment later.
        await expect
          .poll(
            () =>
              sqlRows(
                `select count(*) from public.completions c join auth.users u on u.id = c.user_id where u.email = '${email}';`,
              ),
            { timeout: 15_000 },
          )
          .toEqual([["1"]]);
      }
      for (const locale of LOCALES) {
        await page.goto(address(locale, "/profile"));
        await expect(
          page.getByRole("heading", { level: 1, name: catalogs[locale].profile.heading }),
        ).toBeVisible();
        if (state === "profile-empty") {
          await expect(page.getByText(catalogs[locale].profile.emptyTitle)).toBeVisible();
        } else {
          await expect(
            page.getByRole("heading", { name: catalogs[locale].profile.coursesHeading }),
          ).toBeVisible();
          await expect(
            page
              .getByText(translators[locale]("profile.xpValue", { xp: 10 }), { exact: true })
              .first(),
          ).toBeVisible();
          await expect(page.getByText(catalogs[locale].profile.emptyTitle)).toHaveCount(0);
        }
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await shot(page, state, locale, width);
        }
      }
    }

    // With one lesson completed: the course card's progress, the course
    // page's done mark and next lesson, and the delete question.
    for (const locale of LOCALES) {
      const m = catalogs[locale];
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(address(locale, "/courses"));
        await expect(page.locator(".card-track").first()).toBeVisible();
        await expect(page.getByRole("progressbar").first()).toBeVisible();
        await shot(page, "courses-progress", locale, width);

        await page.goto(address(locale, COURSE));
        await expect(page.locator('li[aria-current="step"]')).toBeVisible();
        await expect(
          page.getByText(m.catalog.coursePage.lessonState.completed, { exact: true }),
        ).toHaveCount(1);
        // Profile and Sign out are both in the header at every width (FR-AUTH-05).
        await expect(
          page.getByRole("banner").getByRole("button", { name: m.account.signOut }),
        ).toBeVisible();
        await shot(page, "course-progress", locale, width);

        await page.goto(address(locale, "/profile"));
        await page.getByRole("button", { name: m.profile.deleteAccount }).click();
        const dialog = page.getByRole("dialog", { name: m.profile.deleteTitle });
        await expect(dialog).toBeVisible();
        await shot(page, "profile-delete-question", locale, width);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      }
    }
  });
});

test.describe("the sign-in code step", () => {
  const emails = Object.fromEntries(
    LOCALES.map((locale) => [
      locale,
      `screens-code-${locale}-${randomUUID().replaceAll("-", "").slice(0, 12)}@example.test`,
    ]),
  ) as Record<Locale, string>;

  test.afterAll(() => {
    // Asking for a code made the account; it goes with the test.
    sql(
      `delete from auth.users where email in (${LOCALES.map((locale) => `'${emails[locale]}'`).join(", ")});`,
    );
  });

  for (const locale of LOCALES) {
    test(`[FR-AUTH-02] [NFR-I18N-03] the code step and a code not accepted in ${locale}`, async ({
      page,
      request,
    }) => {
      const m = catalogs[locale].signIn;
      const email = emails[locale];
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto(address(locale, "/sign-in"));
      await page.getByRole("textbox", { name: m.emailLabel }).fill(email);
      // The bot check writes its token here when it has one (as in
      // e2e/sign-in-helpers.ts); a press before then only says the check is needed.
      await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
        timeout: 15_000,
      });
      await page.getByRole("button", { name: m.sendCode }).click();
      const step = page.getByRole("region", { name: m.codeHeading });
      await expect(step.getByRole("textbox", { name: m.codeLabel })).toBeFocused();
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await shot(page, "sign-in-code", locale, width);
      }

      const code = await latestCode(request, email);
      await step
        .getByRole("textbox", { name: m.codeLabel })
        .fill(code === "000000" ? "111111" : "000000");
      await step.getByRole("button", { name: m.verify, exact: true }).click();
      await expect(step.getByRole("alert")).toContainText(m.codeRejected);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await shot(page, "sign-in-code-rejected", locale, width);
      }
    });
  }
});

// The two notices the real sign-in page shows without the auth service: a
// Google sign-in that did not finish, and an app's own browser, where Google
// refuses sign-in. The user agent is Instagram's, as in e2e/sign-in.spec.ts.
const IN_APP_BROWSER =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0.0";

async function signInNotice(page: Page, locale: Locale, path: string, notice: string) {
  const m = catalogs[locale].signIn;
  await page.goto(address(locale, path));
  await expect(page.getByRole("heading", { level: 1, name: m.title })).toBeVisible();
  await expect(page.getByRole("main").getByText(notice)).toBeVisible();
  await expect(page.locator('input[name="cf-turnstile-response"]')).toHaveValue(/.+/, {
    timeout: 15_000,
  });
}

test.describe("the sign-in notices", () => {
  for (const locale of LOCALES) {
    test(`[FR-AUTH-01] [NFR-I18N-03] a Google sign-in that did not finish in ${locale}`, async ({
      page,
    }) => {
      const m = catalogs[locale].signIn;
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await signInNotice(page, locale, "/sign-in?failed=google", m.googleFailed);
        await shot(page, "sign-in-google-failed", locale, width);
      }
    });
  }

  test.describe("in an app's browser", () => {
    test.use({ userAgent: IN_APP_BROWSER });

    for (const locale of LOCALES) {
      test(`[FR-AUTH-03] [NFR-I18N-03] the in-app browser notice in ${locale}`, async ({
        page,
      }) => {
        const m = catalogs[locale].signIn;
        for (const width of WIDTHS) {
          await page.setViewportSize({ width, height: 900 });
          await signInNotice(page, locale, "/sign-in", m.inAppBrowser);
          await expect(page.getByRole("button", { name: m.showGoogle })).toBeVisible();
          await shot(page, "sign-in-in-app-browser", locale, width);
        }
      });
    }
  });
});
