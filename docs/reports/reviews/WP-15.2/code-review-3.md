# Code review 3: WP-15.2, leaderboard page

Reviewer: `code-reviewer`, fresh context, read-only. Scope: `d8b9b1aa..feb7d8a4`, focused on `580894a2`, `8b1dd8d3`, `c15b3da1`, `feb7d8a4`, and the description draft. The implementer saved this report as the reviewer returned it, shortened in its tables.

Verdict: **CHANGES REQUIRED**. The code looks right; round 2's MAJORs are closed with tests that would catch a revert; the new phone header leaves the workspace's header alone. One MAJOR (evidence older than the last code commit), six MINORs.

## Round-two findings

All closed: `empty:sr-only` with e2e checks that the empty region is displayed; the proxy answers every non-canonical picture address, with tests that fail under three wrong versions; J-10 polls a signed-out read until the cached list holds the learner; the owner's pictures polled until loaded; the pattern built from `SESSIONLESS_PREFIX`; the neutral not-found sentence; decision 5 states the focus-order trade-off; the comment, the description points and the file name.

## Findings

**MAJOR** the description: the e2e run it cited was on `580894a2`, described as the last code commit, but `feb7d8a4` changed `site-shell.tsx`, `account-control.tsx`, `membership-panel.tsx`, `leaderboard-gallery.tsx` and two specs; the `pnpm verify` output predates `feb7d8a4`; the committed `header-learner-en-320.png` showed the old three-row header; the new row assertions were not yet shown to pass. Other packages' captures (WP-1.4, WP-10.1) are now out of date because the header changed on every page below 640 px. Fix: paste the new run's e2e and verify output, commit the new captures, look at the headers again, and say whether the other packages' captures are re-committed.

**MINOR** `membership-panel.tsx:195`: hiding Join after `not_signed_in` has no test, nor the bare-notice return; removing Join drops keyboard focus to the body. Add tests, and keep focus somewhere stable or note it in decision 11.

**MINOR** `leaderboard-journey.spec.ts:264-282`: the row assertions never place the language switch. Assert its top equals the pages' top below 640 px.

**MINOR** `site-shell.tsx:44,91-95`: the zero-height break forms its own flex line, so the 4 px row gap applies twice (8 px between the phone rows). Check and accept, or remove one gap.

**MINOR** `03-experience.md:56`: the 320 px exception sits after the "proposed" marker; the spec-change list does not name the two-row layout and the exception.

**MINOR** `account-control.tsx:21-23`: the 8 px gap applies to the workspace's account control too, while the description says the workspace's bar is unchanged. Say so in decision 5, or scope it.

**MINOR** `leaderboard-gallery.spec.ts:250-258` and the description: the gallery dropping the viewer after a leave has no assertion; "## Reviews" appears twice; the reviews line says no third code review was run.

## Checked, no defect

The workspace's header is unaffected (the compiled variants apply only with `[data-site-bar]`, which only `SiteBar` renders); an empty language-switch wrapper on pages without a switch is invisible; the `headerOnOneRow` filter removes only the hidden break; the tab order is unchanged; the proxy's 404 goes through `finish`; no skip, `.only`, raised timeout, retry, suppression, user-facing literal or physical property; attribution clean.

## What the reviewer ran

`git log`, `git diff c6df2cdd..HEAD`, `git show --stat feb7d8a4`, `pnpm typecheck` (clean), `pnpm vitest run` on 26 files (301 passed), eslint and prettier on the changed files, `check-attribution --branch` (exit 0), reads of the compiled CSS and of Next.js 16.5.0 routing. Not run: verify, test:db, e2e; the new captures; anything on Vercel.

## Implementer's response (in `1900fd8d` and `112d00a1` and the description)

- MAJOR: the description now cites the full run on `feb7d8a4` and a rerun of the leaderboard journey and gallery on `1900fd8d` (all 56 passed), with `pnpm verify` on `1900fd8d`; the WP-15.2 captures from those runs are committed (`112d00a1`) and were looked at (`header-learner-en-320` and `header-learner-ar-375` are two rows; `header-learner-ar-320` three, the stated exception). Other packages' captures are not re-committed: they are those packages' records; the description says their phone headers are now out of date.
- MINORs: tests for Join gone after the sign-in ended (unit and gallery), the bare notice (unit), the language switch on the phones' second row (journey), the gallery's leave (gallery spec); the focus loss and the 8 px row gap and the workspace's account gap stated in decisions 5 and 11; the spec marker and the spec-change list fixed; the duplicate heading removed and the reviews line updated.
