# Design review 4: WP-12.1 profile picture and name

**APPROVE**

I checked only the fixes for review 3: commit `565e4b0a` and the gate lines R-26, R-32, R-35 and C-4 in `/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/reports/pull-requests/wp/12.1-profile-picture.md` (untracked, read as it is now). As you asked, I did not run e2e. The `56 passed (1.1m)` result is your run, pasted at lines 211-218 of the description. I have not checked it myself. I linted the three changed e2e files with `pnpm exec eslint` and got exit 0. No file changed.

All three findings from review 3 are fixed. The MAJOR is fixed in the tests, and the R-26 and R-35 lines now describe tests that exist. Two of the gate lines still say a little more than the evidence shows. Both are wording problems in the description, with no code or screen behind them. One of them comes from wording I proposed in review 3.

## Review 3 findings

| # | Status | Evidence |
|---|---|---|
| MAJOR 1: drag and both Cancels never run in e2e | **Fixed** | `e2e/profile-gallery.spec.ts` now ends with three tests:<br>- **Drag (`:417`):** `page.mouse` presses on the circle, moves left by half the circle's width in 8 steps, and lets go. Before the drag, canvas pixel (100, 10) is red-dominant (the QUARTERS top-left is `[214, 96, 64]`). After it, a poll waits for blue to dominate (top-right is `[64, 150, 214]`). This is the same check the journey makes for ArrowLeft.<br>- **Cancel on the placing step (`:438`):** the circle goes (count 0), Change picture is focused, there is no saved notice, the avatar still shows the initial, and axe runs.<br>- **Cancel in the dialog (`:452`):** the picture is saved first. Then the alertdialog goes, Remove picture is focused, the avatar `src` is still `data:image/webp;base64,…`, and axe runs.<br>`canvasPixel` moved unchanged to `e2e/picture-files.ts`. |
| MINOR 1: R-32 `.focus()` claim | **Fixed** | The keyboard test (`:395-400`) presses Tab, up to 30 times, until Change picture is the active element, then asserts `toBeFocused`. No e2e file in this package calls `.focus()` any more. The screen `picture-placing-keyboard-375.png` is unchanged in git since `a1bf6490`. I opened it again: it shows the same 2 px amber ring round the whole circle. |
| MINOR 2: C-4 wording | **Fixed except one clause** | The English, Arabic and Pointer parts now match the screens and tests. The Keyboard part, "the whole flow in the journey", came from my suggested fix and is not true. See MINOR 1 below. |

## Findings

### MINOR 1: C-4 says the journey runs the whole flow by keyboard; it clicks every button
- **Where:** gate line C-4 (description line 309). File: `e2e/profile-picture-journey.spec.ts`.
- **What is wrong:**
  - The journey presses Change picture, Save picture, Change name, Save name, Remove picture and the dialog's Remove with `.click()` (lines 123, 145, 294, 296, 315, 320, 342, 345).
  - The only keys it presses are ArrowLeft (line 224).
  - The keyboard evidence that does exist is spread across three places:
    - The gallery test tabs to Change picture and presses Enter (`profile-gallery.spec.ts:395-405`).
    - The journey moves the picture with the arrow keys.
    - `confirm-dialog.test.tsx:54-70` checks Escape and the focus trap.
  - I proposed this wording in review 3, so the mistake started with me.
- **Fix:** replace the Keyboard clause with: "Keyboard: Tab and Enter to Change picture, and the focus ring on the placing step at 375 px, in the gallery; the arrow keys in the journey; Tab, Escape and focus return in the dialog in `confirm-dialog.test.tsx`."

### MINOR 2: R-26 says the gallery's runs are "in the built page"; the gallery runs on the development server
- **Where:** gate line R-26 (description line 266). The commit subject of `565e4b0a` says the same thing. Config: `/Users/fahad/heap-fix/.claude/worktrees/wp121/playwright.config.ts`. The `gallery` project's `baseURL` is `developmentPort` 3101, and the comment there says the gallery is "not in the production build".
- **What is wrong:** R-26 says "Each runs in the built page" and then lists the drag, both Cancel buttons and every failure "in the profile gallery". Those run in a real browser, but against `next dev`, not the production build. R-35 gets this right ("the production build (`stack`) and the development gallery"). R-26 contradicts it. The coverage itself is enough: review 3 named the gallery as an acceptable place for these tests.
- **Fix:** change "Each runs in the built page" to "Each runs in a real browser" or "Each runs in Playwright". Or split it: "… in `profile-picture-journey.spec.ts` on the production build; the drag, both Cancel buttons and every failure in the profile gallery on the development server." The commit message can stay as it is.

## Checked with no finding
- **R-35 (line 272):** it now names what each file presses, and matches the code. The journey clicks Change picture, presses the arrows, clicks Save, Change picture again, Remove picture and the dialog's Remove, and the Arabic name controls. The gallery drags and presses both Cancels. It names the servers correctly.
- **R-32 (line 269):**
  - "No test calls `.focus()` on an element whose focus it then asserts." The line cites `confirm-dialog.test.tsx`, which does call `trigger.focus()` (line 57) and then asserts that focus comes back to the trigger (line 69).
  - In between, focus moves to Cancel and through the trap, so the assertion checks focus returning, not focus that the test forced. The line holds in the sense review 3 asked for.
  - If you want it airtight, add "in this package's tests".
- **The Cancel-on-placing test and "no save request is sent":** the test checks this through what shows on the page, with no request listener. Under `?picture=succeeds`, a save would show the saved notice and replace the initial with a WebP picture. Both are asserted absent. The unit test at `profile-picture.test.tsx:295` checks that nothing is sent. Together, that is enough.
- **The axe and focus claims in the three new tests:** they run axe at 1280 only, and the gate lines claim nothing more for them.
- **Not part of this review:** commit `1ecc367e` (the database trigger) is not visible on screen. The `__RUN4__`, `__DES4__`, `__OPEN__`, `__E2EDOD__`, `__MAJORDOD__` and `__END__` markers are ignored as you asked. `DESIGN.md` revision 3 is still unsigned, as review 3 noted.

## Screenshots looked at
`/Users/fahad/heap-fix/.claude/worktrees/wp121/docs/reports/screens/WP-12.1/`:
- picture-placing-keyboard-375.png

No other screen changed since review 3, and none of these fixes adds a screen.
