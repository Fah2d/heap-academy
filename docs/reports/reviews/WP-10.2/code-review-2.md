# WP-10.2 code review 2

Reviewer: `code-reviewer`, range `e0520a7..ad4845a4`, 2026-12-04. HEAD moved from `b413e231` to `ad4845a4` during the review, and the reviewer read both new commits. The reviewer works read-only, so the implementer saved this report as returned.

CHANGES REQUIRED

There are no BLOCKERs. Two MAJORs: one round 1 MAJOR is only partly fixed, and the screenshot evidence no longer matches HEAD.

## Findings

**MAJOR** `src/features/workspace/components/tests-panel.tsx:177`: rows that streamed in before the summary still play their entrance animation again when the summary arrives.
- `22299e05` fixed one part: a streamed row no longer goes back to "not run".
- What is still wrong: `animate-rise` is added when `shown && summary !== undefined && reveal.staggered`. When the summary arrives, each row with `index < streamed` gets the class at the same moment.
- `@keyframes rise` starts from `opacity: 0; translate: 0 6px`. So every row already seen fades out and rises again over 380 ms.
- The test at `workspace-output.test.tsx:630` checks only `data-test-status`, so it would not notice this.
- Fix: add the class only to rows the reveal adds (`index >= streamed`). Assert that rows 0 and 1 have no `animate-rise` and row 2 does.

**MAJOR** `docs/reports/pull-requests/wp/10.2-learner-screens.md:143` and the screens committed in `b413e231`: the evidence predates HEAD.
- `534193ad` puts Sign out back in the signed-in header at 375 px. These 10 committed 375 px screens still show the header without it: `profile`, `profile-empty`, `courses-progress`, `course-progress` and `profile-delete-question`, each in en and ar.
- No single green Chromium e2e run exists at any commit, and the report's "End to end" section is still a placeholder.
- Fix: run one full Chromium `pnpm test:e2e` at the final HEAD, commit the screens it captures, fill in the section with the real counts, and commit the report.

**MINOR** `tests-panel.tsx:183` with `:106-114`: if focus is inside a streamed row when the summary arrives, it falls to the page body and the summary never gets it.
- The Disclosure key changes from `-running` to `-done` when `complete` flips, which remounts the button that has focus.
- The guard then sees `body !== button` and does not move focus.
- Fix: treat a recorded element that is no longer in the document as "not moved by the learner".

**MINOR** `tests-panel.tsx:106-114`: the guard notices a learner who moves focus, but not one who keeps typing in the same element.
- Example: the learner presses the Check shortcut in the editor and goes on typing. Focus jumps to the `h3` at the end of the reveal.
- Fix: also stop the move once a `keydown` or `pointerdown` has happened since the summary arrived.

**MINOR** `e2e/home-editor-journey.spec.ts:264-278` (`ad4845a4`): `expect(requests).toEqual([])` cannot fail.
- Every `/_runtime/` request comes from inside the worker, and the test deletes `window.Worker`.
- Fix: assert something the page could get wrong, or drop the claim.

**MINOR** `e2e/sign-in-helpers.ts:58-62`: the comment says Sign out sits in the header only from 640 px. `534193ad` made that false.

**MINOR** `src/features/auth/components/account-control.test.tsx:61`: `closest("[class*='hidden']")` would pass if Sign out were hidden another way.
- Examples: `max-sm:invisible` or `max-sm:opacity-0`.
- Fix: also check, in an e2e at 375 px, that the header's Sign out is visible.

**MINOR** `e2e/learner-screens-journey.spec.ts:207-208` and `:123-124`: two state captures assert less than the report says they show.
- `course-progress` waits for `li[aria-current="step"]`, which is there even with nothing completed.
- `lesson-failed` asserts only "0 of 2". It does not check that the first failure is open or that the near-miss sentence shows.
- Fix: assert those.

**NIT** `e2e/home-editor-journey.spec.ts:277`: Playwright's documentation discourages `networkidle`.

## Round 1 answers, checked

| Round 1 finding | Checked |
|---|---|
| MAJOR replayed results | Partly true: status no longer reverts, but the rise replays (MAJOR above). |
| MAJOR late focus | True for focus moved elsewhere; the `[NFR-A11Y-03]` test fails without the guard. Two gaps remain (MINORs above). |
| MAJOR Done when evidence | The file exists, with Lighthouse and the CLS source. The e2e section is a placeholder, and the file is not committed. |
| `SKIP`/`skipped`, stale comments, hero unit tests, three-row tests, breadcrumb target, glyph tests | True. |
| Weak first e2e test | True. The `MutationObserver` and the Node-side `Date.now()` are sound, and the prefix check is strict. |
| NIT "Checking…" | Accepted as a decision. |

## Answers to the implementer's questions (summary)

1. **Setting state during render** for the streamed count is correct under React 19 and strict mode. It is React's documented pattern for information from earlier renders, and it reaches a fixed point after one extra render. No case was found where rows stay hidden.
2. **The home typing e2e is sound.** Both timestamps share the Node process's clock. The first request needs `new Worker(...)`, which only the finished typing reaches.
3. **The helper changes are as strong as before:**
   - The Profile link shows only for a verified identity.
   - `indexedDB.databases()` is the exact condition for the versionless open.
   - The lesson count is checked with `exact: true` and the database's number.
4. **The new captures are sound,** apart from the two weak assertions above. Python failed: `page.route` turns off the HTTP cache, so a cache hit would fail the test, not pass it.

## What the reviewer ran

- `git log` over `e0520a7..HEAD`: 26 commits, all by the owner, with no attribution in any message.
- `pnpm verify` at `ad4845a4`: exit 0, `check-messages: 311 keys match.`, `Test Files 189 passed (189)`, `Tests 3208 passed (3208)`.
- Read the diffs of `a7cadd0a..ad4845a4` for `src/` and `e2e/`.

## Not checked

- Playwright, as instructed.
- The rise replay was found by reading the code and the keyframes. The reviewer did not watch it in a browser.
- The screenshots, the Arabic, Lighthouse and `pnpm test:db`.

## What was done

- **MAJOR, rise replay:** fixed. `animate-rise` is added only when `index >= streamed`. The streamed test asserts `[false, false, true]` for the three rows' `animate-rise`. It fails on the previous code.
- **MAJOR, evidence:** one full e2e run at the final HEAD produces the committed screens and fills the "End to end" section. The description and the screens are committed with it.
- **MINOR, focus in a redrawn row:** fixed. If the recorded element is no longer connected and focus is on the body, focus moves to the summary. New test `[NFR-A11Y-03] gives the summary focus when focus was on a streamed row that is drawn again`; it fails on the previous code.
- **MINOR, typing in the same element:** fixed. From the summary's arrival, a `keydown` or `pointerdown` anywhere in the document cancels the move. New test `[NFR-A11Y-03] leaves focus where it is when the learner goes on typing while the rows appear`; it fails on the previous code.
- **MINOR and NIT, the unsupported e2e test:**
  - The notice replaces the editor, so `data-typing` cannot appear there either.
  - So the clock, `networkidle` and the request assertion were removed. The test asserts the notice and no Run.
  - A comment points to `home-editor.test.tsx`, which holds the property.
- **MINOR, stale helper comment:** corrected.
- **MINOR, Sign out on phones:** `learner-screens-journey` now asserts that the header's Sign out `toBeVisible()` at 375, 768 and 1280 px in both languages, on the course page.
- **MINOR, weak captures:**
  - `course-progress` asserts that "Completed" appears once.
  - `lesson-failed` asserts the punctuation near-miss sentence, and that exactly one failed row is expanded.
