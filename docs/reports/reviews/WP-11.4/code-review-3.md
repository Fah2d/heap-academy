# WP-11.4 code review 3

Reviewer: code-reviewer, range 054cbafb..3225ab5b (before the regrouping).

CHANGES REQUIRED

antislop active: during (global preference).

All the round 2 findings are fixed or passed to you as decisions. The new hook never leaves `data-turning` stuck for good. One new major: the e2e logo test can now hover before React hydrates, so it can fail at random.

**Round 2 findings**
- **The logo snapping back when the pointer leaves: fixed.** A turn that has started now runs to its end. The e2e step at `e2e/catalog-soon-journey.spec.ts:232-235` would fail on the old CSS: moving the pointer away removed the animation at once, so `getAnimations()` returned `[]`.
- **The lesson count's colour: fixed.** `catalog.test.tsx:294-298` now checks the class.
- **The exact column list: fixed.** The 15 names in `18_announced_courses.test.sql:103-108` match the migrations: `20261120120200_content.sql` has 9 columns, `20261204010000_arabic_content.sql` adds 5, and `20261205100000_announced_courses.sql` adds 1. The help text now mentions the created and changed times.
- **Doc comment: fixed.** **Spec vs DESIGN.md:** now item 5 under "Needs the owner" in the description. **Order assertion:** accepted, as before.

**Findings**

- **MAJOR**, `e2e/catalog-soon-journey.spec.ts:224-231`: the test hovers without waiting for hydration.
  - **Why it is new:** the turn now needs the effect in `src/ui/primitives/track-icon.tsx:33-62`. Before, it was pure CSS and worked without JavaScript.
  - **What the test does:** `page.goto("/courses")`, then `card.hover()` straight away. Nothing waits for React to attach the listener.
  - **Failure:** if `pointerenter` fires before the effect has run, nothing starts. The pointer then stays on the card, so no second `pointerenter` comes. The `expect.poll(...).toEqual(TURN)` at line 231 times out. The risk is highest in `stack-webkit` and `stack-firefox` on a slow runner.
  - **Evidence:** `e2e/keyboard.ts:51-56` records that hydration can finish late. That was seen on the dev server; this test runs on the production build, where the window is smaller but still there.
  - **Status:** I have not seen it fail. The e2e run in progress may or may not show it.
  - **Fix:** wait for a condition before the first hover. For example, export `hydrated()` from `e2e/keyboard.ts`, or wait until the card's link has React's fiber key. The focus step at line 245 needs the same guarantee.
  - **For visitors:** someone whose pointer is already on a card while the page hydrates gets no turn until they leave and come back. That is acceptable, but the PR description should say so.

- **MINOR**, `src/ui/primitives/track-icon.tsx:39,53`: focus can replay the turn after it has finished.
  - **Click:** hover a Python card for more than 1.2 s, then click the title. Chrome and Firefox focus the link on mousedown, and `focusin` arrives with a `relatedTarget` outside the card, so the logo turns a second time while the page loads.
  - **Window focus:** a keyboard user focuses a card link, switches to another tab, and comes back. `focusin` fires again with `relatedTarget` null, and the logo turns again.
  - **Why it matters:** with the old `:is(:hover, :focus-within)` the animation was not restarted in either case. DESIGN.md:207 says "once".
  - **Fix:** ignore a `focusin` whose target does not match `:focus-visible`, or skip it when `card.matches(":hover")`. For the window case, also skip a `focusin` with no `relatedTarget` that comes right after a window `focus` event.

- **MINOR**, `src/ui/primitives/track-icon.tsx:55`: the `animationcancel` listener probably never fires in Chromium, and no test covers it.
  - **Browser support:** to my knowledge Chromium does not fire `animationcancel`. I have not checked this against current documentation.
  - **Scenario:** a user turns on reduced motion mid-turn. The CSS sets `animation: none !important`, `data-turning` stays, and when reduced motion is turned off again the logo turns without any hover.
  - **Not stuck for good:** the CSS re-creates the animation whenever the selector matches again, and its end clears the attribute. The same reasoning covers `display: none` and remounts. I found no path that leaves the logo unable to turn.
  - **Fix:** clear the attribute on the reduced-motion media query's `change` event, or put a comment at line 55 saying it is a fallback for Firefox and Safari. Add a test that fires `fireEvent.animationCancel(group)`.

- **MINOR**, `src/ui/primitives/track-icon.test.tsx:133-141`: the pointer test would not catch the wrong event.
  - **Why:** `@testing-library/react`'s `fireEvent.pointerEnter` also fires `pointerOver` (see `node_modules/@testing-library/react/dist/fire-event.js`, the `pointerEnter` override).
  - **Failure:** an implementation that listens to `pointerover` or `mouseover` passes every test. In a browser that event bubbles from each child, so once a turn ends, moving the pointer over the card's title or summary would start the turn again.
  - **Coverage gaps:** listener cleanup and the `animationcancel` path have no test either.
  - **Fix:** after `animationEnd`, fire `pointerOver` on a link inside the card and assert that `data-turning` is still absent.

- **MINOR**: the first fix commit does not build on its own.
  - Commit 38191c52 uses `m.listSoonOnly`, `m.soonCourse`, `courseList.onlySoon` and `soonSeparator`.
  - Those keys only arrive in 3225ab5b, which is titled `fix(admin)`. `git show 38191c52:src/messages/gallery.ts | grep -c listSoonOnly` prints `0`.
  - So `tsc` would fail at 38191c52. I worked this out and did not run it.
  - **Fix:** move the en.json, ar.json and gallery.ts changes into the catalog commit.

- **MINOR**, `src/features/catalog/catalog.test.tsx:420`: the new sentence is only tested on the course list.
  - The home page shares `CourseCards`, so it now also shows `courseList.onlySoon` when there are only soon courses.
  - **Fix:** add a home test with `SOON_COURSES` only.

- **MINOR**, `src/ui/card.css:47-48`: the header comment is out of date. It still says "under the pointer or holding the focus". The rule now runs on `data-turning`, and holding focus does nothing.

- **MINOR**, outside the range: the uncommitted PR description contradicts `brand/README.md`.
  - `docs/reports/pull-requests/wp/11.4-catalog-cards.md:148` says python.org's logo has no shadow ellipse.
  - `brand/README.md:20` says "Both files also carry the same grey shadow ellipse."
  - Your decision 1 rests on this fact, so correct one of them before you decide.

**Checked and fine**
- **Server and client boundary:**
  - `CourseCards` was already `"use client"`, so `Card` and `TrackIcon` were already in the client bundle.
  - `track-icon.tsx` exports only `TrackIcon` and a type. `card.tsx` re-exports the type only.
  - No server-only module uses a value from the file.
  - Nothing else in `src` renders `TrackIcon` directly.
- **Listeners:** all four are added and removed in pairs, with the same references. `pointerenter` does not bubble, so only the card's own event starts a turn.
- **Soon card:** `card.contains(relatedTarget)` handles focus moving between the card's links, and a soon card has no `[data-interactive]` ancestor, so the effect returns early.
- **Separator:** the `sr-only` span is absolutely positioned, so it does not change the flex gap. The Arabic separator is "، ".
- **Gallery:** the soon-only state draws alone, so the e2e check that `main` has no link is sound.
- **Attribution:** `git log --format=fuller 054cbafb..3225ab5b | grep -iE "claude|anthropic|co-author|generated"` exited 1, so it found nothing. The same grep over the added lines of the diff also exited 1.

**What I ran**
- `git diff 054cbafb..3225ab5b` in full, plus the round 2 report.
- `pnpm typecheck`: no errors.
- `pnpm exec vitest run` on the track-icon, catalog and card test files: 3 files, 78 tests passed.
- `eslint --max-warnings=0` on track-icon, `src/features/catalog` and the two e2e specs: exit 0.
- `stylelint src/ui/card.css`: exit 0.
- `prettier --check` on the changed files other than SQL: all formatted.
- `node scripts/check-messages.mjs`: 316 keys match.

**What I did not check**
- e2e and `pnpm test:db`, as instructed. The new pgTAP assertion, the gallery state and the e2e changes have not been run by me.
- The full `pnpm verify`.
- Any behaviour in a real browser: the hydration race, the replayed turns, and Chromium's `animationcancel` support all come from reasoning.
- `tsc` at commit 38191c52.
- The screenshots.

Relevant files:
- /Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/primitives/track-icon.tsx
- /Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/primitives/track-icon.test.tsx
- /Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/card.css
- /Users/fahad/heap-fix/.claude/worktrees/wp114/e2e/catalog-soon-journey.spec.ts
- /Users/fahad/heap-fix/.claude/worktrees/wp114/e2e/keyboard.ts
- /Users/fahad/heap-fix/.claude/worktrees/wp114/src/features/catalog/catalog.test.tsx
- /Users/fahad/heap-fix/.claude/worktrees/wp114/docs/reports/pull-requests/wp/11.4-catalog-cards.md
- /Users/fahad/heap-fix/.claude/worktrees/wp114/brand/README.md

## What was done

The round 2 and 3 fixes were regrouped into `566b30bd` (catalog, ui, e2e and the en, ar and gallery messages) and `a535365d` (admin wording and pgTAP), so each commit builds alone.

- MAJOR, hovering before hydration: once its listeners are in place, `useLogoTurn` marks the logo group with `data-turn-armed`. The journey waits for that mark before it hovers, in both the motion test and the reduced-motion test. The keyboard step now moves focus into the card with Shift+Tab and then Tab, instead of calling `focus()`. The description says that a pointer already on a card while the page loads turns nothing until it enters again.
- MINOR, focus replaying the turn:
  - `focusin` starts a turn only on a target that matches `:focus-visible`, so focus from a click starts nothing.
  - Focus that comes back to the element the window left with starts nothing either. That element is recorded on window `blur`, and the record is cleared one task after window `focus`.
  - Tests cover moving between the card's links and coming back with the window.
- MINOR, `animationcancel`: a `change` listener on the reduced-motion media query also ends the turn. A test fires `animationcancel`.
- MINOR, pointer test: after a turn, `pointerover` and `mouseover` on a link inside the card start nothing (tested). Clean-up is tested too: after unmount, nothing starts and the mark is gone.
- MINOR, the commit that did not build alone: regrouped, as above.
- MINOR, `onlySoon` on the home page: tested.
- MINOR, `card.css` header comment: updated.
- MINOR, the description and `brand/README.md` on python.org's shadow: the description is corrected. Both files carry the ellipse.
