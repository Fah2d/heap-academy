import { createHash } from "node:crypto";
import {
  type APIRequestContext,
  type Browser,
  expect,
  type Locator,
  type Page,
  test,
} from "@playwright/test";
import { leaderboardAdmin } from "../src/messages/admin";
import { leaderboardGallery } from "../src/messages/gallery";
import { signInAsAdmin, sql, sqlRows } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll } from "./journeys";
import { arT, arWords, t, words } from "./messages";
import { QUARTERS } from "./picture-files";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";

// WP-15.2: the leaderboard page (docs/spec/15-leaderboard-and-frames-plan.md
// sections 2 and 8) on the production build against the local stack (the
// `stack` project). Fifty-one learners are seeded as listed, each with a picture,
// and one with a picture who never joined. Then:
//
// - the owner removes a seeded learner from the dashboard, and a guest sees
//   the list without them, in both languages, with the sign-in prompt; the
//   pictures of a listed learner answer with the public headers and no
//   cookie, and the removed learner's and the never-joined learner's 404;
// - a learner sets a picture, joins (the dialog shows their name and
//   picture), has no XP yet, earns XP and sees their own row at once;
// - the owner allows the removed learner again, and a second, signed-out
//   browser sees the learner and loads their picture; the page's transfer
//   size with fifty pictures is measured;
// - the learner leaves, their own row is gone at once, and their picture's
//   address answers 404 on a fresh request;
// - the learner gets not-found at the dashboard; the owner removes them and
//   they see the removed panel.
//
// How each check sees fresh data, with no sleep (plan section 6): the list is
// cached for a minute, and the owner's removal or allowing again expires it
// at once (ADR-0036), so the guest's reads come right after one of those. The
// learner's own join, leave and place are read from their own session on
// every view. A picture of a learner who left or was removed answers 404
// even from the cached list, because Storage's policy reads "listed" from
// the database.
test.describe.configure({ timeout: 300_000 });

const WORK_PACKAGE = "WP-15.2";
const WIDTHS = [375, 768, 1280];
const HEADER_WIDTHS = [320, 375, 1280];
const SUPABASE = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? "http://127.0.0.1:54321";
const SECRET = process.env["SUPABASE_SECRET_KEY"] ?? "";

const stamp = String(Date.now());
// One more than the list shows, so a learner with the least XP is listed
// below the 50 even while the owner has removed one of them.
const SEEDED = 51;
const learnerAddress = `board-e2e-learner-${stamp}@example.test`;
const adminAddress = `board-e2e-admin-${stamp}@example.test`;
const lateAddress = `board-e2e-late-${stamp}@example.test`;
const LEARNER_NAME = "Sara Haddad";
const REMOVED_NAME = "Rami Haddad";
const lb = words.leaderboard;
const arLb = arWords.leaderboard;

/**
 * The seeded learners' names: the first is the one the owner removes, and
 * three are 40 characters long, in Arabic, Latin and both
 * (plan section 2.3).
 */
const NAMES = [
  REMOVED_NAME,
  ...leaderboardGallery.longNames,
  ...Array.from({ length: SEEDED - 1 - leaderboardGallery.longNames.length }, (_, index) => {
    const first = ["Omar", "Lina", "Yusuf", "Maya", "Karim", "نورة", "Adam", "هدى", "Zaid", "رنا"];
    return `${first[index % first.length] ?? "Omar"} ${String(index + 5)}`;
  }),
];

type Seeded = { id: string; name: string; picture: string };

/** The seeded learners and the never-joined one, read back from the database. */
let seeded: Seeded[] = [];
let neverJoined: Seeded = { id: "", name: "", picture: "" };

const list = (page: Page) => page.getByRole("list", { name: lb.listLabel });
const arList = (page: Page) => page.getByRole("list", { name: arLb.listLabel });
const main = (page: Page) => page.getByRole("main");
const panelStatus = (page: Page) => main(page).getByRole("status").first();

/** A measured value for the pull request, in the report and on the console. */
function note(type: string, description: string) {
  test.info().annotations.push({ type, description });
  process.stdout.write(`${type}: ${description}\n`);
}

/** A picture's object name: the path without the folder and the extension (/api/avatar's `v`). */
const objectName = (path: string) => path.slice(path.lastIndexOf("/") + 1, -".webp".length);

/** A listed picture's public key: the first 128 bits of SHA-256 of its path (src/content/picture-key.ts). */
const key = (path: string) => createHash("sha256").update(path).digest("hex").slice(0, 32);

function cleanUp(): void {
  sql(`select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects o using auth.users u
  where u.email like 'board-e2e-%' and o.bucket_id = 'avatars' and o.name like u.id::text || '/%';
delete from auth.users where email like 'board-e2e-%';`);
}

/**
 * Pictures as a learner's browser makes them: a 256 by 256 canvas written as
 * WebP at the app's quality, each in its own colours, with diagonal bands and a
 * little grain.
 */
async function makePictures(page: Page, count: number): Promise<Buffer[]> {
  const encoded = await page.evaluate(async (total) => {
    const pictures: string[] = [];
    for (let index = 0; index < total; index += 1) {
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      const context = canvas.getContext("2d");
      if (context === null) throw new Error("no canvas");
      context.fillStyle = `hsl(${String((index * 47) % 360)} 45% 40%)`;
      context.fillRect(0, 0, 256, 256);
      // Abstract bands, not a figure: test pictures stand for no one.
      context.fillStyle = `hsl(${String((index * 47 + 120) % 360)} 50% 65%)`;
      for (let band = -256; band < 512; band += 64) {
        context.beginPath();
        context.moveTo(band, 0);
        context.lineTo(band + 32, 0);
        context.lineTo(band + 32 + 256, 256);
        context.lineTo(band + 256, 256);
        context.closePath();
        context.fill();
      }
      const image = context.getImageData(0, 0, 256, 256);
      let seed = index + 1;
      for (let at = 0; at < image.data.length; at += 4) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        const grain = (seed % 25) - 12;
        for (let channel = 0; channel < 3; channel += 1) {
          image.data[at + channel] = Math.max(
            0,
            Math.min(255, (image.data[at + channel] ?? 0) + grain),
          );
        }
      }
      context.putImageData(image, 0, 0);
      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob(resolve, "image/webp", 0.85);
      });
      if (blob === null) throw new Error("no WebP");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      pictures.push(btoa(binary));
    }
    return pictures;
  }, count);
  return encoded.map((text) => Buffer.from(text, "base64"));
}

function randomName(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** Stores a picture in the learner's folder, as the bucket's owner, and points the profile at it. */
async function storePicture(
  request: APIRequestContext,
  id: string,
  bytes: Buffer,
): Promise<string> {
  const path = `${id}/${randomName()}.webp`;
  const response = await request.post(`${SUPABASE}/storage/v1/object/avatars/${path}`, {
    headers: { apikey: SECRET, Authorization: `Bearer ${SECRET}`, "Content-Type": "image/webp" },
    data: bytes,
  });
  expect(response.status(), await response.text()).toBe(200);
  sql(`update public.profiles set avatar_path = '${path}' where user_id = '${id}';`);
  return path;
}

/** The learner's ID, by address. */
function userId(address: string): string {
  const [[id = ""] = []] = sqlRows(`select id from auth.users where email = '${address}';`);
  return id;
}

/** The answer to a picture's address, from a context with no cache. */
async function picture(request: APIRequestContext, name: string) {
  const response = await request.get(`/api/leaderboard/picture/${name}`);
  const body = await response.body();
  return {
    status: response.status(),
    type: response.headers()["content-type"],
    sniff: response.headers()["x-content-type-options"],
    cache: response.headers()["cache-control"],
    cookie: response.headers()["set-cookie"] ?? null,
    riff: body.subarray(0, 4).toString("latin1"),
    webp: body.subarray(8, 12).toString("latin1"),
  };
}

const PUBLIC_PICTURE = {
  status: 200,
  type: "image/webp",
  sniff: "nosniff",
  cache: "public, max-age=3600, s-maxage=3600",
  cookie: null,
  riff: "RIFF",
  webp: "WEBP",
};

const NO_PICTURE = { status: 404, cache: "no-store", sniff: "nosniff", cookie: null };

/** The state's screens at each width: whole page, no sideways scroll, axe. */
async function screens(page: Page, label: string, element?: Locator) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, label, width, {
      workPackage: WORK_PACKAGE,
      ...(element !== undefined && { element }),
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** A dialog's screens at each width. */
async function dialogScreens(page: Page, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noAxeViolations(page);
    await saveScreen(page, label, width, { workPackage: WORK_PACKAGE, fullPage: false });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/**
 * The header at 320, 375 and 1280 px (plan section 2.2): no sideways scroll,
 * every link and button at least 44 by 44 px, Leaderboard the current page.
 */
async function headerScreens(
  page: Page,
  label: string,
  leaderboardLink: string,
  languageSwitch = label.endsWith("-ar")
    ? arWords.shell.languageSwitch
    : words.shell.languageSwitch,
) {
  const banner = page.getByRole("banner");
  for (const width of HEADER_WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    for (const control of await banner.locator("a, button").all()) {
      if (!(await control.isVisible())) continue;
      const box = await control.boundingBox();
      const name = (await control.textContent()) ?? "";
      expect(box?.height ?? 0, `${label} ${String(width)} ${name}`).toBeGreaterThanOrEqual(44);
      expect(box?.width ?? 0, `${label} ${String(width)} ${name}`).toBeGreaterThanOrEqual(44);
    }
    await expect(banner.getByRole("link", { name: leaderboardLink })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Below 640 px, two rows by design: the wordmark and the account control
    // share the first, the site's pages and the language switch the second.
    if (width < 640) {
      const top = async (locator: Locator) => Math.round((await locator.boundingBox())?.y ?? -1);
      const wordmark = await top(banner.getByRole("link").first());
      const account = await top(banner.getByRole("navigation").last());
      const pages = await top(banner.getByRole("navigation").first());
      const language = await top(banner.getByRole("link", { name: languageSwitch }));
      if (label === "header-learner-ar" && width === 320) {
        // The one exception, for the owner to accept (decision 5): the
        // Arabic Sign out is too wide to share 288 px with the wordmark.
        expect(account, `${label} ${String(width)}: account on a row of its own`).toBeGreaterThan(
          wordmark,
        );
        expect(pages, `${label} ${String(width)}: pages last`).toBeGreaterThan(account);
      } else {
        expect(account, `${label} ${String(width)}: account on the first row`).toBe(wordmark);
        expect(pages, `${label} ${String(width)}: pages on the second row`).toBeGreaterThan(
          wordmark,
        );
        expect(language, `${label} ${String(width)}: language beside the pages`).toBe(pages);
      }
    }
    await noAxeViolations(page);
    await saveScreen(page, label, width, { workPackage: WORK_PACKAGE, element: banner });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** The learner's own row, marked for them. */
const ownRow = (page: Page) => list(page).locator("[aria-current=true]");

async function adminRemoves(admin: Page, name: string) {
  await admin.goto("/admin/learners");
  await admin
    .getByRole("button", { name: leaderboardAdmin.removeLabel(name), exact: true })
    .click();
  const question = admin.getByRole("alertdialog", { name: leaderboardAdmin.removeTitle(name) });
  await question.getByRole("button", { name: leaderboardAdmin.remove }).click();
  await expect(admin.getByText(leaderboardAdmin.removedDone(name))).toBeVisible();
}

async function adminAllows(admin: Page, name: string) {
  await admin.goto("/admin/learners");
  await admin.getByRole("button", { name: leaderboardAdmin.allowLabel(name), exact: true }).click();
  await expect(admin.getByText(leaderboardAdmin.allowedDone(name))).toBeVisible();
}

async function freshPage(browser: Browser): Promise<Page> {
  const context = await browser.newContext();
  return context.newPage();
}

test.beforeAll(async ({ browser, request }) => {
  expect(SECRET, "the local stack's secret key, as CI's e2e job sets it").not.toBe("");
  cleanUp();
  sql(`insert into auth.users (id, email)
  select gen_random_uuid(), format('board-e2e-%s-${stamp}@example.test', n)
  from generate_series(1, ${String(SEEDED + 1)}) as n;`);
  const rows = sqlRows(`select id, (regexp_match(email, '^board-e2e-(\\d+)-'))[1]::int as n
from auth.users where email like 'board-e2e-%-${stamp}@example.test' order by n;`);
  expect(rows).toHaveLength(SEEDED + 1);
  const page = await freshPage(browser);
  const pictures = await makePictures(page, SEEDED + 1);
  await page.context().close();
  const all: Seeded[] = [];
  for (const [index, [id = ""]] of rows.entries()) {
    const name = index < SEEDED ? (NAMES[index] ?? "") : "Never Joined";
    sql(`update public.profiles set display_name = '${name}', on_leaderboard = ${String(index < SEEDED)}
where user_id = '${id}';`);
    all.push({
      id,
      name,
      picture: await storePicture(request, id, pictures[index] ?? Buffer.alloc(0)),
    });
  }
  // XP from the sample course's published lessons, 10 each: the first
  // thirteen four lessons, then three, two and one. The never-joined learner
  // has XP too, so only the join keeps them off.
  sql(`insert into public.completions (user_id, lesson_id)
select u.id, l.id
from (
  select id, (regexp_match(email, '^board-e2e-(\\d+)-'))[1]::int as n
  from auth.users where email like 'board-e2e-%-${stamp}@example.test'
) u
cross join lateral (
  select lesson.id from public.lessons lesson
  join public.courses course on course.id = lesson.course_id
  where course.slug = 'sample-course' and lesson.status = 'published'
  order by lesson.position
  limit greatest(1, 4 - (u.n - 1) / 13)
) l;`);
  seeded = all.slice(0, SEEDED);
  neverJoined = all[SEEDED] ?? neverJoined;
});

test.afterAll(() => {
  cleanUp();
});

test("[FR-LDB-01] [FR-LDB-02] [FR-LDB-04] [FR-LDB-05] [T-26] guests, a learner who joins and leaves, and the owner's removal", async ({
  browser,
  page,
  request,
}) => {
  const removed = seeded[0];
  const listed = seeded[1];
  if (removed === undefined || listed === undefined) throw new Error("no seeded learners");

  // The owner removes a seeded learner, which expires the cached list.
  const admin = await freshPage(browser);
  await admin.setViewportSize({ width: 1280, height: 900 });
  await signInAsAdmin(admin, request, adminAddress);
  await admin.goto("/admin/learners");
  const board = admin.getByRole("region", { name: leaderboardAdmin.heading });
  await expect(
    admin
      .getByRole("table", { name: leaderboardAdmin.listedCaption })
      .getByText(removed.name, { exact: true }),
  ).toBeVisible();
  await adminRemoves(admin, removed.name);
  const removedTable = admin.getByRole("table", { name: leaderboardAdmin.removedCaption });
  await expect(removedTable.getByText(removed.name, { exact: true })).toBeVisible();
  // A removed learner shows the initial only.
  await expect(
    removedTable.getByRole("row", { name: new RegExp(removed.name) }).locator("img"),
  ).toHaveCount(0);
  // Read again once the removal has expired the cached list: every listed
  // learner whose picture the public address serves shows it here too.
  await admin.reload();
  const listedTable = admin.getByRole("table", { name: leaderboardAdmin.listedCaption });
  await expect(listedTable.getByText(seeded[1]?.name ?? "", { exact: true })).toBeVisible();
  for (const image of await listedTable.locator("img").all()) await image.scrollIntoViewIfNeeded();
  // Loaded, not just drawn: a picture that fails turns into the initial later.
  await expect
    .poll(() =>
      listedTable
        .locator("img")
        .evaluateAll(
          (images) =>
            images.filter(
              (image) =>
                image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0,
            ).length,
        ),
    )
    .toBeGreaterThanOrEqual(SEEDED - 2);
  await noAxeViolations(admin);
  await saveScreen(admin, "admin-leaderboard-live", 1280, {
    workPackage: WORK_PACKAGE,
    element: board,
  });

  // A guest, in English: the seeded list without the removed learner, and
  // the sign-in prompt that comes back here.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/leaderboard");
  await expect(page).toHaveTitle(new RegExp(`^${lb.title}`));
  await expect(list(page).getByText(listed.name, { exact: true })).toBeVisible();
  await expect(list(page).getByText(removed.name, { exact: true })).toHaveCount(0);
  expect(await list(page).getByRole("listitem").count()).toBeLessThanOrEqual(50);
  await expect(panelStatus(page)).toHaveText(lb.guest);
  await expect(main(page).getByRole("link", { name: words.account.signIn })).toHaveAttribute(
    "href",
    "/sign-in?returnTo=%2Fleaderboard",
  );
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[property="og:title"]')).toHaveCount(0);
  await screens(page, "guest-en");
  await headerScreens(page, "header-guest-en", words.shell.leaderboardLink);

  // The same in Arabic.
  await page.goto("/ar/leaderboard");
  await expect(arList(page).getByText(listed.name, { exact: true })).toBeVisible();
  await expect(panelStatus(page)).toHaveText(arLb.guest);
  await expect(main(page).getByRole("link", { name: arWords.account.signIn })).toHaveAttribute(
    "href",
    "/ar/sign-in?returnTo=%2Far%2Fleaderboard",
  );
  await screens(page, "guest-ar");
  await headerScreens(page, "header-guest-ar", arWords.shell.leaderboardLink);
  await page.context().clearCookies({ name: "NEXT_LOCALE" });

  // Pictures: a listed learner's with the public headers and no cookie; the
  // removed learner's, the never-joined learner's, and anything that is not
  // an object's name, 404 kept nowhere.
  const guestRequest = page.context().request;
  const listedRow = list(page)
    .getByRole("listitem")
    .filter({ has: page.getByText(listed.name, { exact: true }) });
  await page.goto("/leaderboard");
  await expect(listedRow.locator("img")).toHaveAttribute(
    "src",
    new RegExp(`/api/leaderboard/picture/${key(listed.picture)}$`),
  );
  expect(await picture(guestRequest, key(listed.picture))).toEqual(PUBLIC_PICTURE);
  expect(await picture(guestRequest, key(removed.picture))).toMatchObject(NO_PICTURE);
  expect(await picture(guestRequest, key(neverJoined.picture))).toMatchObject(NO_PICTURE);
  // Neither a user ID nor an object name opens a picture, nor a query string.
  expect(await picture(guestRequest, listed.id)).toMatchObject(NO_PICTURE);
  expect(await picture(guestRequest, objectName(listed.picture))).toMatchObject(NO_PICTURE);
  expect(await picture(guestRequest, `${key(listed.picture)}?r=1`)).toMatchObject(NO_PICTURE);
  // Nor another spelling of the same key: each would be a new entry in the host's cache.
  expect(
    await picture(
      guestRequest,
      `%${key(listed.picture).charCodeAt(0).toString(16)}${key(listed.picture).slice(1)}`,
    ),
  ).toMatchObject(NO_PICTURE);
  expect((await picture(guestRequest, key(listed.picture))).status).toBe(200);
  // The headers, printed for the pull request's evidence.
  const shown = await guestRequest.get(`/api/leaderboard/picture/${key(listed.picture)}`);
  note(
    "picture answer",
    ` ${String(shown.status())} ${JSON.stringify(
      Object.fromEntries(
        Object.entries(shown.headers()).filter(([name]) =>
          ["content-type", "cache-control", "x-content-type-options", "set-cookie"].includes(name),
        ),
      ),
    )}`,
  );

  // A learner: a picture from the profile, then the leaderboard.
  const learner = await freshPage(browser);
  await learner.setViewportSize({ width: 1280, height: 900 });
  await signInWithCode(learner, request, learnerAddress);
  const learnerId = userId(learnerAddress);
  sql(
    `update public.profiles set display_name = '${LEARNER_NAME}' where user_id = '${learnerId}';`,
  );
  await learner.goto("/profile");
  const chooser = learner.waitForEvent("filechooser");
  await learner.getByRole("button", { name: words.profile.changePicture }).click();
  await (await chooser).setFiles({ name: "quarters.png", mimeType: "image/png", buffer: QUARTERS });
  await learner.getByRole("button", { name: words.profile.savePicture }).click();
  await expect(learner.getByRole("main").getByText(words.profile.pictureSaved)).toBeVisible();
  const [[learnerPicture = ""] = []] = sqlRows(
    `select avatar_path from public.profiles where user_id = '${learnerId}';`,
  );
  expect(learnerPicture).toMatch(/\.webp$/);
  // Not listed yet: the picture is not public.
  expect(await picture(guestRequest, key(learnerPicture))).toMatchObject(NO_PICTURE);

  await learner.goto("/leaderboard");
  // The panel's live region is there, empty and displayed, before the join.
  expect(
    await panelStatus(learner).evaluate((element) => getComputedStyle(element).display),
  ).not.toBe("none");
  // The picture and name, beside the panel's live region.
  await expect(main(learner).getByText(LEARNER_NAME, { exact: true })).toBeVisible();
  await expect(panelStatus(learner).getByText(LEARNER_NAME, { exact: true })).toHaveCount(0);
  await expect(main(learner).locator('img[src*="/api/avatar"]').first()).toHaveAttribute(
    "src",
    new RegExp(`/api/avatar\\?v=${objectName(learnerPicture)}$`),
  );
  await screens(learner, "learner-not-joined-en");
  await headerScreens(learner, "header-learner-en", words.shell.leaderboardLink);

  // The join dialog, in Arabic first, then cancelled.
  await learner.goto("/ar/leaderboard");
  await screens(learner, "learner-not-joined-ar");
  await headerScreens(learner, "header-learner-ar", arWords.shell.leaderboardLink);
  await learner.getByRole("button", { name: arLb.join.action }).click();
  const arDialog = learner.getByRole("alertdialog", { name: arLb.join.title });
  await expect(arDialog.getByText(LEARNER_NAME, { exact: true })).toBeVisible();
  await expect(arDialog.getByRole("link", { name: arLb.join.edit })).toHaveAttribute(
    "href",
    "/ar/profile",
  );
  await dialogScreens(learner, "join-dialog-ar");
  await arDialog.getByRole("button", { name: arLb.cancel }).click();
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });

  // Joining, in English: the dialog shows the name and the picture as
  // everyone will see them.
  await learner.goto("/leaderboard");
  await learner.getByRole("button", { name: lb.join.action }).click();
  const dialog = learner.getByRole("alertdialog", { name: lb.join.title });
  await expect(dialog).toContainText(lb.join.body);
  await expect(dialog.getByText(LEARNER_NAME, { exact: true })).toBeVisible();
  await expect(dialog.locator("img")).toHaveAttribute(
    "src",
    new RegExp(`/api/avatar\\?v=${objectName(learnerPicture)}$`),
  );
  await expect(dialog.getByRole("link", { name: lb.join.edit })).toHaveAttribute(
    "href",
    "/profile",
  );
  await dialogScreens(learner, "join-dialog-en");
  await dialog.getByRole("button", { name: lb.join.action }).click();
  // No XP yet: joined, and not on the list.
  await expect(panelStatus(learner)).toHaveText(lb.join.needXp);
  await expect(ownRow(learner)).toHaveCount(0);
  await screens(learner, "learner-joined-no-xp-en");
  await learner.goto("/ar/leaderboard");
  await expect(panelStatus(learner)).toHaveText(arLb.join.needXp);
  await screens(learner, "learner-joined-no-xp-ar");
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });

  // One lesson's XP: listed below the 50, under "Your place", with the real
  // place, at once, from the learner's own session.
  const completeLessons = (count: number) =>
    sql(`insert into public.completions (user_id, lesson_id)
select '${learnerId}', lesson.id from public.lessons lesson
join public.courses course on course.id = lesson.course_id
where course.slug = 'sample-course' and lesson.status = 'published'
order by lesson.position limit ${String(count)}
on conflict do nothing;`);
  completeLessons(1);
  await learner.goto("/leaderboard");
  const ownList = learner.getByRole("list", { name: lb.yourPlace });
  await expect(learner.getByRole("heading", { level: 2, name: lb.yourPlace })).toBeVisible();
  await expect(ownList.locator("[aria-current=true]")).toContainText(LEARNER_NAME);
  const [[below = ""] = []] = sqlRows(
    `select place from private.leaderboard_ranking where user_id = '${learnerId}';`,
  );
  expect(Number(below)).toBeGreaterThan(50);
  await expect(ownRow(learner)).toHaveCount(0);
  await screens(learner, "learner-below-en");
  await learner.goto("/ar/leaderboard");
  await expect(learner.getByRole("heading", { level: 2, name: arLb.yourPlace })).toBeVisible();
  await screens(learner, "learner-below-ar");
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });

  // All four lessons' XP: the learner's own row in the list, at once.
  completeLessons(4);
  await learner.goto("/leaderboard");
  await expect(ownRow(learner)).toContainText(LEARNER_NAME);
  await expect(ownRow(learner)).toContainText(lb.you);
  await expect(ownRow(learner).locator("img")).toHaveAttribute(
    "src",
    new RegExp(`/api/avatar\\?v=${objectName(learnerPicture)}$`),
  );
  const [[place = ""] = []] = sqlRows(
    `select place from public.leaderboard() l where l.user_id = '${learnerId}';`,
  );
  await expect(panelStatus(learner)).toHaveText(
    t.markup("leaderboard.joined", {
      name: LEARNER_NAME,
      place: Number(place),
      bdi: (chunks) => chunks,
    }),
  );
  await screens(learner, "learner-listed-en");
  await learner.goto("/ar/leaderboard");
  await expect(arList(learner).locator("[aria-current=true]")).toContainText(arLb.you);
  await expect(panelStatus(learner)).toHaveText(
    arT.markup("leaderboard.joined", {
      name: LEARNER_NAME,
      place: Number(place),
      bdi: (chunks) => chunks,
    }),
  );
  await screens(learner, "learner-listed-ar");
  // The profile's line, in both languages (plan section 2.6).
  await learner.goto("/ar/profile");
  const arLine = main(learner).getByRole("link", { name: "لوحة المتصدرين", exact: true });
  await expect(arLine).toHaveAttribute("href", "/ar/leaderboard");
  await screens(learner, "profile-listed-ar");
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });
  await learner.goto("/profile");
  const line = main(learner).getByRole("link", { name: "leaderboard", exact: true });
  await expect(line).toHaveAttribute("href", "/leaderboard");
  await expect(main(learner).getByText(/^Your name and picture show on the/)).toBeVisible();
  await screens(learner, "profile-listed-en");

  // A name the leaderboard cannot show (a character that reorders text,
  // written through the database as a client could): joined, with XP, and
  // told why they are not listed, in both languages.
  sql(
    `update public.profiles set display_name = E'Sara\\u200FHaddad' where user_id = '${learnerId}';`,
  );
  await learner.goto("/leaderboard");
  await expect(panelStatus(learner)).toContainText(lb.nameHidden.split("<link>")[0] ?? "");
  await expect(ownRow(learner)).toHaveCount(0);
  await screens(learner, "learner-name-hidden-en");
  await learner.goto("/ar/leaderboard");
  await expect(panelStatus(learner)).toContainText(arLb.nameHidden.split("<link>")[0] ?? "");
  await screens(learner, "learner-name-hidden-ar");
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });
  sql(
    `update public.profiles set display_name = '${LEARNER_NAME}' where user_id = '${learnerId}';`,
  );

  // The owner allows the removed learner again, which expires the cache: a
  // second, signed-out browser sees both, and loads the learner's picture.
  await adminAllows(admin, removed.name);
  const second = await freshPage(browser);
  await second.setViewportSize({ width: 1280, height: 900 });
  await second.goto("/leaderboard");
  await expect(list(second).getByText(LEARNER_NAME, { exact: true })).toBeVisible();
  await expect(list(second).getByText(removed.name, { exact: true })).toBeVisible();
  await expect(
    list(second).getByRole("listitem").filter({ hasText: LEARNER_NAME }).locator("img"),
  ).toHaveAttribute("src", new RegExp(`/api/leaderboard/picture/${key(learnerPicture)}$`));
  expect(await picture(second.context().request, key(learnerPicture))).toEqual(PUBLIC_PICTURE);
  // With the learner's own session cookie too: no session work, no cookie.
  expect(await picture(learner.context().request, key(learnerPicture))).toEqual(PUBLIC_PICTURE);

  // The page's transfer size with fifty pictures (plan section 2.5), in a
  // new browser context each time, so nothing is cached: once the page and
  // the pictures it asks for at first have arrived, and after scrolling to
  // the end, when every picture has loaded.
  await expect(list(second).getByRole("listitem")).toHaveCount(50);
  await second.context().close();
  for (const width of [1280, 375]) {
    const measured = await freshPage(browser);
    await measured.setViewportSize({ width, height: 900 });
    await measured.goto("/leaderboard");
    await measured.waitForLoadState("networkidle");
    const sizes = () =>
      measured.evaluate(() => {
        const entries = [
          ...performance.getEntriesByType("navigation"),
          ...performance.getEntriesByType("resource"),
        ] as PerformanceResourceTiming[];
        // Answered pictures only: a 404 shows the initial.
        const pictures = entries.filter(
          (entry) =>
            entry.name.includes("/api/leaderboard/picture/") && entry.responseStatus === 200,
        );
        const sum = (items: PerformanceResourceTiming[]) =>
          items.reduce((total, entry) => total + entry.transferSize, 0);
        return { totalBytes: sum(entries), pictures: pictures.length, pictureBytes: sum(pictures) };
      });
    const first = await sizes();
    for (const image of await list(measured).locator("img").all()) {
      await image.scrollIntoViewIfNeeded();
    }
    await expect
      .poll(() =>
        list(measured)
          .locator("img")
          .evaluateAll((images) =>
            images.every((image) => image instanceof HTMLImageElement && image.complete),
          ),
      )
      .toBe(true);
    const all = await sizes();
    note(`transfer at ${String(width)} px, on load`, JSON.stringify(first));
    note(`transfer at ${String(width)} px, scrolled to the end`, JSON.stringify(all));
    // Every row with a picture: other journeys running beside this one may
    // list a learner whose picture is not in Storage, who shows the initial.
    expect(all.pictures).toBe(await list(measured).locator("img").count());
    expect(all.pictures).toBeGreaterThanOrEqual(49);
    await measured.context().close();
  }

  // Leaving: the dialog, then the learner's own row is gone at once, and
  // their picture's address answers 404 on a fresh request.
  // In Arabic; the English dialog and result are the gallery's.
  await learner.goto("/ar/leaderboard");
  await learner.getByRole("button", { name: arLb.leave.action }).click();
  const leave = learner.getByRole("alertdialog", { name: arLb.leave.title });
  await expect(leave).toContainText(arLb.leave.body);
  await dialogScreens(learner, "leave-dialog-ar");
  await leave.getByRole("button", { name: arLb.leave.action }).click();
  await expect(main(learner).getByText(arLb.leave.done)).toBeVisible();
  await expect(learner.getByRole("button", { name: arLb.join.action })).toBeVisible();
  await expect(arList(learner).locator("[aria-current=true]")).toHaveCount(0);
  await expect(arList(learner).getByText(LEARNER_NAME, { exact: true })).toHaveCount(0);
  await screens(learner, "learner-left-ar");
  await learner.context().clearCookies({ name: "NEXT_LOCALE" });
  const fresh = await browser.newContext();
  expect(await picture(fresh.request, key(learnerPicture))).toMatchObject(NO_PICTURE);
  await fresh.close();

  // A learner gets not-found at the dashboard's Learners page.
  const notFound = await learner.goto("/admin/learners");
  expect(notFound?.status()).toBe(404);

  // Removed by the owner: the learner joins again, the owner removes them,
  // and they see why, with no join, though they are still joined.
  await learner.goto("/leaderboard");
  await learner.getByRole("button", { name: lb.join.action }).click();
  await learner
    .getByRole("alertdialog", { name: lb.join.title })
    .getByRole("button", { name: lb.join.action })
    .click();
  await expect(ownRow(learner)).toContainText(LEARNER_NAME);
  await adminRemoves(admin, LEARNER_NAME);
  await learner.goto("/leaderboard");
  await expect(panelStatus(learner)).toContainText(lb.blocked.split("<ltr>")[0] ?? "");
  await expect(main(learner).getByRole("button")).toHaveCount(0);
  await screens(learner, "learner-removed-en");
  await learner.goto("/ar/leaderboard");
  await expect(panelStatus(learner)).toContainText(arLb.blocked.split("<ltr>")[0] ?? "");
  await screens(learner, "learner-removed-ar");

  // A sign-in that ended while the page was open: the join says so and
  // offers a way back, in Arabic. A second learner, who has not joined.
  const late = await freshPage(browser);
  await late.setViewportSize({ width: 1280, height: 900 });
  await signInWithCode(late, request, lateAddress);
  await late.goto("/ar/leaderboard");
  await late.context().clearCookies();
  await late.getByRole("button", { name: arLb.join.action }).click();
  await late
    .getByRole("alertdialog", { name: arLb.join.title })
    .getByRole("button", { name: arLb.join.action })
    .click();
  const ended = main(late).getByRole("alert");
  await expect(ended).toContainText(arLb.signedOut);
  await expect(ended.getByRole("link", { name: arWords.account.signIn })).toHaveAttribute(
    "href",
    "/ar/sign-in?returnTo=%2Far%2Fleaderboard",
  );
  await screens(late, "join-signed-out-ar");

  await late.context().close();
  await admin.context().close();
  await learner.context().close();
});
