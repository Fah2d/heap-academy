import { expect, test, type Page } from "@playwright/test";
import { TYPING_INTERVAL_MS } from "../src/features/workspace/client/hero-typing";
import { HOME_PROGRAM } from "../src/features/workspace/components/home-program";
import { t, words, workspaceT } from "./messages";
import { learnerErrorHeading } from "../src/messages/workspace";
import { SOURCE_LIMIT } from "../src/runtime/protocol";
import { noAxeViolations } from "./journeys";
import { saveScreen } from "./screens";

// WP-7.5, FR-LND-01: the home page's live editor runs its program in the
// production runtime, on the production build. Python is not fetched when the
// page opens: since WP-10.2 the program is typed in once the editor is in view
// and runs when the typing ends, which fetches Python; a Run or an edit before
// then fetches it too. The editor's code arrives after the page's load event
// (NFR-PERF-01). Every state of the editor, with axe and
// a screen at 375, 768 and 1280 px. Runs in the `stack` project: the home page
// reads the courses.
test.describe.configure({ timeout: 120_000 });

const WORK_PACKAGE = "WP-7.5";
const READY_MS = 60_000;
const WIDTHS = [375, 768, 1280] as const;
// A class name only CodeMirror's own code holds (e2e/page-weight-journey.spec.ts).
const EDITOR_MARKER = "cm-editor";

const section = (page: Page) => page.locator("[data-home-editor]");
const editor = (page: Page) => section(page).locator(".cm-content");
const consoleOutput = (page: Page) => section(page).getByTestId("console-output");
const runButton = (page: Page) =>
  section(page).getByRole("button", { name: new RegExp(`^${words.workspace.run}`) });

/** Records every request for the Python runtime's files. */
function runtimeRequests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname.startsWith("/_runtime/")) seen.push(request.url());
  });
  return seen;
}

/** Python's files wait until `release` is called, so a state on the way is seen. */
async function holdPython(page: Page): Promise<() => void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/_runtime/**", async (route) => {
    await held;
    await route.continue();
  });
  return release;
}

async function write(page: Page, code: string) {
  await editor(page).click();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.press("Delete");
  await page.keyboard.insertText(code);
}

async function shot(page: Page, name: string, width: number) {
  await noAxeViolations(page);
  await saveScreen(page, name, width, { workPackage: WORK_PACKAGE });
}

for (const width of WIDTHS) {
  test.describe(`at ${String(width)} px`, () => {
    test.use({ viewport: { width, height: 900 } });

    test(`[FR-LND-01] the program is typed into the real editor once in view, then runs; Python is fetched only when the typing ends`, async ({
      page,
    }) => {
      // When each request for Python's files starts, and when the typing
      // ended, both on this process's clock.
      const fetchedAt: number[] = [];
      page.on("request", (request) => {
        if (new URL(request.url()).pathname.startsWith("/_runtime/")) fetchedAt.push(Date.now());
      });
      let typingEndedAt = Number.POSITIVE_INFINITY;
      await page.exposeBinding("heroTypingEnded", () => {
        typingEndedAt = Math.min(typingEndedAt, Date.now());
      });
      await page.addInitScript(() => {
        new MutationObserver((mutations) => {
          for (const mutation of mutations) {
            const target = mutation.target as Element;
            if (mutation.oldValue !== null && !target.hasAttribute("data-typing")) {
              void (
                window as unknown as { heroTypingEnded: () => Promise<void> }
              ).heroTypingEnded();
            }
          }
        }).observe(document, {
          subtree: true,
          attributes: true,
          attributeFilter: ["data-typing"],
          attributeOldValue: true,
        });
      });
      await page.goto("/");
      await section(page).scrollIntoViewIfNeeded();
      await expect(section(page).locator("[data-typing]")).toBeAttached();
      // Part of the way through, the editor holds the start of the program.
      await expect(editor(page)).not.toHaveText("");
      const typed = (await editor(page).innerText()).replaceAll("\n", "");
      const whole = HOME_PROGRAM.replaceAll("\n", "");
      expect(typed.length).toBeLessThan(whole.length);
      expect(whole.startsWith(typed)).toBe(true);

      await expect(section(page).locator("[data-typing]")).toHaveCount(0, { timeout: 30_000 });
      await expect(editor(page)).toHaveText(HOME_PROGRAM.split("\n").join(""));
      await expect(consoleOutput(page)).toHaveText("Hello, Sara!\nS\na\nr\na\nDone.\n", {
        timeout: READY_MS,
      });
      expect(fetchedAt.length).toBeGreaterThan(0);
      expect(Number.isFinite(typingEndedAt)).toBe(true);
      expect(Math.min(...fetchedAt)).toBeGreaterThanOrEqual(typingEndedAt);
      await expect(runButton(page)).toBeEnabled();
      await shot(page, "home-editor", width);
    });

    test(`[FR-LND-01] a click in the editor stops the typing, leaves the whole program editable, and runs nothing`, async ({
      page,
    }) => {
      const requests = runtimeRequests(page);
      await page.goto("/");
      await section(page).scrollIntoViewIfNeeded();
      await expect(section(page).locator("[data-typing]")).toBeAttached();
      await editor(page).click();
      await expect(section(page).locator("[data-typing]")).toHaveCount(0);
      await expect(editor(page)).toHaveText(HOME_PROGRAM.split("\n").join(""));
      // Nothing ran: the console is not there until a run.
      await expect(consoleOutput(page)).toHaveCount(0);
      expect(requests).toEqual([]);
      await page.keyboard.press("ControlOrMeta+End");
      await page.keyboard.insertText("\nprint(1)");
      await expect(editor(page)).toContainText("print(1)");
    });

    test(`[FR-LND-01] the typing plays once per page load: back on the home page, the program is there at once`, async ({
      page,
    }) => {
      await page.goto("/");
      await section(page).scrollIntoViewIfNeeded();
      await expect(section(page).locator("[data-typing]")).toBeAttached();
      await editor(page).click();
      await page
        .getByRole("navigation", { name: words.shell.mainNavigation })
        .getByRole("link", { name: words.catalog.common.coursesLink })
        .click();
      await expect(page).toHaveURL(/\/courses$/);
      await page.getByRole("link", { name: words.shell.productName }).click();
      await expect(page).toHaveURL(/127\.0\.0\.1:\d+\/$/);
      await section(page).scrollIntoViewIfNeeded();
      await expect(editor(page)).toHaveText(HOME_PROGRAM.split("\n").join(""));
      await expect(section(page).locator("[data-typing]")).toHaveCount(0);
    });

    test.describe("with reduced motion", () => {
      test.use({ reducedMotion: "reduce" });

      test(`[FR-LND-01] [NFR-A11Y-08] the program appears at once, with no caret, and runs`, async ({
        page,
      }) => {
        await page.goto("/");
        await section(page).scrollIntoViewIfNeeded();
        await expect(consoleOutput(page)).toHaveText("Hello, Sara!\nS\na\nr\na\nDone.\n", {
          timeout: READY_MS,
        });
        await expect(editor(page)).toHaveText(HOME_PROGRAM.split("\n").join(""));
        await expect(section(page).locator("[data-typing]")).toHaveCount(0);
      });
    });

    test(`[FR-LND-01] [FR-WSP-17] Run starts Python, keeps the press, and prints the output`, async ({
      page,
    }) => {
      const requests = runtimeRequests(page);
      const release = await holdPython(page);
      await page.goto("/");
      await expect(editor(page)).toBeVisible();
      await runButton(page).click();
      await expect(runButton(page)).toHaveText(new RegExp(words.workspace.runPending));
      await expect(section(page).locator('[data-python="loading"]')).toBeVisible();
      await shot(page, "home-editor-starting", width);
      release();

      await expect(consoleOutput(page)).toHaveText("Hello, Sara!\nS\na\nr\na\nDone.\n", {
        timeout: READY_MS,
      });
      expect(requests.length).toBeGreaterThan(0);
      await shot(page, "home-editor-ran", width);
    });

    test(`[FR-LND-01] [FR-WSP-23] an edited program's error reads as in a lesson, with what it means`, async ({
      page,
    }) => {
      await page.goto("/");
      await write(page, 'print("Mine")\nprint(10 / 0)\n');
      await runButton(page).click();
      await expect(consoleOutput(page)).toContainText("Mine", { timeout: READY_MS });
      await expect(
        section(page).getByRole("heading", {
          name: learnerErrorHeading(workspaceT, "runtime", {
            line: 2,
            timeLimitSeconds: 0,
            outputLimit: 0,
          }),
        }),
      ).toBeVisible();
      await expect(
        section(page).getByText(words.workspace.pythonErrors.ZeroDivisionError),
      ).toBeVisible();
      await shot(page, "home-editor-error", width);
    });

    test(`[FR-LND-01] [FR-WSP-08] a program that asks for input waits for the answer`, async ({
      page,
    }) => {
      await page.goto("/");
      await write(page, 'name = input("Your name? ")\nprint("Hi, " + name)\n');
      await runButton(page).click();
      // The input line is labelled by the program's own prompt (section 6.3).
      const answer = section(page).getByRole("textbox", { name: "Your name?" });
      await expect(answer).toBeVisible({ timeout: READY_MS });
      await shot(page, "home-editor-input", width);
      await answer.fill("Omar");
      await answer.press("Enter");
      await expect(consoleOutput(page)).toContainText("Hi, Omar");
    });

    test(`[FR-LND-01] [FR-WSP-04] a program too large to run is refused with the reason`, async ({
      page,
    }) => {
      await page.goto("/");
      await write(page, `# ${"x".repeat(SOURCE_LIMIT)}\n`);
      await runButton(page).click();
      await expect(
        section(page).getByText(t("workspace.tooLarge.source", { limit: SOURCE_LIMIT })),
      ).toBeVisible();
      await shot(page, "home-editor-too-large", width);
    });

    test(`[FR-LND-01] [FR-WSP-17] Python that cannot start says so, and Retry is offered`, async ({
      page,
    }) => {
      await page.route("**/_runtime/**", (route) => route.abort());
      await page.goto("/");
      await expect(editor(page)).toBeVisible();
      await runButton(page).click();
      await expect(section(page).getByText(words.workspace.failed).first()).toBeVisible({
        timeout: READY_MS,
      });
      await expect(
        section(page).getByRole("button", { name: words.workspace.retry }),
      ).toBeVisible();
      await shot(page, "home-editor-failed", width);
    });

    test(`[FR-LND-01] [FR-SYS-02] a browser that cannot run Python sees why, with no Run`, async ({
      page,
    }) => {
      // The capability is removed in the page, never faked by user agent.
      await page.addInitScript(() => {
        Reflect.deleteProperty(window, "Worker");
      });
      // The page's clock, so the whole typing time can pass without waiting.
      await page.clock.install();
      const requests = runtimeRequests(page);
      await page.goto("/");
      const notice = page.getByText(words.workspace.unsupportedTitle);
      await expect(notice).toBeVisible();
      // In view and past the time the typing would take: nothing types and
      // nothing runs on its own, so Python is never asked for.
      await notice.scrollIntoViewIfNeeded();
      await page.clock.runFor(HOME_PROGRAM.length * TYPING_INTERVAL_MS + 1000);
      await page.waitForLoadState("networkidle");
      expect(requests).toEqual([]);
      await expect(
        page.getByRole("button", { name: new RegExp(`^${words.workspace.run}`) }),
      ).toHaveCount(0);
      await shot(page, "home-editor-unsupported", width);
    });

    test(`[FR-LND-01] when the editor's code cannot be fetched, the program and Run stay`, async ({
      page,
    }) => {
      // Every script is fetched as usual, except the one that holds CodeMirror.
      await page.route("**/_next/static/**/*.js", async (route) => {
        const response = await route.fetch();
        const body = await response.text();
        if (body.includes(EDITOR_MARKER)) await route.abort();
        else await route.fulfill({ response, body });
      });
      await page.goto("/");
      await expect(page.getByText(words.catalog.homeEditor.editorFailed)).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await runButton(page).click();
      await expect(consoleOutput(page)).toContainText("Hello, Sara!", { timeout: READY_MS });
      await shot(page, "home-editor-no-editor", width);
    });
  });
}
