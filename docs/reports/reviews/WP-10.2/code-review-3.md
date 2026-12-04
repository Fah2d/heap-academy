# WP-10.2 code review 3

Reviewer: `code-reviewer`, range `ad4845a4..44c1eaf2`. The reviewer also checked each round 2 "What was done" answer against the code. Date 2026-12-04. The reviewer works read-only, so the implementer saved this report as returned, shortened where it repeats the code.

APPROVE

There are no BLOCKERs and no MAJORs. Four MINORs and one NIT. None is wrong behaviour in the common path; only the first is in code that runs.

## Findings

**MINOR** `src/features/workspace/components/tests-panel.tsx:147-152`: the completion scroll does not check whether the learner did something after focus moved.
- `showCompletion` is set when focus moves to the summary. The effect then waits for `completion`, which arrives only once `deviceProgress().record(...)` resolves (`workspace.tsx:276-280`).
- If the learner presses Tab or clicks into the editor in that gap, the panel still scrolls back to the summary. Focus stays where they moved it.
- No test expects no scroll, so deleting the `!showCompletion.current` guard would leave every test green.
- The other cases are clean: a new check, unmount, a summary with no completion, a tab switch.
- Fix: return early when `actedSinceEnded.current` is true. Add tests where `scrolled` is never called.

**MINOR** `docs/reports/pull-requests/wp/10.2-learner-screens.md:190`: the description is wrong about the 768 px capture, and the file is not committed.
- At 768 px `lesson-checked` shows the summary, bar and two rows. Only a sliver of the completion line shows, and the invitation is out of view. That is the planned trade-off from `6bf07022`.
- Spec 03 section 6.6 wants a visible "Lesson complete" line, so this is the owner's call.
- Fix: reword the row for 768 px, add the trade-off to "Needs the owner", and commit the file.

**MINOR** `src/features/shell/components/site-shell.tsx:132-143` (`db3f6734`): the breadcrumb fix has no test (`.claude/rules/testing.md`: a bug fix starts with a failing test). Fix: assert that the "/" sits in the chapter's `li` and that the course's `li` holds only the link.

**MINOR** `e2e/learner-screens-journey.spec.ts:165-166`: the Retry check allows 8 px from either edge, but its comment says "with the page's side margin". It catches the overflow it was written for. Fix: compare against the workspace's box, or reword the comment.

**NIT** `44c1eaf2` also re-captures `WP-5.1/catalog-home-empty-768.png` and `WP-8.2/profile-delete-failed-375.png` with byte-level changes. This is harmless rendering noise. Mention it in the description.

## Round 2 answers, checked

All true. One exception: the description was untracked (the MINOR above). Details:
- **Rise replay:** `[false, false, true]`, which the old code fails.
- **Focus in a redrawn row:** `isConnected === false` with focus on the body.
- **Keys during the reveal:** capture listeners from the summary's arrival.
- **The unsupported e2e test:** it now claims only what it sees, and `home-editor.test.tsx:334` holds the property.
- **The helper comment:** correct now.
- **Sign out:** visible at every width in both languages, and `account-control.tsx` is back to `e0520a7`.
- **The capture assertions:** "Completed" once, the first failure open, the failing check before the pass.

## The rest of the delta

- `minmax(0, 3fr)` fixes the 768 px overflow at its cause. The e2e Retry and no-sideways-scroll assertions cover it at every width.
- `python-status.tsx`: nowrap only while starting, `min-w-0` on the failed sentence, and Retry in a `shrink-0 whitespace-nowrap` span. `lesson-python-failed-ar-768.png` fits.
- Narrowing the 768 px completion assertion in `6bf07022` is not weakening a check. It was added two commits earlier in the same round, and it conflicted with keeping focus in view. The owner needs to know the trade-off.
- The Turnstile wait copies `e2e/sign-in-helpers.ts:51`. It waits for a condition and raises no existing timeout.
- Rule scan of the delta: no `.skip`, `.only`, `fixme`, suppressions, TODOs, retries or physical CSS properties.

## What the reviewer ran

- `git log --format=fuller ad4845a4..44c1eaf2`: 10 commits, all by the owner. Searching every message for `claude|anthropic|co-author|generated|session` found nothing.
- `pnpm verify` at `44c1eaf2`: exit 0, `check-messages: 311 keys match.`, `Test Files 189 passed (189)`, `Tests 3211 passed (3211)`.
- `vitest run` on `workspace-output`, `workspace`, `shell` and `account-control` tests: `Tests 106 passed (106)`.
- Looked at `lesson-checked-en-768.png` and `lesson-python-failed-ar-768.png`.

## Not checked

- Playwright, as instructed.
- Whether each new test fails on the old code. The reviewer checked this by reading, not by mutation.
- The other 115 screenshots, the Arabic copy, Lighthouse and `pnpm test:db`.
- An older issue outside this delta: `workspace.tsx:276`, `void progress.record(...).then(...)`, has no rejection handling.

## What was done

- **MINOR, completion scroll after the learner acted:** fixed in `6397fab2`. The effect returns when `actedSinceEnded` is set. Two new tests:
  - A key after focus moved, then the completion arrives: no scroll. This test fails on the previous code; checked by putting the old file back and running it.
  - The panel opens on results that were already there, so focus never went to the summary, then the completion arrives: no scroll.
- **MINOR, the description:** the `lesson-checked` row was reworded for 768 px and the trade-off listed for the owner. Design review 3 then asked for room at 768 px: in `b30c008a` the editor and the output share the height from 768 to 1023 px, the line is fully in view at 768 px (asserted), and the owner item was withdrawn. The description is committed with the final run's screens (code review 4 found it still untracked at `f2999f30`).
- **MINOR, breadcrumb test:** added to `shell.test.tsx`. It asserts that the course's item holds only "Python" and that the hidden "/" is in the chapter's item. It fails on the markup before `db3f6734`; checked by putting the old file back.
- **MINOR, Retry comment:** reworded to "inside the page, clear of both edges", which is what the check asserts.
- **NIT:** the description names the two re-captured gallery files.
- **Older issue, `progress.record` with no rejection handling:** outside this package; listed under "Risks" for a follow-up.
