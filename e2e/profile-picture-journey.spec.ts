import { type APIRequestContext, expect, type Locator, type Page, test } from "@playwright/test";
import { arT, arWords, t, words } from "./messages";
import { sql, sqlRows } from "./admin-helpers";
import { noAxeViolations, noSidewaysScroll } from "./journeys";
import { BANDS, QUARTERS } from "./picture-files";
import { saveScreen } from "./screens";
import { signInWithCode } from "./sign-in-helpers";

// WP-12.1: the profile picture (FR-PRF-02; docs/spec/12-profile-picture-plan.md
// sections 3 to 6) on the production build against the local stack (the
// `stack` project). A learner sets a picture from the profile, placing it
// with the arrow keys, replaces it, and removes it, in English and in Arabic,
// and changes their name on the Arabic profile. After every change the
// bucket holds exactly the picture the profile names, or nothing. The
// picture is served only to its owner: another learner and a visitor with no
// session get a 404, and the bucket has no public address.
//
// WebKit's canvas writes a PNG when asked for WebP. The journey removes that
// capability in the page (toBlob answers with a PNG, as WebKit does) and
// checks that the stored file is the lossless WebP the page encodes itself.
//
// The pictures are plain geometric patterns made in e2e/picture-files.ts.
test.describe.configure({ timeout: 240_000 });

const WORK_PACKAGE = "WP-12.1";
const WIDTHS = [1280, 375];
const SUPABASE = process.env["NEXT_PUBLIC_SUPABASE_URL"] ?? "http://127.0.0.1:54321";

const stamp = String(Date.now());
const address = `picture-${stamp}@example.test`;
const otherAddress = `picture-other-${stamp}@example.test`;
// The first display name is the part of the address before the at sign.
const firstName = `picture-${stamp}`;
const arabicName = "نور";

type Words = typeof words;
type Language = {
  w: Words;
  link: (name: string) => string;
};
const english: Language = {
  w: words,
  link: (name) => t("account.profileLink", { name }),
};
const arabic: Language = {
  w: arWords,
  link: (name) => arT("account.profileLink", { name }),
};

/** The `?no-webp` page stands in for WebKit: its canvas writes a PNG when asked for WebP. */
const WITHOUT_WEBP = "no-webp";

function userId(email: string): string {
  const [[id = ""] = []] = sqlRows(`select id from auth.users where email = '${email}';`);
  return id;
}

/** The objects in the user's folder of the avatars bucket, by name. */
function objects(id: string): string[] {
  return sqlRows(`select name from storage.objects
where bucket_id = 'avatars' and name like '${id}/%' order by name;`).map(([name = ""]) => name);
}

function avatarPath(id: string): string {
  const [[path = ""] = []] = sqlRows(
    `select coalesce(avatar_path, '') from public.profiles where user_id = '${id}';`,
  );
  return path;
}

const profilePicture = (page: Page, name: string) =>
  page.getByRole("main").getByRole("img", { name, exact: true });

const headerLink = (page: Page, language: Language, name: string) =>
  page.getByRole("banner").getByRole("link", { name: language.link(name), exact: true });

/** Waits until the element is an image that has loaded at 256 px. */
async function expectLoadedPicture(picture: Locator) {
  await expect
    .poll(() =>
      picture.evaluate((element) =>
        element instanceof HTMLImageElement && element.complete ? element.naturalWidth : 0,
      ),
    )
    .toBe(256);
}

/** The colour of one pixel of the canvas the picture is placed on. */
function canvasPixel(page: Page, x: number, y: number): Promise<number[]> {
  return page
    .getByRole("group", { name: words.profile.placeLabel })
    .locator("canvas")
    .evaluate(
      (canvas, { px, py }) => {
        if (!(canvas instanceof HTMLCanvasElement)) return [];
        const context = canvas.getContext("2d");
        return context === null ? [] : [...context.getImageData(px, py, 1, 1).data];
      },
      { px: x, py: y },
    );
}

/** The colour of one pixel of the picture the server serves, decoded by the browser. */
function servedPixel(page: Page, x: number, y: number): Promise<number[]> {
  return page.evaluate(
    async ({ px, py }) => {
      // Not from the browser's cache, which keeps an earlier picture at this address.
      const response = await fetch("/api/avatar", { cache: "no-store" });
      const bitmap = await createImageBitmap(await response.blob());
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (context === null) return [];
      context.drawImage(bitmap, 0, 0);
      return [...context.getImageData(px, py, 1, 1).data];
    },
    { px: x, py: y },
  );
}

/** The served picture: status, type, cache rule and the first bytes. */
async function served(request: APIRequestContext, path = "/api/avatar") {
  const response = await request.get(path);
  const body = await response.body();
  return {
    status: response.status(),
    type: response.headers()["content-type"],
    cache: response.headers()["cache-control"],
    riff: body.subarray(0, 4).toString("latin1"),
    webp: body.subarray(8, 12).toString("latin1"),
    chunk: body.subarray(12, 16).toString("latin1"),
  };
}

async function choosePicture(page: Page, w: Words, file: Buffer, name: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: w.profile.changePicture }).click();
  await (await chooser).setFiles({ name, mimeType: "image/png", buffer: file });
  // Change picture has gone: focus is on the circle, which takes the arrows.
  await expect(page.getByRole("group", { name: w.profile.placeLabel })).toBeFocused();
}

/**
 * The state's screens: only `element`, at each width, back at 1280 after. At
 * each width the page scrolls no sideways and axe finds nothing.
 */
async function stateScreens(page: Page, label: string, element: Locator) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, label, width, { workPackage: WORK_PACKAGE, element });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

/** Saves the placed picture and waits for the page to show the stored one. */
async function savePicture(page: Page, w: Words, name: string) {
  await page.getByRole("button", { name: w.profile.savePicture }).click();
  await expect(page.getByRole("main").getByText(w.profile.pictureSaved)).toBeVisible();
  await expect(page.getByRole("button", { name: w.profile.changePicture })).toBeFocused();
  const picture = profilePicture(page, name);
  await expect(picture).toHaveAttribute("src", /\/api\/avatar\?v=[0-9a-f]{32}$/);
  await expectLoadedPicture(picture);
  await refreshed(page);
}

/**
 * A saved or removed picture refreshes the page, which renders its metadata
 * again. Axe waits for the title to be back, so it never reads the page while
 * the title is being replaced.
 */
async function refreshed(page: Page) {
  await expect(page).toHaveTitle(/\S/);
}

async function screens(page: Page, label: string) {
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, `profile-${label}`, width, { workPackage: WORK_PACKAGE });
    await saveScreen(page, `header-${label}`, width, {
      workPackage: WORK_PACKAGE,
      element: page.getByRole("banner"),
    });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
}

test.afterAll(() => {
  // Only if the journey stopped before removing the pictures: the bucket's
  // rows have no foreign key to the user, so they go first.
  for (const email of [address, otherAddress]) {
    const id = userId(email);
    if (id === "") continue;
    sql(`select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'avatars' and name like '${id}/%';`);
  }
  sql(`delete from auth.users where email in ('${address}', '${otherAddress}');`);
});

test("[FR-PRF-02] [T-14] a learner sets, replaces and removes their picture, and only they can see it", async ({
  page,
  browser,
  request,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  // WebKit's canvas, for the pages whose address asks for it.
  await page.addInitScript((flag) => {
    if (!new URL(location.href).searchParams.has(flag)) return;
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      toBlob.call(this, callback, "image/png");
    };
  }, WITHOUT_WEBP);
  await signInWithCode(page, request, address);
  const id = userId(address);
  expect(id).toMatch(/^[0-9a-f-]{36}$/);

  // No picture yet: the initial, on the profile and in the header, and no file.
  await page.goto("/profile");
  const initial = profilePicture(page, firstName);
  await expect(initial).toHaveText("P");
  await expect(headerLink(page, english, firstName)).toBeVisible();
  await expect(headerLink(page, english, firstName).locator("img")).toHaveCount(0);
  expect((await served(page.request)).status).toBe(404);
  await noAxeViolations(page);
  await screens(page, "initial-en");

  // Set: the square is moved with the arrow keys before it is saved. The
  // centred square of the wide picture starts in the orange quarter at this
  // pixel and ends in the blue one.
  await choosePicture(page, words, QUARTERS, "quarters.png");
  await noAxeViolations(page);
  const [red = 0, , blue = 0] = await canvasPixel(page, 100, 10);
  expect(red).toBeGreaterThan(blue);
  for (let press = 0; press < 10; press += 1) await page.keyboard.press("ArrowLeft");
  const [movedRed = 0, , movedBlue = 0] = await canvasPixel(page, 100, 10);
  expect(movedBlue).toBeGreaterThan(movedRed);
  await savePicture(page, words, firstName);
  await noAxeViolations(page);

  const first = avatarPath(id);
  expect(first).toMatch(new RegExp(`^${id}/[0-9a-f]{32}\\.webp$`));
  expect(objects(id)).toEqual([first]);
  // What was placed is what is stored.
  const [savedRed = 0, , savedBlue = 0] = await servedPixel(page, 100, 10);
  expect(savedBlue).toBeGreaterThan(savedRed);
  const picture = await served(page.request);
  expect(picture).toMatchObject({
    status: 200,
    type: "image/webp",
    cache: "private, max-age=3600",
    riff: "RIFF",
    webp: "WEBP",
  });
  expect(picture.chunk).toMatch(/^VP8[ LX]$/);
  // The header shows the same picture beside the name.
  await page.reload();
  const headerPicture = headerLink(page, english, firstName).locator("img");
  await expect(headerPicture).toHaveAttribute(
    "src",
    new RegExp(`/api/avatar\\?v=${first.slice(-37, -5)}$`),
  );
  await expectLoadedPicture(headerPicture);
  await screens(page, "picture-en");

  // Replace: the new picture is stored and the old one deleted.
  await choosePicture(page, words, BANDS, "bands.png");
  await savePicture(page, words, firstName);
  const second = avatarPath(id);
  expect(second).not.toBe(first);
  expect(objects(id)).toEqual([second]);

  // Replace where the canvas cannot write WebP: the page encodes it.
  await page.goto(`/profile?${WITHOUT_WEBP}`);
  await choosePicture(page, words, QUARTERS, "quarters.png");
  await savePicture(page, words, firstName);
  const third = avatarPath(id);
  expect(third).not.toBe(second);
  expect(objects(id)).toEqual([third]);
  expect((await served(page.request)).chunk).toBe("VP8L");
  // The page's own lossless encoding decodes to what was placed: the centred
  // square starts in the orange quarter at this pixel.
  const [fallbackRed = 0, , fallbackBlue = 0] = await servedPixel(page, 100, 10);
  expect(fallbackRed).toBeGreaterThan(fallbackBlue);

  // Only the owner: another learner and a visitor with no session get a 404,
  // and the bucket has no public address.
  const thirdAddress = `/api/avatar?v=${third.slice(-37, -5)}`;
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signInWithCode(other, request, otherAddress);
  expect((await served(other.request, thirdAddress)).status).toBe(404);
  expect((await served(other.request)).status).toBe(404);
  await otherContext.close();
  const visitor = await served(request, thirdAddress);
  expect(visitor.status).toBe(404);
  expect(visitor.cache).toBe("private, no-store");
  const publicAddress = await request.get(`${SUPABASE}/storage/v1/object/public/avatars/${third}`);
  expect(publicAddress.status()).not.toBe(200);
  const withoutSession = await request.get(`${SUPABASE}/storage/v1/object/avatars/${third}`);
  expect(withoutSession.status()).not.toBe(200);

  // In Arabic: change the name, then replace and remove the picture.
  await page.goto("/ar/profile");
  await page.getByRole("button", { name: arWords.profile.changeName }).click();
  await page.getByRole("textbox", { name: arWords.profile.nameLabel }).fill(arabicName);
  await page.getByRole("button", { name: arWords.profile.saveName }).click();
  await expect(page.getByRole("button", { name: arWords.profile.changeName })).toBeVisible();
  await expect(headerLink(page, arabic, arabicName)).toBeVisible();
  await expectLoadedPicture(headerLink(page, arabic, arabicName).locator("img"));
  await expectLoadedPicture(profilePicture(page, arabicName));
  await noAxeViolations(page);

  await choosePicture(page, arWords, BANDS, "bands.png");
  await noAxeViolations(page);
  await stateScreens(page, "picture-placing-ar", page.getByRole("main"));
  await savePicture(page, arWords, arabicName);
  const fourth = avatarPath(id);
  expect(objects(id)).toEqual([fourth]);
  await noAxeViolations(page);
  await stateScreens(page, "picture-saved-ar", page.getByRole("main"));
  await page.reload();
  await expectLoadedPicture(headerLink(page, arabic, arabicName).locator("img"));
  await screens(page, "picture-ar");

  await page.getByRole("button", { name: arWords.profile.removePicture }).click();
  const dialog = page.getByRole("alertdialog", { name: arWords.profile.removeTitle });
  await expect(dialog.getByText(arWords.profile.removeBody)).toBeVisible();
  await noAxeViolations(page);
  await stateScreens(page, "picture-remove-dialog-ar", dialog);
  await dialog.getByRole("button", { name: arWords.profile.removePicture }).click();
  await expect(page.getByRole("main").getByText(arWords.profile.pictureRemoved)).toBeVisible();
  await expect(page.getByRole("button", { name: arWords.profile.changePicture })).toBeFocused();
  await expect(profilePicture(page, arabicName)).toHaveText("ن");
  await expect(page.getByRole("button", { name: arWords.profile.removePicture })).toHaveCount(0);
  await refreshed(page);
  await noAxeViolations(page);
  await stateScreens(page, "picture-removed-ar", page.getByRole("main"));
  expect(objects(id)).toEqual([]);
  expect(avatarPath(id)).toBe("");
  expect((await served(page.request)).status).toBe(404);
  expect((await served(page.request, `/api/avatar?v=${fourth.slice(-37, -5)}`)).status).toBe(404);
  await page.reload();
  await expect(headerLink(page, arabic, arabicName).locator("img")).toHaveCount(0);
  await screens(page, "initial-ar");

  // In English: set it once more, and remove it. The bare address now opens
  // the Arabic profile, the language last chosen.
  await page.goto("/en/profile");
  await choosePicture(page, words, QUARTERS, "quarters.png");
  await savePicture(page, words, arabicName);
  expect(objects(id)).toEqual([avatarPath(id)]);
  await page.getByRole("button", { name: words.profile.removePicture }).click();
  const englishDialog = page.getByRole("alertdialog", { name: words.profile.removeTitle });
  await noAxeViolations(page);
  await englishDialog.getByRole("button", { name: words.profile.removePicture }).click();
  await expect(page.getByRole("main").getByText(words.profile.pictureRemoved)).toBeVisible();
  await expect(profilePicture(page, arabicName)).toHaveText("ن");
  expect(objects(id)).toEqual([]);
  expect(avatarPath(id)).toBe("");
});
