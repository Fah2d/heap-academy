import { expect, type Page, test } from "@playwright/test";
import { focused, tab } from "./keyboard";
import { noAxeViolations, noSidewaysScroll, READY_MS } from "./journeys";
import { arT, arWords, t, words } from "./messages";
import { saveScreen } from "./screens";

// WP-13.2 (docs/spec/13-lesson-declutter-plan.md section 2): the work pane of
// the seeded sample course, in English and Arabic, at 1280, 768 and 375 px.
// In the idle state the work column holds one bordered button, Run; Run and
// Stop are one button, which keeps focus when it changes; the shortcuts are
// in tooltips; the output area is collapsed until the first run on wide
// screens; the line about saved code leaves at the first edit; the selected
// tab is not amber; and the lesson route has no footer while the course page
// keeps it. Axe and the sideways check on every state; each is saved for
// review. Runs in the `stack` project.
test.describe.configure({ timeout: 240_000 });

const WORK_PACKAGE = "WP-13.2";
const WIDTHS = [1280, 768, 375] as const;
const COURSE = "/learn/sample-course";

const LANGUAGES = [
  { code: "en", prefix: "", w: words, tr: t },
  { code: "ar", prefix: "/ar", w: arWords, tr: arT },
] as const;

type Language = (typeof LANGUAGES)[number];

const python = (page: Page) => page.locator("[data-python]");
const root = (page: Page) => page.locator("[data-workspace]");
const editor = (page: Page) => page.locator(".cm-content");
const button = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });
const output = (page: Page, { w }: Language) =>
  page.getByRole("region", { name: w.workspace.output });

async function atRest(page: Page) {
  await expect(python(page)).toHaveAttribute("data-python", "ready", { timeout: READY_MS });
}

async function write(page: Page, code: string) {
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(code);
}

/** Waits for the layout of the width: the phone's views below 768 px, the panes from it. */
async function resize(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  await page.waitForFunction(
    (wantPhone) =>
      document.querySelector("[data-workspace]")?.hasAttribute("data-phone") === wantPhone,
    width < 768,
  );
}

/**
 * Saves the state at each width, with axe and the sideways check at each.
 * `beforePhone` shows the view that holds the state below 768 px.
 */
async function screens(
  page: Page,
  name: string,
  {
    beforePhone,
    phoneLayout = true,
  }: { beforePhone?: () => Promise<void>; phoneLayout?: boolean } = {},
) {
  // The pointer leaves the last control it pressed, so no hover tooltip
  // covers the capture.
  await page.mouse.move(0, 0);
  for (const width of WIDTHS) {
    if (phoneLayout) await resize(page, width);
    else await page.setViewportSize({ width, height: 900 });
    if (width < 768 && beforePhone !== undefined) await beforePhone();
    await noSidewaysScroll(page);
    await noAxeViolations(page);
    await saveScreen(page, name, width, { workPackage: WORK_PACKAGE, fullPage: width < 768 });
  }
  if (phoneLayout) await resize(page, 1280);
  else await page.setViewportSize({ width: 1280, height: 900 });
}

/** The phone's view tab of that name. */
const view = (page: Page, { w }: Language, name: string) =>
  page.getByRole("tablist", { name: w.workspace.views }).getByRole("tab", { name });

/**
 * The names of the visible buttons in the workspace that draw a border or a
 * fill (docs/spec/13-lesson-declutter-plan.md section 0: Run only).
 */
function edgedButtons(page: Page) {
  return page.evaluate(() => {
    const clear = (color: string) => color === "transparent" || /rgba\(.*,\s*0\)$/.test(color);
    return [...document.querySelectorAll<HTMLElement>("[data-workspace] button")]
      .filter((element) => element.checkVisibility() && element.closest("[inert]") === null)
      .filter((element) => {
        const style = getComputedStyle(element);
        const border = style.borderTopWidth !== "0px" && !clear(style.borderTopColor);
        return border || !clear(style.backgroundColor);
      })
      .map((element) => (element.getAttribute("aria-label") ?? element.textContent ?? "").trim());
  });
}

/** The height of a region's box. */
async function height(page: Page, name: string) {
  const box = await page.getByRole("region", { name, exact: true }).boundingBox();
  return box?.height ?? 0;
}

for (const language of LANGUAGES) {
  const { code, prefix, w, tr } = language;
  const lesson = `${prefix}${COURSE}/print-a-message`;

  test(`[FR-WSP-12] [FR-SYS-03] the idle work pane, its tooltips, the collapsed output, and no footer (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(lesson);
    await atRest(page);

    // The lesson workspace has no footer (section 2.7).
    await expect(page.getByRole("contentinfo")).toHaveCount(0);

    // One bordered button in the idle state: Run (section 0). Reset is an
    // icon with its name, and Check is the one filled, primary button.
    expect(await edgedButtons(page)).toEqual([w.workspace.run, w.workspace.check]);
    const run = button(page, w.workspace.run);
    await expect(run).toHaveCSS("border-top-style", "solid");
    await expect(button(page, w.workspace.check)).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    const reset = page.getByRole("button", { name: w.workspace.reset });
    await expect(reset).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
    await expect(reset).toHaveText("");
    await expect(page.getByRole("button", { name: w.workspace.stop })).toHaveCount(0);
    // No keys printed in the buttons; the keys are for assistive technology.
    await expect(root(page).locator("kbd")).toHaveCount(0);
    await expect(run).toHaveText(w.workspace.run);
    await expect(run).toHaveAttribute("aria-keyshortcuts", /Enter/);

    // The editor has no line of its own: its gutter draws none (section 2.1).
    await expect(page.locator(".cm-gutters")).toHaveCSS(
      "border-inline-end-color",
      "rgba(0, 0, 0, 0)",
    );

    // The editor's bar shows its label.
    await expect(page.getByRole("heading", { level: 2, name: w.workspace.work })).toBeVisible();

    // The selected tab is marked in --text-2, not amber (section 2.6).
    const consoleTab = output(page, language).getByRole("tab", { name: w.workspace.console });
    await expect(consoleTab).toHaveCSS("border-bottom-color", "rgb(201, 206, 214)");

    // Collapsed: the output area is only its tabs and one line (section 2.5).
    await expect(root(page)).toHaveAttribute("data-output", "collapsed");
    const collapsed = await height(page, w.workspace.output);
    expect(collapsed).toBeLessThan(160);

    await screens(page, `workspace-idle-${code}`);

    // The keyboard reaches Reset, the editor, Run and Check, and the tabs, in
    // that order; Run's tooltip names its keys, left to right.
    await reset.focus();
    await expect(page.getByRole("tooltip")).toHaveText(w.workspace.reset);
    await noAxeViolations(page);
    await saveScreen(page, `workspace-tooltip-reset-${code}`, 1280, {
      workPackage: WORK_PACKAGE,
      fullPage: false,
    });
    await tab(page);
    expect((await focused(page)).inEditor).toBe(true);
    await page.keyboard.press("Escape");
    await tab(page);
    await expect(run).toBeFocused();
    // The keys of the system the browser runs on, as the workspace reads them.
    const keys = (await page.evaluate(() =>
      /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent),
    ))
      ? "apple"
      : "other";
    const tip = page.getByRole("tooltip");
    await expect(tip).toHaveText(tr("workspace.shortcut", { keys, shift: "no" }));
    await expect(tip.locator('[dir="ltr"]')).toHaveCount(1);
    await noAxeViolations(page);
    await saveScreen(page, `workspace-tooltip-run-${code}`, 1280, {
      workPackage: WORK_PACKAGE,
      fullPage: false,
    });
    await tab(page);
    await expect(button(page, w.workspace.check)).toBeFocused();
    await expect(page.getByRole("tooltip")).toHaveText(
      tr("workspace.shortcut", { keys, shift: "yes" }),
    );
    await saveScreen(page, `workspace-tooltip-check-${code}`, 1280, {
      workPackage: WORK_PACKAGE,
      fullPage: false,
    });
    await page.keyboard.press("Escape");
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    await expect(button(page, w.workspace.check)).toBeFocused();
    await tab(page);
    await expect(consoleTab).toBeFocused();

    // The Tests tab before a check lists every test case as not run, and expands the area.
    await output(page, language).getByRole("tab", { name: w.workspace.tests }).click();
    await expect(root(page)).toHaveAttribute("data-output", "expanded");
    await expect(page.locator('li[data-test-status="not_run"]')).toHaveCount(1);
    await screens(page, `workspace-tests-before-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
        await page
          .getByRole("region", { name: w.workspace.output })
          .getByRole("tab", { name: w.workspace.tests })
          .click();
      },
    });

    // A new visit starts collapsed; the first Run expands the area for good.
    await page.reload();
    await atRest(page);
    await expect(root(page)).toHaveAttribute("data-output", "collapsed");
    const editorBefore = await height(page, w.workspace.work);
    await write(page, 'print("Good morning!")\n');
    await button(page, w.workspace.run).click();
    await expect(page.getByTestId("console-output")).toHaveText("Good morning!\n");
    await expect(root(page)).toHaveAttribute("data-output", "expanded");
    expect(await height(page, w.workspace.output)).toBeGreaterThan(collapsed + 100);
    expect(await height(page, w.workspace.work)).toBeLessThan(editorBefore);
    await screens(page, `workspace-after-run-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
      },
    });

    // A runtime error, its words in the output, with Python's message as
    // standard error.
    await write(page, "print(1 / 0)\n");
    await button(page, w.workspace.run).click();
    await expect(
      page.getByRole("heading", { name: tr("workspace.errorHeading.runtimeLine", { line: 1 }) }),
    ).toBeVisible();
    await screens(page, `workspace-runtime-error-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
      },
    });

    // A failed check, its first failure open.
    await write(page, 'print("I am learning")\n');
    await button(page, w.workspace.check).click();
    await expect(page.locator("[data-summary]")).toHaveText(
      tr("workspace.summary", { passed: 0, total: 1 }),
    );
    await expect(output(page, language).locator("button[aria-expanded]").first()).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await screens(page, `workspace-check-failed-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
      },
    });

    // The failure's details on wide screens: the expected and actual output
    // blocks stand off the pane (design review M1).
    for (const width of [1280, 768] as const) {
      await resize(page, width);
      const actual = output(page, language).getByRole("group", { name: w.workspace.actual });
      await actual.scrollIntoViewIfNeeded();
      await expect(actual).toBeInViewport({ ratio: 1 });
      await noAxeViolations(page);
      await saveScreen(page, `workspace-check-failed-details-${code}`, width, {
        workPackage: WORK_PACKAGE,
        fullPage: false,
      });
    }
    await resize(page, 1280);

    // A pass: the next lesson is the completion block's action, and Check turns secondary.
    await write(page, 'print("I am learning Python.")\n');
    await button(page, w.workspace.check).click();
    await expect(page.locator("[data-completion]")).toBeVisible();
    await expect(
      output(page, language).getByRole("link", { name: new RegExp(`^${w.workspace.next}: `) }),
    ).toHaveAttribute("href", `${prefix}${COURSE}/print-several-lines`);
    await expect(button(page, w.workspace.check)).toHaveCSS("border-top-style", "solid");
    await screens(page, `workspace-passed-next-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
      },
    });
  });

  test(`[FR-WSP-07] [NFR-A11Y-03] Run turns into Stop while a program runs, and focus stays on it (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(`${prefix}${COURSE}/say-hello-by-name`);
    await atRest(page);
    // A lesson with no hints: no hint control.
    await expect(page.getByRole("button", { name: w.workspace.showHint })).toHaveCount(0);
    await screens(page, `workspace-no-hints-${code}`);

    // A program waiting for input counts as running: the button shows Stop.
    // Focus moves to the input line, as it does when focus was in the
    // workspace (docs/spec/03-experience.md section 6.3).
    await write(page, 'name = input("What is your name? ")\nprint("Hello, " + name + "!")\n');
    await button(page, w.workspace.run).click();
    const stop = page.getByRole("button", { name: w.workspace.stop, exact: true });
    await expect(stop).toBeEnabled();
    await expect(page.getByLabel("What is your name?")).toBeFocused();
    await expect(page.getByRole("button", { name: new RegExp(`^${w.workspace.run}`) })).toHaveCount(
      0,
    );
    await expect(stop).not.toHaveAttribute("aria-keyshortcuts");
    await screens(page, `workspace-running-stop-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewOutput).click();
        await expect(stop).toBeVisible();
      },
    });
    await stop.click();
    await atRest(page);
    await expect(page.getByRole("button", { name: w.workspace.stop })).toHaveCount(0);

    // From the keyboard, on a runaway loop: the one button turns into Stop
    // and back into Run under the focus.
    await write(page, "while True:\n    pass\n");
    await page.keyboard.press("Escape");
    await tab(page);
    const run = button(page, w.workspace.run);
    await expect(run).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(stop).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: tr("workspace.errorHeading.stopped") }),
    ).toBeVisible();
    await atRest(page);
    await expect(run).toBeFocused();
    await expect(run).toHaveAttribute("aria-keyshortcuts", /Enter/);

    // The phone's bar holds the same one button.
    await resize(page, 375);
    await view(page, language, w.workspace.viewCode).click();
    await write(page, "while True:\n    pass\n");
    const phoneRun = button(page, w.workspace.run);
    await phoneRun.click();
    await expect(stop).toBeVisible();
    await expect(page.getByRole("button", { name: new RegExp(`^${w.workspace.run}`) })).toHaveCount(
      0,
    );
    await stop.click();
    await atRest(page);
    await expect(phoneRun).toBeVisible();
    await resize(page, 1280);
  });

  test(`[FR-PRG-01] the line about saved code shows in the editor's bar and leaves at the first edit (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto(lesson);
    await atRest(page);
    await write(page, 'print("kept")\n');
    // Saved when typing pauses (400 ms). The reload waits until the device has it.
    await expect
      .poll(() =>
        page.evaluate(
          (key) =>
            new Promise<unknown>((resolve, reject) => {
              const open = indexedDB.open("heap-academy");
              open.onerror = () => {
                reject(open.error ?? new Error("IndexedDB open failed"));
              };
              open.onsuccess = () => {
                const database = open.result;
                const read = database.transaction("code").objectStore("code").get(key);
                read.onsuccess = () => {
                  database.close();
                  resolve(read.result);
                };
                read.onerror = () => {
                  database.close();
                  reject(read.error ?? new Error("IndexedDB read failed"));
                };
              };
            }),
          "sample-course/print-a-message",
        ),
      )
      .toBe('print("kept")\n');
    await page.reload();
    await atRest(page);
    const line = page.getByRole("status").filter({ hasText: w.workspace.restored });
    await expect(line).toBeVisible();
    // In the editor's bar, on the label's row.
    const label = await page
      .getByRole("heading", { level: 2, name: w.workspace.work })
      .boundingBox();
    const lineBox = await line.boundingBox();
    expect(Math.abs((label?.y ?? 0) - (lineBox?.y ?? 0))).toBeLessThan(12);
    await screens(page, `workspace-restored-${code}`, {
      beforePhone: async () => {
        await view(page, language, w.workspace.viewCode).click();
      },
    });
    // At 320 px the line wraps inside its own room and Reset stays at the end
    // of the label's row; the page and the phone's bar stay within the width
    // (NFR-A11Y-05).
    await resize(page, 320);
    await view(page, language, w.workspace.viewCode).click();
    await expect(line).toBeVisible();
    const resetBox = await page.getByRole("button", { name: w.workspace.reset }).boundingBox();
    const labelBox = await page
      .getByRole("heading", { level: 2, name: w.workspace.work })
      .boundingBox();
    expect(Math.abs((resetBox?.y ?? 0) - (labelBox?.y ?? 0))).toBeLessThan(24);
    await noSidewaysScroll(page);
    await expect(button(page, w.workspace.check)).toBeInViewport({ ratio: 1 });
    await noAxeViolations(page);
    await saveScreen(page, `workspace-restored-${code}`, 320, {
      workPackage: WORK_PACKAGE,
      fullPage: true,
    });
    await resize(page, 1280);
    await editor(page).click();
    await page.keyboard.press("End");
    await page.keyboard.type("#");
    await expect(page.getByText(w.workspace.restored)).toHaveCount(0);
  });

  test(`[FR-WSP-17] [FR-SYS-02] Python loading, Python failed with Retry, and a browser that cannot run Python (${code})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    // Python's files are held, as on a slow connection.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.context().route("**/_runtime/pyodide/**", async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto(lesson);
    await expect(python(page)).toHaveAttribute("data-python", /idle|loading/);
    await expect(page.getByText(w.workspace.starting).first()).toBeVisible();
    await screens(page, `workspace-loading-${code}`);
    release();
    await atRest(page);
    await page.context().unroute("**/_runtime/pyodide/**");

    await page.context().route("**/_runtime/pyodide/**", (route) => route.abort());
    await page.reload();
    await expect(python(page)).toHaveAttribute("data-python", "failed", { timeout: READY_MS });
    await expect(page.getByRole("button", { name: w.workspace.retry })).toBeVisible();
    await screens(page, `workspace-load-failed-${code}`);
    await page.context().unroute("**/_runtime/pyodide/**");

    await page.addInitScript(() => {
      Reflect.deleteProperty(window, "Worker");
    });
    await page.reload();
    await expect(page.getByText(w.workspace.unsupportedTitle)).toBeVisible();
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await screens(page, `workspace-unsupported-${code}`, { phoneLayout: false });
  });

  test(`[FR-SYS-03] the lesson route has no footer at any width; the course page and a missing lesson keep it (${code})`, async ({
    page,
  }) => {
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(lesson);
      await expect(page.getByRole("main")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toHaveCount(0);
    }
    await page.goto(`${prefix}/courses/sample-course`);
    await expect(page.getByRole("contentinfo")).toBeVisible();
    const missing = await page.goto(`${prefix}${COURSE}/no-such-lesson`);
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole("contentinfo")).toBeVisible();
    // A move inside the app from a lesson brings the footer back.
    await page.goto(lesson);
    await expect(page.getByRole("contentinfo")).toHaveCount(0);
    await page
      .getByRole("navigation", { name: w.workspace.breadcrumbLabel })
      .getByRole("link")
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`${prefix}/courses/sample-course$`));
    await expect(page.getByRole("contentinfo")).toBeVisible();
  });
}
