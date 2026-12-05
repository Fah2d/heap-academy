# WP-11.1 code review 1

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-05
- Range: `a44a9c53..bbead2de` (1 commit, `e2e/canary-journey.spec.ts` only)
- Verdict: **APPROVE**. No BLOCKER, no MAJOR, three MINORs.

## Report

The diagnosis is right, the fix removes the cause, and T-21 is not weakened. I found no blocker. Two Done-when lines still need evidence in the pull request, and I could not run them myself (see the end).

**1. The diagnosis matches the code and the running server.**
- **Playwright 1.65.1 keeps cookies.** A request context stores every `Set-Cookie` it receives: `coreBundle.js:28271-28279` calls `this.addCookies(...)` on each answer.
- **next-intl 4.16.2 sets the cookie on an /ar answer.** `syncCookie.js` writes `NEXT_LOCALE` when the cookie is missing and the browser's language (none for this client, so English) differs from the address's.
- **With that cookie, an unprefixed address redirects to /ar.** The cookie is the second way the locale is chosen (`resolveLocale.js`), and `middleware.js:152` sends an unprefixed address to the prefixed one.
- **The server confirms it.** These ran against the local stack server on port 3100, served from this worktree:
  ```
  GET /ar/privacy                        -> 200, set-cookie: NEXT_LOCALE=ar; Max-Age=31536000
  GET /privacy  (Cookie: NEXT_LOCALE=ar) -> 307, location: /ar/privacy
  ```
- **Why the old poll looked healthy.** It followed redirects (20 by default). After the first /ar answer, the two English entries really reported the Arabic pages. A client that names no language gets `NEXT_LOCALE=en` on an English page, but every /ar answer overwrites it, and once it holds `ar` no answer changes it back. So within one or two polls the poll was waiting for the Arabic list only.
- **Why the guest walk then failed.** The walk clears the cookie before each page (`e2e/canary-journey.spec.ts:384`). The English course list is a separate cached entry with its own one-minute clock (`src/content/published.ts:356-374`). The course page answers not-found while that list lacks the course (`published.ts:421-430`). This fits all the reported facts: the failure depends on timing (#37 passed), and the signed-in walk passes because it runs later.
- **The product is fine.** Not-found for up to a minute is the designed cache window (FR-ADM-11), the same for every visitor. The fix belongs in the test.

**2. The fix is complete and nothing is weakened.**
- **Same check as before.** The same four addresses, the same `ON_SITE_MS` timeout, the same 1 s interval, the same `[200, 200, 200, 200]` expectation, and no retry.
- **One clean context per address.** Each address is asked in its own context, disposed in `finally` (`e2e/canary-journey.spec.ts:210-217`). No cookie can carry over, and the context sends no language header, so an unprefixed address means English.
- **`maxRedirects: 0` works as intended.** `coreBundle.js:28089-28090` turns 0 into -1, so the redirect branch at 28280 is skipped and the 3xx comes back as the answer; nothing throws. The WP-7.1 review (`docs/reports/reviews/WP-7.1/code-review-1.md:11`) saw the same: it returned the bare 307.
- **The poll is now stricter.** A redirect is no longer counted as 200. If someone goes back to a shared context, the English entries come back 307 and the hook fails at its timeout instead of passing on the Arabic page.

**3. No other e2e file has this defect.**
- `e2e/stack-course.ts:101-110` (`onSite`) polls unprefixed addresses only.
- `e2e/arabic-content-journey.spec.ts:205-216` checks English first, then polls /ar with the same context. It never relies on an unprefixed address after that.
- `e2e/j15-admin-edits-content-journey.spec.ts:258-273` visits English first, then /ar, then closes the guest context.
- `e2e/locale.spec.ts:113-116` and `e2e/learner-screens-journey.spec.ts:39` always use prefixed addresses. `e2e/j14-arabic-learner-journey.spec.ts` relies on the cookie on purpose.
- No project shares a `storageState`. Both copies (`course-structure-journey.spec.ts:64`, `lesson-editor-journey.spec.ts:111`) come from admin contexts that never open /ar.

**4. Code quality is fine.** The comment says why. The context is disposed. Formatting, lint, types and the attribution check pass. The commit's author and committer are the owner, with no trailer.

## Findings

- **MINOR**, commit bbead2de (message): the cause is explained but the commit has no tool output, and the work package's first Done-when line asks for "the cause is named with evidence". **Fix:** paste into the pull request description the `curl` lines above, the `syncCookie.js` / `middleware.js:152` references, and the `--repeat-each 5` and full `pnpm test:e2e` output.
- **MINOR**, outside this package: my first `pnpm verify` run failed with three unit-test timeouts at 5000 ms, including `src/features/admin/components/course-editor.test.tsx:118` and `src/features/admin/components/lesson-editor.test.tsx:371`. The machine was busy: an e2e run with three `next-server` processes was going in this worktree. A second run passed: `Test Files 195 passed (195)`, `Tests 3344 passed (3344)`. This diff touches only an e2e file, so it did not cause this. But `.claude/rules/testing.md` treats a flaky test as a defect, so the owner should hear about it.
- **MINOR**, outside this package, `src/messages/routing.ts:13-15`: the comment says the cookie is written only when the address's language differs from the browser's. A client that names no language still gets `NEXT_LOCALE=en` on an English page (`GET /privacy` with no header gave `set-cookie: NEXT_LOCALE=en`). The privacy table (`docs/spec/06-security-privacy.md:180`) is not contradicted, but the comment is imprecise. Also, `Accept-Language: ar` sends an unprefixed address to /ar (307). The new poll avoids that because its context sends no language header.

## What I did not check

- I did not run `pnpm test:e2e --project stack -g canary --repeat-each 5` or the full `pnpm test:e2e`. Another e2e run was already using port 3100 and the shared local database from this worktree. Those two Done-when lines need pasted output before merge.
- I did not try to reproduce the original failure on the old commit, and I did not look at the CI logs for PR #38.

## Disposition (implementer)

- MINOR 1: done. The description carries the evidence, the reproduction before and after the fix, and the two Done-when runs.
- MINOR 2: listed for the owner under "Needs the owner". Not caused by this diff.
- MINOR 3: listed for the owner under "Needs the owner". `src/messages/routing.ts` is outside this package.
