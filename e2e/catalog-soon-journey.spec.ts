import { expect, type Locator, type Page, test } from "@playwright/test";
import { sql } from "./admin-helpers";
import { tab } from "./keyboard";
import { noAxeViolations } from "./journeys";
import { arWords, words } from "./messages";
import { saveScreen } from "./screens";

// WP-11.4 (docs/spec/11-arabic-and-catalog-plan.md section 5) against the
// local stack. The migration announced Machine Learning and Java: the home
// page and the course list show them after the published courses as soon
// cards, in English and in Arabic, with the track's icon, "Soon", the title
// and the summary. Neither the pointer nor the Tab key gets into one; their
// addresses answer not-found, and so does a published lesson written into
// one (FR-CAT-01, FR-CAT-04, T-21). A Python card shows the Python logo,
// which turns half a turn and back on hover and keeps still under reduced motion
// (NFR-A11Y-08). Axe on every screen (NFR-A11Y-02); the pages at 375, 768
// and 1280 px. The admin's switch is in J-15.

const WORK_PACKAGE = "WP-11.4";
const WIDTHS = [375, 768, 1280];

const SOON = [
  {
    slug: "machine-learning",
    track: "machine-learning",
    title: "Machine Learning",
    titleAr: "تعلّم الآلة",
    summary: "Use Python to teach a program to find patterns in data and make predictions.",
    summaryAr: "استخدم Python وعلّم البرنامج أن يكتشف الأنماط في البيانات ويتوقع النتائج.",
  },
  {
    slug: "java",
    track: "java",
    title: "Java",
    titleAr: "Java",
    summary: "Write your first Java programs: variables, choices, loops, and methods.",
    summaryAr: "اكتب أول برامجك في Java: متغيّرات، وقرارات، وحلقات، ودوال.",
  },
] as const;

// A published lesson inside the announced Java course, which nobody may read
// while the course is a draft. Its title is a mark no public response may hold.
const stamp = String(Date.now());
const HIDDEN_SLUG = `hidden-${stamp}`;
const HIDDEN_TITLE = `Hidden Java lesson ${stamp}`;

test.beforeAll(() => {
  sql(`do $journey$
declare
  course uuid := (select id from public.courses where slug = 'java');
  chapter uuid;
  lesson uuid;
begin
  insert into public.chapters (course_id, title, position)
    values (course, 'Hidden chapter ${stamp}', 0) returning id into chapter;
  insert into public.lessons (course_id, chapter_id, slug, title)
    values (course, chapter, '${HIDDEN_SLUG}', '${HIDDEN_TITLE}') returning id into lesson;
  perform public.save_lesson(
    lesson, (select updated_at from public.lessons where id = lesson), chapter,
    '${HIDDEN_SLUG}', '${HIDDEN_TITLE}', 0, 10, 'Print hi.', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', true);
  update public.lessons set status = 'published' where id = lesson;
end;
$journey$;`);
});

test.afterAll(() => {
  sql(`delete from public.lessons where slug = '${HIDDEN_SLUG}';
delete from public.chapters where title = 'Hidden chapter ${stamp}';`);
});

/**
 * The migration's two soon cards in the list named `heading`, in order. Other
 * journeys running beside this one may add courses of their own (J-15
 * announces one), so the cards are found by their titles.
 */
const soonCards = (page: Page, heading: string, arabic: boolean) =>
  SOON.map((course) =>
    page
      .getByRole("list", { name: heading })
      .locator("li[data-soon]")
      .filter({
        // "Soon", a comma, and the title make the heading's name, in that order.
        has: page.getByRole("heading", {
          name: new RegExp(
            `^${arabic ? arWords.catalog.common.soon : words.catalog.common.soon}\\s*${(arabic ? arWords : words).catalog.common.soonSeparator.trim()}\\s*${arabic ? course.titleAr : course.title}$`,
          ),
        }),
      }),
  );

/** The list's cards: every published one first, then the soon ones. */
async function expectSoonCards(page: Page, heading: string, arabic: boolean) {
  const list = page.getByRole("list", { name: heading });
  const soon = soonCards(page, heading, arabic);
  for (const card of soon) await expect(card).toHaveCount(1);
  const flags = await list
    .getByRole("listitem")
    .evaluateAll((items) => items.map((item) => item.hasAttribute("data-soon")));
  // Published first, then soon: no published card after a soon one.
  expect(flags.lastIndexOf(false)).toBeLessThan(flags.indexOf(true));
  // Machine Learning before Java, as the migration placed them.
  const order = await list
    .getByRole("listitem")
    .evaluateAll((items) =>
      items.map((item) => item.querySelector("[data-track-icon]")?.getAttribute("data-track-icon")),
    );
  expect(order.lastIndexOf("machine-learning")).toBeLessThan(order.lastIndexOf("java"));
  for (const [index, course] of SOON.entries()) {
    const card = soon[index]!;
    await expect(card).toHaveAttribute("data-track", course.track);
    await expect(card.locator(`svg[data-track-icon="${course.track}"]`)).toBeVisible();
    await expect(card.getByText(arabic ? course.summaryAr : course.summary)).toBeVisible();
    await expect(card.locator("a, button, input, [tabindex]")).toHaveCount(0);
    await expect(card.getByRole("progressbar")).toHaveCount(0);
  }
}

/** Tab from the top of the page until focus wraps: no stop is inside a soon card. */
async function expectTabNeverReachesSoon(page: Page) {
  const controls = await page
    .locator("a[href], button, input, select, textarea, [tabindex]")
    .filter({ visible: true })
    .count();
  await page.locator("body").focus();
  for (let step = 0; step < controls + 3; step += 1) {
    await tab(page);
    expect(
      await page.evaluate(() => document.activeElement?.closest("[data-soon]") ?? null),
    ).toBeNull();
  }
}

/** Clicks the middle of each soon card: nothing opens. */
async function expectClickOpensNothing(page: Page, cards: Locator[]) {
  const before = page.url();
  for (const card of cards) {
    await card.click();
    expect(page.url()).toBe(before);
  }
}

for (const [path, heading, arabic] of [
  ["/", words.catalog.home.coursesHeading, false],
  ["/courses", words.catalog.courseList.heading, false],
  ["/ar", arWords.catalog.home.coursesHeading, true],
  ["/ar/courses", arWords.catalog.courseList.heading, true],
] as const) {
  test(`[FR-CAT-01] [FR-LND-02] [NFR-A11Y-02] ${path} shows the published courses, then Machine Learning and Java as soon cards that nothing opens`, async ({
    page,
  }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      await expectSoonCards(page, heading, arabic);
      // A Python card carries the Python logo.
      await expect(
        page
          .getByRole("list", { name: heading })
          .locator('li[data-track="python"][data-interactive] svg[data-track-icon="python"]')
          .first(),
      ).toBeVisible();
      await noAxeViolations(page);
      const name = `${path === "/" || path === "/ar" ? "home" : "courses"}${arabic ? "-ar" : ""}`;
      await saveScreen(page, name, width, { workPackage: WORK_PACKAGE });
    }
    await expectClickOpensNothing(page, soonCards(page, heading, arabic));
    await expectTabNeverReachesSoon(page);
  });
}

test("[FR-CAT-01] [FR-CAT-04] [T-21] an announced course has no page, and nothing inside it can be read", async ({
  request,
  page,
}) => {
  for (const course of SOON) {
    for (const prefix of ["", "/ar"]) {
      const response = await request.get(`${prefix}/courses/${course.slug}`);
      expect(response.status(), `${prefix}/courses/${course.slug}`).toBe(404);
    }
  }
  for (const prefix of ["", "/ar"]) {
    const response = await request.get(`${prefix}/learn/java/${HIDDEN_SLUG}`);
    expect(response.status()).toBe(404);
    expect(await response.text()).not.toContain(HIDDEN_TITLE);
  }
  for (const path of ["/", "/courses", "/ar/courses", "/sitemap.xml"]) {
    const body = await (await request.get(path)).text();
    expect(body).not.toContain(HIDDEN_TITLE);
    for (const course of SOON) {
      expect(body).not.toMatch(new RegExp(`/courses/${course.slug}["<]`));
    }
  }
  await page.goto("/courses/java");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(words.system.notFound.heading);
  await noAxeViolations(page);
});

/** The Python logo's running turn on `card`: its name, length and halfway point. */
const logoTurn = (card: Locator) =>
  card.locator(".python-logo-turn").evaluate((group) =>
    group.getAnimations().map((animation) => {
      const keyframes =
        animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : [];
      return {
        name: animation instanceof CSSAnimation ? animation.animationName : "",
        duration: animation.effect?.getComputedTiming().duration,
        halfway: keyframes.find((frame) => frame.offset === 0.5)?.["rotate"],
      };
    }),
  );

/** The rotation the browser applies to the Python logo on `card` now. */
const logoRotate = (card: Locator) =>
  card.locator(".python-logo-turn").evaluate((group) => getComputedStyle(group).rotate);

const TURN = [{ name: "python-logo-turn", duration: 1200, halfway: "180deg" }];

test("[FR-CAT-01] [NFR-A11Y-08] the Python logo turns half a turn and back on a card's hover and focus", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/courses");
  const card = page
    .getByRole("list", { name: words.catalog.courseList.heading })
    .locator('li[data-track="python"][data-interactive]')
    .first();
  // The page can answer the pointer once React has put the logo's listeners in place.
  await expect(card.locator(".python-logo-turn")).toHaveAttribute("data-turn-armed", "");
  expect(await logoTurn(card)).toEqual([]);
  await card.hover();
  // 600 ms to 180 degrees and 600 ms back, so it settles as drawn.
  await expect.poll(() => logoTurn(card)).toEqual(TURN);
  // The pointer leaving at once does not stop it: the turn runs to its end
  // instead of snapping back upright.
  await page.mouse.move(0, 0);
  expect(await logoTurn(card)).toEqual(TURN);
  await expect.poll(() => logoTurn(card)).toEqual([]);
  expect(await logoRotate(card)).toBe("none");
  await card.hover();
  await expect.poll(() => logoTurn(card)).toEqual(TURN);
  await expect.poll(() => logoTurn(card)).toEqual([]);
  await noAxeViolations(page);
  await saveScreen(page, "python-card-hover", 1280, { workPackage: WORK_PACKAGE, element: card });
  // Focus that a press on the title link gives starts nothing: the hover
  // already turned the logo. The pointer is released off the card, so the
  // press opens nothing.
  await card.getByRole("link").first().hover();
  await page.mouse.down();
  // Read at once: a waiting assertion would pass once a wrongly started turn ended.
  expect(await card.locator(".python-logo-turn").getAttribute("data-turning")).toBeNull();
  expect(await logoTurn(card)).toEqual([]);
  await page.mouse.move(0, 0);
  await page.mouse.up();
  // Keyboard focus moving into the card turns it too: from the card's title
  // link, back out with Shift+Tab, then in again with Tab.
  await card.getByRole("link").first().focus();
  await expect.poll(() => logoTurn(card)).toEqual([]);
  await page.keyboard.press("Shift+Tab");
  await expect.poll(() => logoTurn(card)).toEqual([]);
  await page.keyboard.press("Tab");
  await expect.poll(() => logoTurn(card)).toEqual(TURN);
});

test("[NFR-A11Y-08] under reduced motion the Python logo keeps still on hover", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/courses");
  const card = page
    .getByRole("list", { name: words.catalog.courseList.heading })
    .locator('li[data-track="python"][data-interactive]')
    .first();
  const border = () => card.evaluate((item) => getComputedStyle(item).borderTopColor);
  const resting = await border();
  await expect(card.locator(".python-logo-turn")).toHaveAttribute("data-turn-armed", "");
  await card.hover();
  // The hover has applied: the border lightened (its 120 ms color change).
  await expect.poll(border).not.toBe(resting);
  expect(await logoTurn(card)).toEqual([]);
  expect(await logoRotate(card)).toBe("none");
});
