# WP-10.2 code review 1

Reviewer: `code-reviewer`, range `e0520a7..37e176c`, 2026-12-04.

CHANGES REQUIRED

antislop active: during (session override).

Nothing I found is a BLOCKER. Three MAJOR findings stand: two defects in the staggered check results, and package "Done when" items that have no evidence in the range.

## Findings

**MAJOR** `src/features/workspace/components/tests-panel.tsx:86` and `src/features/workspace/client/staggered-reveal.ts:5`: results the learner has already seen go back to "not run" and then replay.
- The comment says "Check results arrive at once". That is false. The controller sends one `test_result` per case while the check runs (`src/runtime/controller.ts:403`), and `reduceView` appends each one (`runtime-view.ts`, `case "test_result"`).
- While `summary` is undefined, `shownCount = tests.length`, so each streamed row shows its pass or fail live.
- When `check_done` sets `summary`, the reveal restarts at `shown = 1`. Row 2 onwards drops back to `data-test-status="not_run"` and comes back every 380 ms.
- On a fast check you will not notice. On a slow case (input, near the time limit) the learner sees passes appear, vanish and come back.
- No test covers a check whose results stream before the summary.
- Fix: start the reveal from the rows already shown, or show nothing per row until the summary arrives. Add a test that streams results and then sends the summary.

**MAJOR** `src/features/workspace/components/tests-panel.tsx:98-100`: focus moves to the summary late, whatever the learner has done since.
- Focus now waits until the reveal ends. With n tests that is (n−1)×380 ms after the check ended.
- If the learner clicks into the editor and starts typing in that time, focus jumps to the `h3` and the keystrokes after that go nowhere.
- `checkEnded` stays true while they edit, so nothing stops the move. Before this branch, focus moved at the moment the check ended.
- The only test has 2 rows and no action in between. `workspace.test.tsx:177` forces reduced motion for every workspace test, so the real workspace never runs with the stagger on.
- Fix: move focus only if it is still where it was when the check ended, or move it straight away to the panel and reveal underneath.

**MAJOR** Done when (`docs/spec/10-redesign-plan.md` section 6, WP-10.2): items with no evidence in `e0520a7..HEAD`.
- No Lighthouse result for `/` compared with `docs/reports/launch-readiness.md` section 5 (94/96/96).
- No `docs/reports/pull-requests/wp/10.2-*.md`, no Delivery Gate report, no en/ar string table.
- `font-fallbacks.css` quotes "Lighthouse CLS 0.083 on /ar", but no report holds it.
- Lighthouse is the real risk now. The hero runs the program by itself, which starts the 5.5 MB Python download about 3.8 s after the editor comes into view (85 characters × 45 ms), and at once under reduced motion.

**MINOR** `src/features/workspace/client/hero-typing.ts:19-26,46-47`: the `SKIP` event and the `skipped` phase are never sent in production. Only the reducer test uses them. `home-editor.tsx` handles "already played" by leaving `typing` undefined. Remove them, or use them.

**MINOR** `src/features/workspace/components/home-editor.tsx:95-101` and `e2e/home-editor-journey.spec.ts:9-14`: both comments still say Python is fetched only on the first Run or edit. That is no longer true.

**MINOR** `e2e/home-editor-journey.spec.ts:76-78` (your question 1): the first test is weaker than its title.
- `toContain(typed)` passes when `typed` is `""` and when the whole program shows at once.
- `requests` is checked only when `[data-typing]` first appears, which may still be the waiting phase.
- So "Python is fetched only when the typing ends" is not proven. A version that fetched Python halfway through the typing would pass.
- Fix: record when each runtime request starts and assert the first one comes after `[data-typing]` is gone. Assert that `typed` is a strict prefix with `startsWith`.

**MINOR** `src/features/workspace/components/home-editor.test.tsx`: three wrong versions would pass the hero tests.
- `interrupt()` removed from `run()`. Typing would go on after a user's Run and then run the program a second time.
- `onKeyDownCapture` removed.
- The tick interval not cleared on unmount.

**MINOR** `src/features/workspace/components/workspace-output.test.tsx` (the stagger tests): they use only two rows.
- An off-by-one that stops the interval at `count - 1` passes with two rows but would hide row 3 and the summary for good.
- There is no test of a new summary arriving mid-reveal.

**MINOR** `src/features/shell/components/site-shell.tsx:126`: on phones the breadcrumb's course link is now the only way back to the course.
- Its height reaches 44 px through `--target-reach`, but its width is just the title at 13 px.
- A short title such as "Python" is under the 44×44 rule in `.claude/rules/ui-design.md` and spec 1.3. This is an estimate; I did not measure it.

**MINOR** `src/ui/primitives/track-glyph.tsx`: the spec says to import the glyph from `brand/track-glyph.svg`. Instead it is drawn inline, and a test checks it matches the file. That is a reasonable choice, but it belongs under "Decisions taken without the owner". Also, the reduced-motion test (`track-glyph.test.tsx:58-63`) only checks that some strings appear in `card.css`. It would pass even if the reduced-motion block left out the glyph selectors.

**NIT** `tests-panel.tsx:109`: during the reveal the line says "Checking…" although the check has ended.

**NIT** `--glyph-curve-length: 140` matches the spec, but the curve is shorter (my estimate is about 50 units). Part of the 0.9 s therefore draws nothing.

## Your questions

1. **Changed e2e assertions.**
   - `arabic-content-journey`: the card test now measures from the glyph's edge, and the header test from the Arabic `h2`'s end. Both still enforce what they did before (no RTL gap; English title on the start side), and both fail if the element is missing. Not weakened.
   - `keyboard-gallery`: it only adds waits before the walk. The walk now covers the state after the run, which has every control of the earlier state plus the console. Not weakened.
   - `journeys.ts`, `lesson-route`, `workspace-runtime`: these follow the new breadcrumb and the `t.markup` labels.
   - `home-editor-journey`: weakened, see the MINOR above.
2. **Hero autorun.**
   - The runtime is used correctly. The autorun calls `run()`. While Python is idle, that sets `started` and `runQueued`, and the existing queued-run effect sends `RUN` once Python is loading (FR-WSP-17).
   - The interval is cleared when the phase changes and on unmount, and the observer disconnects.
   - A user's Run interrupts the typing first, so `finished` never happens and there is no second run.
   - Edits during typing are dropped through `typingNow`. That ref is one effect behind, which does no harm: the child effect sends the editor its new text before the parent's ref updates, and that text already equals `code`.
   - I found no race, but none of these paths is tested.
3. **Stagger under strict mode and mid-reveal.**
   - Strict mode is fine. The extra effect run happens only on mount, when nothing is staggering, and the interval counter is local to the effect.
   - A new check mid-reveal works: `startCheck` clears `summary`, and the next summary starts again from 1.
   - The real problems are the two MAJOR findings above.

## What I ran

- `git log --format=fuller e0520a7..HEAD`: all 17 commits have author and committer "فهد <fahad@fhds-MacBook-Pro.local>". A grep for claude, anthropic, co-authored and "generated with" found nothing.
- `pnpm verify`: exit 0. Format, lint, stylelint and check-messages (311 keys) passed, then tsc and the attribution check; `Test Files 189 passed (189)`, `Tests 3200 passed (3200)`.
- `playwright test --project=stack e2e/j14-arabic-learner-journey.spec.ts --project=gallery e2e/keyboard-gallery.spec.ts`: 53 passed. This ran against servers on ports 3100–3102 started from this worktree, built at 11:59:40, after HEAD.
- `playwright test --project=stack-firefox e2e/home-editor-journey.spec.ts`: 30 failed and 3 passed, all from `NS_ERROR_CONNECTION_REFUSED` because the server on 3100 stopped during the run. This run tells you nothing about the code. I did not rebuild to run it again.

## Not checked

- `home-editor-journey`, `learner-screens-journey`, `arabic-content-journey`, `catalog-outage` and the full `pnpm test:e2e` on Chromium. I left these out because they write screenshots into tracked files.
- Lighthouse, a visual or design review, the screenshot contents, the Arabic copy, and `pnpm test:db` (this package has no migrations).

## Worktree note

Another session is working in this worktree.
- 311 screenshots under `docs/reports/screens/` (WP-1.4, 6.3, 8.2, 10.1 and others) are modified and uncommitted. They were written between 12:00:29 and 12:03:46 by a gallery or e2e run that is not mine.
- `e2e/j14-arabic-learner-journey.spec.ts` changed on disk during my review. My notes on it are about the committed version.
- I changed no files. Only the gitignored `test-results/` was written.
## What was done

Commits after the rebase onto `e0520a7`.

- **MAJOR, replayed results:** fixed in `22299e05`. The panel counts the rows that streamed in before the summary. The reveal starts from that count, so a row that was shown is never hidden again. New tests: three rows, and rows that stream before the summary.
- **MAJOR, late focus:** fixed in `22299e05`. The panel records where focus was when the summary arrived. At the end of the reveal it moves focus to the summary only if focus is still there. New test `[NFR-A11Y-03]`: the learner clicks elsewhere during the reveal, and focus stays where they put it.
- **MAJOR, Done when evidence:** the Lighthouse comparison, the Delivery Gate report, the string table and the CLS measurement are in `docs/reports/pull-requests/wp/10.2-learner-screens.md`.
- **MINOR, unused `SKIP` and `skipped`:** removed in `6df4e1c6`.
- **MINOR, wrong comments:** corrected in `6df4e1c6` (`home-editor.tsx`, `home-editor.test.tsx`) and in `a70b329b` (`e2e/home-editor-journey.spec.ts`).
- **MINOR, weak first e2e test:** fixed in `a70b329b`. The test records when each `/_runtime/` request starts and when `data-typing` leaves the page. It asserts the first request comes after the typing ended. It also asserts that the text typed so far is a strict, shorter prefix of the program.
- **MINOR, hero unit tests:** added in `6df4e1c6`: a key stops the typing; Run during the typing ends it and leaves no timer; no timer runs after unmount.
- **MINOR, two-row stagger tests:** a three-row test and a streamed-rows test were added in `22299e05`.
- **MINOR, breadcrumb target:** fixed in `94639dfe`. The course link has `min-w-target`, so it is at least 44 px wide.
- **MINOR, inline glyph:** recorded under "Decisions taken without the owner". The reduced-motion test in `c090ed6d` now reads the `prefers-reduced-motion` block itself and checks the glyph's selectors inside it.
- **NIT, "Checking…" during the reveal:** kept, and recorded as a decision. The results are still arriving on screen, and the summary follows when the reveal ends.
- **NIT, curve length:** fixed in `c090ed6d`. The curve carries `pathLength={140}`, and a test checks it equals `--glyph-curve-length`.
