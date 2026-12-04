# WP-10.2 security review 1

Reviewer: `security-reviewer`, range `e0520a7..00435e7` (before `37e176c`), 2026-12-04.

Verdict: CHANGES REQUIRED. No blocker, no major. Three minors and one nit.

## Answers

**1. Autorun: no.**
- **Only the fixed program runs.** The autorun calls the same `run()` as the Run button (`home-editor.tsx:214`), and `run()` reads the `code` state. Only `edit()` can change `code`, and `edit()` exits early while typing is waiting or running (`home-editor.tsx:205-206`). So when the typing finishes, `code` is always `HOME_PROGRAM`, which this range does not change.
- **Dropped or dictated text cannot get in.** These can change what the editor shows without a key, click or focus, but they do not reach `code`. The next tick or the finish puts the editor back.
- **Code still runs only in the worker.** The run goes through `dispatch({type:"RUN"})` and `useRuntime` to the worker controller. `src/runtime` has no changes in this range.
- **No Python where the browser cannot run it.** The worker is only enabled when Python is supported (`enabled: started && supported === true`, `home-editor.tsx:191`). If the browser has no Worker or WebAssembly, a finished typing only sets local state.
- **It plays once per page load**, because of the module-level `typingPlayed` flag.
- **Input:** the stdin box sits outside the area that stops the typing, so a visitor can type input before the autorun. That is only their own input going to the worker.

**2. HTML injection: no.**
- There are two `t.rich` call sites: `lesson-nav.tsx:30` and `profile-view.tsx:57`. Each passes a lesson title or a time zone only as a value, never as part of the message text.
- Checked with next-intl and `renderToStaticMarkup`. Hostile values came out escaped, for example `&lt;/title&gt;&lt;b&gt;x&lt;/b&gt;` and `&lt;script&gt;alert(1)&lt;/script&gt;`.
- `t.markup` is used only in the e2e tests, to build accessible names.
- No `dangerouslySetInnerHTML` or `innerHTML` was added anywhere in `src` or `e2e`.

**3. What reaches the browser: nothing that should not.**
- **Lesson bar:** it gets the chapter title and language, the lesson's place, and the course's `{id, slug}` list. All of it comes from `publishedCourse` in `src/content`, which is unchanged, and the course cards already send the same lesson list.
- **Tests panel:** it only changes the timing of results the client already has.
- **No outside resources:** no new URLs, no third-party resources, and no CSP change (`security-headers.ts` is untouched). The new fonts are `local()` only. The SVG has no script or links. Course links use slugs that the database limits to `^[a-z0-9]+(-[a-z0-9]+)*$`.
- **One new request:** the same-origin Pyodide download now starts without a click, as soon as the hero has been seen. `connect-src 'self'` still covers it. The redesign spec (section 2) allows this.

**4. Test helpers: local data only.**
- `sql()` runs `docker exec` into the fixed local container `supabase_db_heap-academy` (`e2e/admin-helpers.ts:13`).
- The delete at `e2e/learner-screens-journey.spec.ts:149` targets one generated `screens-<uuid>@example.test` address, with no outside input in the statement.
- The mail catcher is on 127.0.0.1.

## Findings

**MINOR 1** `supabase/.temp/cli-latest` (added in faec0d00). Threat: secrets.
- **Risk:** `supabase/.temp/` is not in any `.gitignore`. After `supabase link`, the CLI writes `project-ref`, `pooler-url` and similar files there. The next broad `git add` would commit the production project ref and database host.
- **Evidence:** `git ls-files supabase/.temp` lists the file, and grepping `.gitignore` for `temp` finds nothing.
- **Fix:** remove the file and add `supabase/.temp/` to `.gitignore`.

**MINOR 2** `src/features/workspace/components/home-editor.tsx:147-164` and `:191`. Requirement: FR-SYS-02.
- **Risk:** only the `enabled` check stops the autorun from starting Python in a browser without Worker or WebAssembly. No test covers that. The unit test `home-editor.test.tsx:159` never brings the editor into view; the e2e test `e2e/home-editor-journey.spec.ts:228` never checks for a `/_runtime/` request.
- **Related:** during real hydration, the in-view observer attaches to the section rendered before support is known. When the section is swapped for the notice, the observer is not disconnected. Harmless today because a detached element never comes into view, but nothing tests it.
- **Fix:** in the e2e unsupported test, record requests, wait past the typing time, and assert none match `/_runtime/`. Also disconnect the observer when `supported` turns false.

**MINOR 3** `home-editor.tsx:96-101` and the header comment of `home-editor.test.tsx:14-17`.
- **Problem:** both still say Python is fetched only on the first Run or edit. It now downloads (about 5.5 MB, same origin) for any visitor who sees the hero, once the typing ends.
- **Fix:** correct the comments. The owner may also want to confirm the egress cost in `07-operations.md`. That is a cost question, not a security one.

**NIT 1** `src/features/workspace/client/hero-typing.ts:19-20, 26, 46-47`.
- **Problem:** the `SKIP` event and the `skipped` phase are never sent. The cases its comment describes leave `typing` undefined instead. Dead code under rule 3.
- **Fix:** remove them.

## What the reviewer ran
- `pnpm verify` exited 0: 189 test files, 3200 tests passed.
- The next-intl `t.rich` escaping check, run inline with `node`, with no files added.
- Greps for `rich`, `markup` and `innerHTML`, for new URLs and resources, for analytics calls in the workspace and runtime, and for any config, CSP or dependency changes.

## Not checked by the reviewer
- The Playwright suites and `pnpm test:db`; the range touches no migrations.
- `pnpm infra:verify` or the T-21 canary.
- The real bandwidth or cost of the automatic Pyodide download in production.

## What was done

Commits after the rebase onto `e0520a7`.

- **MINOR 1, `supabase/.temp/cli-latest`:** removed from history. A fixup was squashed into the commit that added it, now `5cc979b5`. `supabase/.temp/` is in `.gitignore`. `git log --all -- supabase/.temp/cli-latest` prints nothing.
- **MINOR 2, the autorun where Python cannot run:**
  - The in-view effect returns early when `supported` is false, and depends on `supported`. So the observer is disconnected when the section turns into the notice (`6df4e1c6`).
  - A unit test with a fresh module and no Worker checks that no observer is made.
  - The e2e unsupported test records every request, waits for the network to go idle, and asserts no `/_runtime/` request was made (`a70b329b`).
- **MINOR 3, comments:** corrected in `6df4e1c6` and `a70b329b`. The egress cost is under "Needs the owner" in the pull request description.
- **NIT 1, dead `SKIP` and `skipped`:** removed in `6df4e1c6`.
