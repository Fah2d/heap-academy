# WP-13.2 security review, round 1

Reviewer: `security-reviewer`, on `2b74ea90..7cadee75` (the tip at the time of review). The reviewer is read-only; the implementer saved this report as returned.

Verdict: APPROVE

The change opens no new way for solutions, wrong answers or drafts to reach the browser. It adds no inline script or style, no dependency and no secret. Nothing in `src/runtime` or `src/grader` changed.

## Findings

**MINOR 1: `lessonShown` has no test proving it never throws**
- Where: `src/features/catalog/components/lesson-page.tsx:151`, `src/app/footer-slot.test.tsx:9`.
- Threat: none in the threat table; availability and error handling.
- Risk: like the bar slot, the footer slot has no error boundary. If `lessonShown` ever threw (for example after a later edit adds an unguarded call after the read), the global error page would replace the whole document instead of the normal 500 error page.
- Evidence: the code is correct today. It returns `read.ok && read.value !== null`, and `publishedLesson` and `publishedCourse` wrap their queries in `settle` (`src/content/published.ts`). But `footer-slot.test.tsx` mocks `lessonShown`, and `lesson-page.test.ts` tests only `lessonBar` ("is null when the read fails", line 198). Nothing runs the real `lessonShown` against a failed read or a lesson the workspace cannot show.
- Fix: in `lesson-page.test.ts`, add `lessonShown` cases matching the `lessonBar` ones at lines 193 to 211.
- Implementer: fixed. Four `[FR-SYS-03] lessonShown` tests: a shown lesson, an unknown address, a failed lesson or course read, and a lesson the workspace cannot show.

**MINOR 2 (predates this change; now covers four more files): the boundary test checks only slot files that import the catalog**
- Where: `src/features/catalog/reads-only-content.test.ts:103` and `:161`.
- Threat: T-21.
- Risk: `routes` includes only `src/app` files that import `@/features/catalog`. So `@footer/default.tsx`, `@footer/[...rest]/page.tsx` and `@footer/[locale]/page.tsx`, which import only the shell, are never checked, and neither are the matching `@bar` files. A frame that renders on every page could import a session client and this test would not fail.
- Evidence: the new allowance is exact (`allowed[name]` must equal `["@/features/shell"]`), and the only footer file in scope imports exactly the catalog and the shell. The change does not weaken the test; the blind spot was already there.
- Fix (separate package): scan every file under `src/app/@bar` and `src/app/@footer` whether or not it imports the catalog.
- Implementer: not fixed here; listed under "Needs the owner".

## What was checked and found sound

- No new data path: `lessonShown` returns only a boolean to a server component. `SiteFooter` takes no props. `readLesson` is the same per-request cached public read with no session that the page and the bar use, so the slot adds no query (T-25).
- No draft or not-found oracle: a draft or unpublished lesson resolves to `null` like an unknown address, so it gets the same footer and the same not-found page. Admin addresses fall to `@footer/[...rest]`, mirroring `@bar`.
- Failure handling matches the bar slot: on a failed read the bar shows the site bar and the footer the site footer; the page throws to the error page.
- The development-only footer page is not in production builds: `page.dev.tsx` is excluded by `src/infrastructure/env/page-extensions.ts`.
- Tooltip: its text comes only from the message catalog. It renders on the client only, inside `#main`. Positioning uses React Aria's style property, which the existing `style-src-attr 'unsafe-inline'` already allows; `style-src` stays `'self' 'nonce-…'`. No `dangerouslySetInnerHTML`, `eval`, `new Function` or `style=` in a changed file.
- Learner input (T-07): the program's prompt is still React text, inside `<span dir="ltr">`. The injection test still asserts the markup appears as text and `expectInert`.
- Run and Stop: the single button sends only the existing `RUN` and `STOP` events, gated by `canPress` and `canStop`. The statechart is untouched.
- Boundary unchanged: no change in `package.json`, `pnpm-lock.yaml`, `.github`, `supabase`, `src/infrastructure`, `src/content`, `src/features/admin` or `src/app/admin`. No secret, logging, storage, `fetch`, `postMessage` or `innerHTML` in added lines.

## What the reviewer ran

- `git diff 2b74ea90..HEAD --stat -- src/runtime src/grader package.json pnpm-lock.yaml .github supabase …`: empty.
- `pnpm verify`: format, lint, typecheck and attribution passed; 3891 passed, 2 failed under load (`src/grader/node-runner/runner.test.ts` 662 ms against a 500 ms limit; `src/features/admin/components/course-editor.test.tsx` timed out at 5000 ms). Neither file is in the diff; both passed alone (38 of 38). The implementer's own `pnpm verify` runs passed in full (see the description).
- Targeted tests (boundary test, `src/app`, tooltip, button, shell, workspace, `src/infrastructure/http` headers): 29 files, 504 passed.
- T-21 canary, `e2e/canary-journey.spec.ts --project=stack`, against the local stack and this worktree's production build: 4 passed (the first attempt lacked the local publishable key).

## Not checked

- Deployed headers and firewall (`pnpm infra:verify`); Vercel and Supabase provider settings.
- The other end-to-end journeys; no outage test covers a lesson address with the footer slot.
- `pnpm test:db`: no migration or policy changed.
