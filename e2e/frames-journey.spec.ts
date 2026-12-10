import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { expect, type Locator, type Page, test } from "@playwright/test";
import { accessToken, PUBLISHABLE_KEY, SUPABASE, sql, sqlRows } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll } from "./journeys";
import { arWords, t, words } from "./messages";
import { QUARTERS } from "./picture-files";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";

// WP-15.3: frames bought with XP (docs/spec/15-leaderboard-and-frames-plan.md
// sections 3 and 8) on the production build against the local stack (the
// `stack` project). A learner with a picture joins the leaderboard among two
// seeded learners, then:
//
// - with 10 XP every card is short and has no button, and a buy sent
//   straight to the database is refused and writes nothing;
// - they earn 20 XP more, buy the sky ring, and wear it: the header, the
//   profile and their own leaderboard row show it, and their XP earned and
//   place are what they were before the purchase;
// - on the Arabic pages they take it off and put it back on.
//
// Two more tests: two purchases sent at once by a learner who can afford one
// end as one purchase; and, in two database sessions, the second purchase
// waits for the first and then sees it (the database test tool runs in one
// transaction and cannot hold a second one open).
//
// How each check sees fresh data, with no sleep (plan section 6): the
// learner's own frame, XP and place are read from their own session on every
// view, and their own leaderboard row is drawn from that fresh standing, so
// nothing waits for the minute the cached list may live.
test.describe.configure({ timeout: 300_000 });

const WORK_PACKAGE = "WP-15.3";
const WIDTHS = [375, 768, 1280];
const stamp = String(Date.now());
const learnerAddress = `frames-e2e-learner-${stamp}@example.test`;
const pairAddress = `frames-e2e-pair-${stamp}@example.test`;
const LEARNER_NAME = "Hana Saleh";
const fr = words.profile.frames;
const arFr = arWords.profile.frames;

function cleanUp(): void {
  sql(`select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects o using auth.users u
  where u.email like 'frames-e2e-%' and o.bucket_id = 'avatars' and o.name like u.id::text || '/%';
delete from auth.users where email like 'frames-e2e-%';`);
}

function userId(address: string): string {
  const [[id = ""] = []] = sqlRows(`select id from auth.users where email = '${address}';`);
  return id;
}

/**
 * Completes the sample course's published lessons, 10 XP each, in the course's
 * order, skipping the first `from`.
 */
function complete(id: string, count: number, from = 0) {
  sql(`insert into public.completions (user_id, lesson_id)
select '${id}', lesson.id from public.lessons lesson
join public.courses course on course.id = lesson.course_id
join public.chapters chapter on chapter.id = lesson.chapter_id
where course.slug = 'sample-course' and lesson.status = 'published'
order by chapter.position, lesson.position
limit ${String(count)} offset ${String(from)};`);
}

function xpEarned(id: string): string {
  const [[xp = ""] = []] = sqlRows(`select xp from private.xp_totals where user_id = '${id}';`);
  return xp;
}

/** The learner's place among every listed learner, as the database counts it. */
function place(id: string): string {
  const [[at = ""] = []] = sqlRows(
    `select place from private.leaderboard_ranking where user_id = '${id}';`,
  );
  return at;
}

const main = (page: Page) => page.getByRole("main");
const banner = (page: Page) => page.getByRole("banner");
const numbers = (page: Page) => main(page).locator("dl dd");
const shop = (page: Page, heading: string) => page.getByRole("region", { name: heading });
const card = (page: Page, heading: string, name: string) =>
  shop(page, heading)
    .getByRole("listitem")
    .filter({ has: page.getByText(name, { exact: true }) });
const ownRow = (page: Page) => main(page).locator("li[aria-current=true]");
const panelStatus = (page: Page) => main(page).getByRole("status").first();

/** The section's screens at each width: no sideways scroll, axe, every button 44 px. */
async function screens(page: Page, label: string, element: Locator) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    for (const control of await element.getByRole("button").all()) {
      const box = await control.boundingBox();
      expect(box?.height ?? 0, `${label} ${String(width)}`).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0, `${label} ${String(width)}`).toBeGreaterThanOrEqual(44);
    }
    await noAxeViolations(page);
    await saveScreen(page, label, width, { workPackage: WORK_PACKAGE, element });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** A call to the Data API as the learner, with their own session. */
async function asLearner(
  page: Page,
  method: "POST" | "PATCH",
  path: string,
  body: unknown,
): Promise<{ status: number; body: string }> {
  const token = await accessToken(page);
  const response = await page.request.fetch(`${SUPABASE}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: PUBLISHABLE_KEY,
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    data: body,
  });
  return { status: response.status(), body: await response.text() };
}

test.beforeAll(() => {
  expect(PUBLISHABLE_KEY, "the local stack's publishable key, as CI's e2e job sets it").not.toBe(
    "",
  );
  cleanUp();
  // Two listed learners around the learner: one ahead with 40 XP, one behind with 10.
  sql(`insert into auth.users (id, email) values
  (gen_random_uuid(), 'frames-e2e-ahead-${stamp}@example.test'),
  (gen_random_uuid(), 'frames-e2e-behind-${stamp}@example.test');`);
  const ahead = userId(`frames-e2e-ahead-${stamp}@example.test`);
  const behind = userId(`frames-e2e-behind-${stamp}@example.test`);
  sql(`update public.profiles set on_leaderboard = true, display_name = 'Omar Farouk' where user_id = '${ahead}';
update public.profiles set on_leaderboard = true, display_name = 'Lina Haddad' where user_id = '${behind}';`);
  complete(ahead, 4);
  complete(behind, 1);
});

test.afterAll(() => {
  cleanUp();
});

test("[FR-FRM-01] [FR-FRM-02] [FR-FRM-03] [FR-FRM-04] [T-30] a learner short of XP, then buying, wearing and taking off a frame; XP earned and place stay", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await signInWithCode(page, request, learnerAddress);
  const id = userId(learnerAddress);
  expect(id).toMatch(/^[0-9a-f-]{36}$/);
  sql(`update public.profiles set display_name = '${LEARNER_NAME}', on_leaderboard = true
where user_id = '${id}';`);
  complete(id, 1);

  // A picture, made by the app from the learner's file, so every frame below
  // is drawn around a real picture.
  await page.goto("/profile");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: words.profile.changePicture }).click();
  await (await chooser).setFiles({ name: "quarters.png", mimeType: "image/png", buffer: QUARTERS });
  await page.getByRole("button", { name: words.profile.savePicture }).click();
  await expect(main(page).getByText(words.profile.pictureSaved)).toBeVisible();

  // 10 XP: every card short, no button in the shop.
  await page.reload();
  await expect(numbers(page)).toHaveText([
    t("profile.xpValue", { xp: 10 }),
    t("profile.xpValue", { xp: 10 }),
    t("profile.days", { count: 1 }),
    t("profile.days", { count: 1 }),
  ]);
  await expect(shop(page, fr.heading).getByRole("listitem")).toHaveCount(8);
  await expect(shop(page, fr.heading).getByRole("button")).toHaveCount(0);
  await expect(
    card(page, fr.heading, fr.name["ring-sky"]).getByText(
      t("profile.frames.need", { missing: 20 }),
    ),
  ).toBeVisible();
  await expect(
    card(page, fr.heading, fr.name["ring-sky"]).locator(".avatar-frame img"),
  ).toBeVisible();
  await screens(page, "shop-short-en", shop(page, fr.heading));

  // A buy sent straight to the database, as the learner: refused, nothing written.
  const forged = await asLearner(page, "POST", "rpc/buy_cosmetic", { cosmetic: "ring-sky" });
  expect(forged).toEqual({ status: 200, body: '"not_enough_xp"' });
  const inserted = await asLearner(page, "POST", "purchases", {
    user_id: id,
    cosmetic_id: "ring-sky",
    price: 1,
  });
  expect(inserted.status, inserted.body).toBeGreaterThanOrEqual(401);
  const worn = await asLearner(page, "PATCH", `profiles?user_id=eq.${id}`, { frame: "ring-sky" });
  expect(worn.status, worn.body).toBeGreaterThanOrEqual(401);
  expect(sqlRows(`select count(*) from public.purchases where user_id = '${id}';`)).toEqual([
    ["0"],
  ]);
  expect(sqlRows(`select frame is null from public.profiles where user_id = '${id}';`)).toEqual([
    ["t"],
  ]);

  // 20 XP more: 30, the price of a ring.
  complete(id, 2, 1);
  await page.goto("/leaderboard");
  await expect(ownRow(page)).toContainText(LEARNER_NAME);
  const placeBefore = place(id);
  // What is fresh on the page: the panel's sentence, whose place is the
  // learner's real one from their own standing, and their own row's XP. The
  // row's number is not checked: it counts the cached rows around it, which
  // may be up to a minute old (code review 3).
  const sentence = t.markup("leaderboard.joined", {
    name: LEARNER_NAME,
    place: Number(placeBefore),
    bdi: (chunks) => chunks,
  });
  await expect(panelStatus(page)).toHaveText(sentence);
  await expect(ownRow(page)).toContainText(t("leaderboard.xp", { xp: 30 }));
  expect(xpEarned(id)).toBe("30");

  // Buy the sky ring: asked first, then worn.
  await page.goto("/profile");
  const sky = card(page, fr.heading, fr.name["ring-sky"]);
  await sky.getByRole("button", { name: fr.buy }).click();
  const question = page.getByRole("alertdialog", {
    name: t("profile.frames.buyTitle", { frame: fr.name["ring-sky"], price: 30 }),
  });
  await expect(question).toContainText(t("profile.frames.buyBody", { left: 0 }));
  await noAxeViolations(page);
  await question.getByRole("button", { name: fr.buy }).click();
  await expect(shop(page, fr.heading).getByRole("status")).toContainText(
    t("profile.frames.bought", { frame: fr.name["ring-sky"] }),
  );
  await expect(sky.getByText(fr.wearing)).toBeVisible();
  await expect(numbers(page).nth(0)).toHaveText(t("profile.xpValue", { xp: 30 }));
  await expect(numbers(page).nth(1)).toHaveText(t("profile.xpValue", { xp: 0 }));
  // The profile's picture and the header's, without a reload.
  await expect(main(page).locator('.avatar-frame[data-size="profile"]')).toHaveAttribute(
    "data-frame",
    "ring-sky",
  );
  await expect(banner(page).locator(".avatar-frame")).toHaveAttribute("data-frame", "ring-sky");
  // Every ring card is now short of 30.
  await expect(card(page, fr.heading, fr.name["ring-mint"]).getByRole("button")).toHaveCount(0);
  await screens(page, "shop-wearing-en", shop(page, fr.heading));
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await noAxeViolations(page);
    await saveScreen(page, "header-frame-en", width, {
      workPackage: WORK_PACKAGE,
      element: banner(page),
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await screens(page, "profile-wearing-en", main(page));

  // The learner's own leaderboard row: framed, and the same place and XP.
  // Its neighbours come from the cached list, which may still hold earlier
  // runs' learners for a minute, so the captures are of the learner's own row;
  // the framed list is captured from the gallery (leaderboard-framed-rows).
  await page.goto("/leaderboard");
  await expect(main(page).getByText(words.leaderboard.ledeSpend, { exact: false })).toBeVisible();
  await expect(ownRow(page).locator(".avatar-frame")).toHaveAttribute("data-frame", "ring-sky");
  await expect(panelStatus(page)).toHaveText(sentence);
  await expect(ownRow(page)).toContainText(t("leaderboard.xp", { xp: 30 }));
  expect(place(id)).toBe(placeBefore);
  expect(xpEarned(id)).toBe("30");
  await screens(page, "leaderboard-own-row-framed-en", ownRow(page));

  // In Arabic: take it off, then put it back on.
  await page.goto("/ar/profile");
  const arSky = card(page, arFr.heading, arFr.name["ring-sky"]);
  await arSky.getByRole("button", { name: arFr.takeOff }).click();
  await expect(shop(page, arFr.heading).getByRole("status")).toContainText(arFr.tookOff);
  await expect(arSky.getByRole("button", { name: arFr.wear })).toBeVisible();
  await expect(banner(page).locator(".avatar-frame")).not.toHaveAttribute("data-frame");
  await screens(page, "shop-owned-ar", shop(page, arFr.heading));
  await arSky.getByRole("button", { name: arFr.wear }).click();
  await expect(arSky.getByText(arFr.wearing)).toBeVisible();
  await expect(banner(page).locator(".avatar-frame")).toHaveAttribute("data-frame", "ring-sky");
  await screens(page, "shop-wearing-ar", shop(page, arFr.heading));
  for (const width of [375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await noAxeViolations(page);
    await saveScreen(page, "header-frame-ar", width, {
      workPackage: WORK_PACKAGE,
      element: banner(page),
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/ar/leaderboard");
  await expect(ownRow(page).locator(".avatar-frame")).toHaveAttribute("data-frame", "ring-sky");
  await screens(page, "leaderboard-own-row-framed-ar", ownRow(page));
  await page.context().clearCookies({ name: "NEXT_LOCALE" });

  // The brief's rule: one purchase, at the catalog's price; XP earned and the
  // place are what they were before it.
  expect(
    sqlRows(`select cosmetic_id, price from public.purchases where user_id = '${id}';`),
  ).toEqual([["ring-sky", "30"]]);
  expect(xpEarned(id)).toBe("30");
  expect(place(id)).toBe(placeBefore);
});

test("[FR-FRM-04] [T-30] two purchases sent at once by a learner who can afford one end as one purchase", async ({
  page,
  request,
}) => {
  await signInWithCode(page, request, pairAddress);
  const id = userId(pairAddress);
  complete(id, 3);
  // In Arabic, before anything is bought: the four numbers, and the buy
  // dialog with the price and the XP that would be left.
  await page.goto("/ar/profile");
  const numbersPanel = main(page).locator("dl").locator("..");
  await expect(main(page).locator("dl dt").nth(1)).toHaveText(arWords.profile.xpToSpend);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, "profile-four-numbers-ar", width, {
      workPackage: WORK_PACKAGE,
      element: numbersPanel,
    });
  }
  const arSky = card(page, arFr.heading, arFr.name["ring-sky"]);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await arSky.getByRole("button", { name: arFr.buy }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText(arFr.name["ring-sky"]);
    await noAxeViolations(page);
    await saveScreen(page, "buy-dialog-ar", width, { workPackage: WORK_PACKAGE, fullPage: false });
    await dialog.getByRole("button", { name: arFr.cancel }).click();
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.context().clearCookies({ name: "NEXT_LOCALE" });
  const answers = await Promise.all(
    ["ring-sky", "ring-mint", "ring-rose", "ring-violet"].map((cosmetic) =>
      asLearner(page, "POST", "rpc/buy_cosmetic", { cosmetic }),
    ),
  );
  expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200, 200]);
  expect(answers.map((answer) => answer.body).sort()).toEqual([
    '"bought"',
    '"not_enough_xp"',
    '"not_enough_xp"',
    '"not_enough_xp"',
  ]);
  expect(
    sqlRows(`select count(*), sum(price) from public.purchases where user_id = '${id}';`),
  ).toEqual([["1", "30"]]);
  expect(xpEarned(id)).toBe("30");
});

/** A psql session in the local database, fed one line at a time. */
class Session {
  private readonly process: ChildProcessWithoutNullStreams;
  output = "";

  constructor() {
    this.process = spawn("docker", [
      "exec",
      "-i",
      "supabase_db_heap-academy",
      "psql",
      "-U",
      "postgres",
      "--no-psqlrc",
      "--quiet",
      "--tuples-only",
      "--echo-errors",
    ]);
    this.process.stdout.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.process.stderr.on("data", (chunk: Buffer) => {
      this.output += chunk.toString("utf8");
    });
    this.send("select 'backend:' || pg_backend_pid() || ':';");
  }

  send(line: string) {
    this.process.stdin.write(`${line}\n`);
  }

  async backend(): Promise<string> {
    await expect.poll(() => /backend:(\d+):/.exec(this.output)?.[1]).toBeDefined();
    return /backend:(\d+):/.exec(this.output)?.[1] ?? "";
  }

  /** Opens a transaction as the learner, as the Data API does for one call. */
  asLearner(id: string, begin = "begin;") {
    this.send(begin);
    this.send("set local role authenticated;");
    this.send(
      `select set_config('request.jwt.claims', '{"sub":"${id}","role":"authenticated"}', true) is not null;`,
    );
  }

  async close() {
    if (this.process.exitCode === null) {
      const closed = new Promise((resolve) => this.process.on("close", resolve));
      this.send("\\q");
      this.process.stdin.end();
      await closed;
    }
  }
}

test.describe("two purchases in the database", () => {
  const id = "00000000-0000-4000-8000-00000000f153";

  test.beforeAll(() => {
    sql(`delete from auth.users where id = '${id}';
insert into auth.users (id, email) values ('${id}', 'frames-e2e-sessions-${stamp}@example.test');`);
    complete(id, 3);
  });

  test.afterAll(() => {
    sql(`delete from auth.users where id = '${id}';`);
  });

  test("[FR-FRM-04] [T-30] the second purchase waits for the first, then sees it and is refused", async () => {
    const first = new Session();
    const second = new Session();
    try {
      const secondBackend = await second.backend();
      // The first purchase is made and its transaction stays open.
      first.asLearner(id);
      first.send("select 'first:' || public.buy_cosmetic('ring-sky');");
      await expect.poll(() => first.output).toContain("first:bought");

      // The second must wait for the first: both lock the learner's XP earned.
      second.asLearner(id);
      second.send("select 'second:' || public.buy_cosmetic('ring-mint');");
      await expect
        .poll(() => {
          const [[waiting = ""] = []] = sqlRows(
            `select count(*) from pg_locks where not granted and pid = ${secondBackend};`,
          );
          return waiting !== "0" || second.output.includes("second:");
        })
        .toBe(true);
      expect(second.output, "the second purchase ran without waiting for the first").not.toContain(
        "second:",
      );
      // It waits on the learner's XP earned row, the lock the purchase takes
      // first, not on anything taken after it.
      expect(
        sqlRows(`select relation::regclass::text from pg_locks
where pid = ${secondBackend} and locktype = 'tuple';`),
      ).toEqual([["private.xp_totals"]]);

      first.send("commit;");
      await expect.poll(() => second.output).toContain("second:not_enough_xp");
      second.send("commit;");
      second.send("\\echo second-committed");
      await expect.poll(() => second.output).toContain("second-committed");
    } finally {
      await first.close();
      await second.close();
    }
    expect(
      sqlRows(`select cosmetic_id, price from public.purchases where user_id = '${id}';`),
    ).toEqual([["ring-sky", "30"]]);
  });

  test("[T-30] a purchase refuses to run under an isolation level where the lock would not see the first purchase", async () => {
    const session = new Session();
    try {
      session.asLearner(id, "begin isolation level repeatable read;");
      session.send("select 'buy:' || public.buy_cosmetic('ring-mint');");
      await expect.poll(() => session.output).toContain("buy_cosmetic needs read committed");
      // No answer came back: psql echoes the failed statement, but no result.
      expect(session.output).not.toMatch(/buy:[a-z_]+/);
      session.send("rollback;");
    } finally {
      await session.close();
    }
  });
});
