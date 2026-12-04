# WP-10.2 security review 2

Reviewer: `security-reviewer`, range `e0520a7..b413e231` (fixes reviewed: `a7cadd0a..b413e231`), 2026-12-04. The reviewer works read-only; the implementer saved this report as returned.

Verdict: CHANGES REQUIRED. No blocker, no major. Two minors.

## Round 1 findings: are the answers true?

**MINOR 1, `supabase/.temp/`: fixed.**
- No commit in `e0520a7..HEAD` touches `supabase/.temp`. `git log --oneline --name-status e0520a7..HEAD -- supabase/.temp` prints nothing.
- No ref in the repository touches it either: `git log --all --oneline -- supabase/.temp` prints nothing.
- `git ls-files supabase/.temp` prints nothing.
- `.gitignore:30` has `supabase/.temp/`, added in `5cc979b5`. `git check-ignore -v` matches both `supabase/.temp/project-ref` and `supabase/.temp/cli-latest` to that line.

**MINOR 2, autorun where Python cannot run: mostly fixed. The e2e half is weaker than it claims (new MINOR 2 below).**
- **The observer fix is in.** `home-editor.tsx:150-173` returns early when `supported === false` and lists `supported` among the effect's inputs.
- **What happens during hydration:** the server value is `undefined`, so an observer can be attached for a moment. When the value turns `false`, the effect's cleanup disconnects it.
- **A second guard still holds:** `enabled: started && supported === true` (`home-editor.tsx:191`). Even if the typing finished, no worker would start.
- **The unit test covers it.** `home-editor.test.tsx`, "watches nothing and types nothing in a browser that cannot run Python", loads a fresh module and checks that no observer is made and that `enabled` is never true.
- **The e2e test does not prove the claim.** It only waits for `networkidle`. See MINOR 2.

**MINOR 3, comments: fixed.**
- The comment at `home-editor.tsx:95-103` and the header of `home-editor.test.tsx` now say Python is fetched when the typed program runs on its own.
- The header of `e2e/home-editor-journey.spec.ts` says the same.

**NIT 1, dead `SKIP` / `skipped`: fixed.**
- Both were removed from `hero-typing.ts`, along with their test.
- The `never` check still makes the switch exhaustive.

## Points raised for this round

**Autorun path (`home-editor.tsx`).**
- **What runs is the fixed program.** A finished typing calls `runNow.current()`, which is `run()` with `code`. `edit()` still exits early while typing (`:206-208`), so `code` is `HOME_PROGRAM` when the typing finishes.
- **No double run.** Run during the typing sends INTERRUPT, so the typing never reaches `finished`. The new test "Run during the typing ends it…" checks this, and also that no timer is left.
- **No change to the runtime or the CSP** in this range.

**`sql()` cleanup (`e2e/learner-screens-journey.spec.ts:162-166` and `:224-236`).**
- **The addresses contain nothing from outside.** They are built only from literals, the constant `LOCALES` (`["en","ar"]`, `:24`) and hex from `randomUUID()`: `screens-<16 hex>@example.test` and `screens-code-<en|ar>-<12 hex>@example.test`.
- **The statements are exact.** They are `delete from auth.users where email = '<that>'` and `email in ('<en>', '<ar>')`. Exact matches only, with no `like` and no pattern, so they can only hit rows made by that run.
- **Only the local database is reached.** `sql()` runs `docker exec` into the fixed local container `supabase_db_heap-academy` (`e2e/admin-helpers.ts:13-25`).
- **Parallel workers are safe.** Each worker builds its own addresses and deletes only those.

**Signed-in wait (`e2e/sign-in-helpers.ts:58-73`).**
- It now waits for `banner > link "Profile"`. Only `ProfileNavLink` renders that link, and only for a signed-in learner, so it is still a real signed-in signal.
- No security check got weaker. The journeys that click Sign out (`sign-in-journey.spec.ts:34-36, 75`, `progress-journey.spec.ts:150`, `admin-gate-journey.spec.ts:133`) run at desktop width, where Sign out is still in the header.

**Rest of the range.**
- No `dangerouslySetInnerHTML`, `innerHTML`, `eval`, `new Function`, new URLs, `process.env` or logging appear in any added line under `src` or `e2e`.
- No change to dependencies, the lockfile, workflows, migrations or headers.
- The message changes are plain strings with ICU number arguments.

## Findings

**MINOR 1** `src/features/auth/components/account-control.tsx:21-25`, together with `src/features/profile/components/profile-page.tsx:33-35`. Requirement: FR-AUTH-05; `docs/spec/03-experience.md:51`.
- **Risk:** below 640 px the only Sign out is on `/profile`. That page throws to the shared error page when the profile or the published course list cannot be read. During an outage, someone on a shared phone held upright cannot end the session from the app.
- **Spec:** `03-experience.md:51` lists the learner's menu as "Profile, Sign out". This change departs from that without a `spec-change`.
- **Untested:** no test signs out at phone width through Profile.
- **Not affected:** the session is still ended on the server when Sign out is used. A phone turned sideways still shows it.
- **Fix:** keep Sign out reachable at every width (a compact header menu, or Sign out on the error page for a signed-in learner), or propose the spec change and have the owner accept the outage gap. Add a phone test.

**MINOR 2** `e2e/home-editor-journey.spec.ts:259-275`. Requirement: FR-SYS-02 (round 1 MINOR 2).
- **What the test claims:** that Python is never fetched where it cannot run.
- **Why it cannot catch the failure:** it asserts after `networkidle`, about 500 ms after the page goes quiet, and never brings the hero area into view. The typing takes 96 × 45 ms = 4320 ms after the hero is in view. A regression that typed and ran would fetch `/_runtime/` after the assertion.
- **What still protects it:** the unit test above, and the `enabled` guard.
- **Fix:** scroll the notice into view, install Playwright's clock before `goto`, run it past the typing time, then assert that `requests` is empty.

## What the reviewer ran
- `pnpm verify` (with `pipefail`) exited 0: 189 test files, 3208 tests passed.
- The `git log` / `git ls-files` / `git check-ignore` checks above for `supabase/.temp`.
- `git diff a7cadd0a..HEAD` read over `src`, `e2e` and `.gitignore`. Added lines scanned for `dangerouslySetInnerHTML|innerHTML|https?://|eval\(|new Function|console\.|process\.env`: no matches.
- `grep` for every place `SignOutForm` is rendered, and for every e2e test that signs out.
- A `node -e` count of `HOME_PROGRAM.length` (96).

## Not checked by the reviewer
- The Playwright suites, as instructed.
- `pnpm test:db`; no migrations changed.
- `pnpm infra:verify` and the T-21 canary.
- The real bandwidth or cost of the automatic Pyodide download.

## What was done

- **MINOR 1:** Sign out is back in the header at every width, as `03-experience.md` lists it (`account-control.tsx` restored to `e0520a7`). The unit test now fails if the Sign out button sits inside any hidden-class wrapper. This reverses design review 1's MINOR 10, so the signed-in header takes two rows at 375 px again. That is recorded as a decision: the spec, and a way out during an outage, rank above one header row.
- **MINOR 2:** first fixed with Playwright's clock (`ad4845a4`). Code review 2 then showed that the e2e cannot see this property at all. Every `/_runtime/` request comes from inside the worker, which the test removes. And the notice replaces the editor, so `data-typing` cannot appear either. The clock, `networkidle` and the request assertion were removed. The test now asserts what it can see: the notice and no Run. A comment points to the unit test that holds the property: a fresh module with no Worker, no observer made, and `enabled` never true.
