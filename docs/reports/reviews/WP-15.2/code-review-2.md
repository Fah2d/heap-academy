# Code review 2: WP-15.2, leaderboard page

Reviewer: `code-reviewer`, fresh context. Scope: `d8b9b1aa..c6df2cdd` (6 commits) and the description draft. The reviewer works read-only, so the implementer saved this report as the reviewer returned it.

Verdict: **CHANGES REQUIRED**. Round-one findings closed; two new MAJORs from the later fixes.

## Round-one findings

| Round 1 | Status |
|---|---|
| Proxy bypass for every path under the prefix | Closed: only one lower-case 32-hex segment; tests for a deeper path, `a/b` and upper case would fail with the old `startsWith`. |
| User IDs in the admin's browser | Closed: `learnerKey` on the server; the action finds the learner among `admin_leaderboard()`'s rows; tests for the right ID, a raw UUID refused, a removed learner found, no ID or path in the props. |
| Profile line not captured | Closed (`profile-listed-en/ar`, with axe). |
| J-10 tables and leaderboard | Tables closed; the leaderboard check does not bite (MINOR 1). |
| Threat and title IDs | Closed. |
| Name before XP; profile line when listed | Recorded as decisions 3 and 4. |
| U+1D159 | Closed in the app; the database rule waits for the next migration. |

## Findings

**MAJOR** `src/features/leaderboard/components/membership-panel.tsx:186`: `empty:hidden` takes the panel's live region out of the accessibility tree in the not-joined state, so the sentence a join brings appears in a region inserted with its content, which is often read silently (`live-region.tsx:6-8`). Plan 2.4 asks for the join to be announced. jsdom does not apply `:empty`, so no test caught it. Fix: `empty:sr-only`, and an e2e check that the region's `display` is not `none` before a join.

**MAJOR** `src/app/api/leaderboard/picture/[name]/route.ts:9`, `picture-response.ts:38`: the canonical-address check relies on `request.url`, which Next.js 16.5.0 rewrites before the handler (`route-module.js:608` `normalizeCdnUrl`, `:630` `interpolateDynamicPath`). An empty query is dropped, and on Vercel the handler would get a URL rebuilt from the decoded key, so `%30…` would be served and each spelling would be a new cache entry. The journey's check runs on `next start`, which does not rebuild the path. Fix: check in `src/proxy.ts`, which sees the client's URL before routing: any path under the prefix that is not exactly the prefix plus 32 hex answers 404 `no-store`. Test it in `proxy.test.ts`. Not verified on a Vercel deployment.

**MINOR** `e2e/j10-delete-account-journey.spec.ts:210-215`: "gone from the leaderboard" would pass even if the deletion no longer expired the cache: the learner was likely never in the cached list. Show they are in it first (poll a signed-out read), or point to `src/features/profile/server/actions.test.ts:96`.

**MINOR** `e2e/leaderboard-journey.spec.ts:372`: the owner's-table picture check counts `<img>` right after scrolling; a 404 that lands later still passes. Poll for `complete && naturalWidth > 0`.

**MINOR** `src/proxy.ts:146`: `SESSIONLESS_PREFIX` is no longer used by the check; build the pattern from it or drop it.

**MINOR** `src/features/admin/server/leaderboard-actions.ts:35-40`, `src/messages/admin.ts:743`: `not_found` now also covers a learner who left or dropped below 50; "That learner no longer has an account" is then false. Use a neutral sentence.

**MINOR** `src/features/shell/components/site-shell.tsx:79`: `max-sm:order-last` makes the visual order differ from the focus order below 640 px (WCAG 2.4.3, 1.3.2). State the trade-off in decision 5.

**MINOR** `e2e/learner-screens-journey.spec.ts:53`: the comment still says the account group takes the second row.

**MINOR** the description draft: old `standingFailed` and `nameHidden` in the Messages table; "420 px" against 640 px; the route is `[name]`; say the percent-escape check is not verified on the host; the plan 2.5 note and T-29 disagree.

**MINOR** `src/features/leaderboard/components/left-to-right.tsx` now exports `contactLink`; rename the file.

## What holds up

The picture key used the same way in three places, with a test that fails if name matching returns; the canonical check's `%30` and `?r=1` cases and the proxy's deeper-path cases fail if removed; the owner's pictures tied to the cached first 50, with a unit test; the sign-in link, Try again, the mail link, the gallery moving on after a leave, and 768 px dialogs, tested; no skip, `.only`, added timeout, retry or suppression; attribution clean.

## What the reviewer ran

`git log`, `git diff d8b9b1aa..HEAD`, `pnpm typecheck` (clean), `pnpm vitest run` on 56 files (878 tests passed), reads of Next.js 16.5.0's route module and server utilities with a Node simulation of `normalizeCdnUrl` and `interpolateDynamicPath`. Not run: verify, lint, test:db, e2e, anything on Vercel; screenshots not looked at.

## Implementer's response

- MAJOR 1: `empty:sr-only`; the gallery spec and the journey check that the empty region is displayed before a join.
- MAJOR 2: `src/proxy.ts` answers every address under the prefix that is not exactly the prefix and one 32-hex key (read from `request.url` after the origin) 404 `no-store`, with the policy and request ID and no session work; `proxy.test.ts` covers a query string, a percent escape, a trailing slash, a deeper path, upper-case hex, and the canonical address passed on. The route keeps its own check as a backstop. An empty query is dropped from `NextRequest`'s URL too, so `…?` passes as the canonical address: one more spelling, which security review 2 called harmless; the unit cases and spec claims for it were removed. Listed under "Needs the owner" as not verified on the host.
- MINORs: all done as proposed (J-10 polls a signed-out read until the cached list holds the learner; the owner's pictures are polled until loaded; the pattern is built from `SESSIONLESS_PREFIX`; "That learner is no longer in this list. Reload the page."; decision 5 states the focus-order trade-off; the comment, the description and the file name fixed).
