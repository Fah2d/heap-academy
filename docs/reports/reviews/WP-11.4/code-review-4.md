# WP-11.4 code review 4

Reviewer: code-reviewer, range 054cbafb..a535365d.

APPROVE

antislop active: during (global preference).

Every round 3 finding is fixed in the code. I found no BLOCKER and no MAJOR. Six MINORs remain: four are tests that would not notice a defect, two are a long comment line and false or missing statements in the PR draft. The commits credit only the owner.

**Round 3 findings**
- **Fixed: MAJOR, e2e hovered before hydration.** `data-turn-armed` is set in the same effect that adds the listeners (`track-icon.tsx:88`). Both logo journeys wait for it before hovering (`e2e/catalog-soon-journey.spec.ts:226`, `:268`), so the reduced-motion journey now really tests the check in the code.
- **Fixed in code, but the click case has no test (finding 1): focus replayed the turn after a click or a return to the window.** The window case has a test that would fail without the fix.
- **Reduced; the remaining case is untested (finding 2): animationcancel may not fire in Chromium.** A listener on the reduced-motion setting now ends the turn. A turn cancelled any other way (the logo hidden mid-turn) would leave `data-turning` set and block every later turn. No current page hides the logo, so this is not a defect today.
- **Fixed: the pointer test would not catch pointerover.** I checked the new test: a `pointerover` version would fail it at line 186.
- **Fixed: 38191c52 did not build alone.** a535365d only changes two string values in `admin.ts` and the pgTAP file, and the tests use the constants rather than the text, so 566b30bd should build alone. I reasoned this; I did not build that commit.
- **Fixed: onlySoon untested on home.** `src/features/catalog/catalog.test.tsx:195`.
- **Fixed, one line too long (finding 5): card.css header comment stale.**
- **Fixed: PR description against `brand/README.md` on python.org's shadow.** README line 20 and the PR's decision 1 now say the same thing.

**Findings**

1. **MINOR** `src/ui/primitives/track-icon.tsx:59`: no test would fail if the `:focus-visible` check were removed.
   - jsdom reports `:focus-visible` as true even after a mousedown. I checked in memory:
     ```
     a.dispatchEvent(new MouseEvent("mousedown",{bubbles:true})); a.focus();
     -> focusin rel null fv true
     ```
   - So `track-icon.test.tsx:150` cannot tell a click from a Tab, and the journey has no click step.
   - Scenario: a refactor drops the check, all tests pass, and in Chromium a click on a card's link after its turn ends starts the turn again.
   - Fix: a journey step that clicks the title link after the turn ends and checks that `logoTurn` stays `[]`.

2. **MINOR** `track-icon.tsx:87` and `track-icon.test.tsx:133`: the reduced-motion listener has no test.
   - The `matchMedia` stub's `addEventListener` does nothing, so deleting `motion?.addEventListener("change", end)` passes every test.
   - Fix: have the stub keep the listener, start a turn, call the listener, and check that `data-turning` is gone.

3. **MINOR** `track-icon.test.tsx:200-208`: the unmount test does not cover the `focusin` listener.
   - `fireEvent.focusIn(item)` targets an `li` that does not match `:focus-visible`, so it would never start a turn anyway.
   - Fix: after unmount, focus one of the card's links.

4. **MINOR** `src/features/catalog/catalog.test.tsx:195`: the title says the sentence is "above their cards", but nothing checks the order. Either assert it with `compareDocumentPosition`, or drop the words from the title.

5. **MINOR** `src/ui/card.css:49`: the rewritten header comment has a 127-character line. The rest of the block wraps near 80. Prettier passes because it does not wrap comments.

6. **MINOR** `docs/reports/pull-requests/wp/11.4-catalog-cards.md`:
   - Line 15 is false: it says "36 assertions", but the file now has `select plan(37)`.
   - Line 81 is out of date: "two review rounds"; this is round 4.
   - Line 156 lists what anyone can read as "the outcomes, the Arabic text and `updated_at`". It now also includes `created_at`, `id`, `position` and `status`, which pgTAP pins. Name them, or point to the new assertion.
   - The Screens section (lines 112-115) leaves out `catalog-list-soon-only-{375,768,1280}.png`. Those files are untracked; make sure they get committed.

I checked the rest of the draft against the code and it holds: the onlySoon sentences, the filter pills only for published tracks, the separator, `useLogoTurn`, the text-dim pin, and "e2e checks all three". The contrast numbers (4.36 to 4.42, 5.76) are not asserted anywhere I found in `tokens-contrast.test.ts`; I did not verify them.

**Other checks that passed**
- **Journey keyboard step.** The two `expect.poll(...).toEqual([])` after `.focus()` and Shift+Tab only wait for a running turn to end; only the final Tab step proves anything, and it does. Locally only Python is published, so there is no filter and Shift+Tab leaves the card. This spec also runs in `stack-webkit` and `stack-firefox`. `e2e/legal.spec.ts` already relies on Tab reaching links in the desktop WebKit project, so I see no WebKit-specific break.
- **Window blur and focus.** On window focus, Chromium sends the window's focus event and then the element's focus in the same task. The `setTimeout(0)` clears the remembered element after that, and an engine that focuses the element first clears it in `onFocus`.
- **`"use client"`.** Every importer of `Card` (`course-cards.tsx`, `primitive-gallery.tsx`) is already a client component, so it adds no client bundle.
- **pgTAP column list.** It runs as `anon`, and the 15 keys are in the right order. I did not run it.

**What I ran**
- `git log --format=fuller 054cbafb..a535365d`
- `git diff 054cbafb..a535365d`
- `pnpm exec vitest run src/ui/primitives/track-icon.test.tsx src/features/catalog/catalog.test.tsx`: 2 files, 77 tests passed.
- `pnpm typecheck`: clean.
- `prettier --check` and `eslint` on the 15 changed source files: exit 0 for both.
- An in-memory jsdom probe of `:focus-visible` after a mousedown.

**What I did not run or check**
- `pnpm verify`, `pnpm test:db`, any e2e (as you asked), or the full vitest suite.
- Building 566b30bd on its own.
- Whether Chromium sends `animationcancel` (no browser run).
- The contrast numbers in the PR draft.
- The screenshots.

Files: `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/primitives/track-icon.tsx`, `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/primitives/track-icon.test.tsx`, `/Users/fahad/heap-fix/.claude/worktrees/wp114/e2e/catalog-soon-journey.spec.ts`, `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/card.css`, `/Users/fahad/heap-fix/.claude/worktrees/wp114/docs/reports/pull-requests/wp/11.4-catalog-cards.md`

## What was done (commit 5c24f6f2 and the description)

1. The journey presses the title link after the turn has ended, reads `data-turning` at once (a waiting assertion would pass once a wrong turn ended), checks that no animation runs, and releases the pointer off the card.
2. The `matchMedia` stub keeps its listeners, and a test turns reduced motion on mid-turn: the turn ends.
3. The unmount test checks that the card's `pointerenter` and `focusin` listeners are removed.
4. The home test checks that the sentence comes before the cards (`compareDocumentPosition`).
5. The `card.css` comment is wrapped.
6. Description: 37 assertions, the review rounds, the full column list with the pgTAP pin, and the soon-only screens. The contrast figures (4.36 to 4.42 for `--text-faint`, 5.76 for `--text-dim` on Java) come from the reviewer's and my own calculation with the test's formula; the test asserts at least 4.5, not those numbers.

Not fixed: a turn cancelled by something other than reduced motion (the logo hidden mid-turn) in a browser that sends no `animationcancel`. No page hides the logo today.
