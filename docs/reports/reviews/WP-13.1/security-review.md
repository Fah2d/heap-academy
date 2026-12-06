# WP-13.1 security review, round 1

Reviewer: `security-reviewer`, on `7d83bf26..ab2f6e1b`. The reviewer is read-only; the implementer saved this report as returned.

Verdict: CHANGES REQUIRED

No way to inject script, no non-https link, and no admin-only data reaching a learner page. One threat test does not cover the new rendering paths, which is MAJOR under the review rules.

## Findings

**MAJOR 1**: `src/features/workspace/components/lesson-content.test.tsx:112`, T-06 / NFR-SEC-07
- Attack: an owner, or a hijacked owner session, saves a lesson that puts a payload inside one of the three new rendering paths: an output fence after a Python fence; a `## Your task` section, drawn by `TaskSection`; the target line, a paragraph of one inline code run.
- Evidence: reading the code, all three are safe. They render as React text children (`{output.text}`, `{target}`) or through the existing `Inlines` allowlist. But the T-06 fixture test only runs `MALICIOUS` through the default lesson path. Its tag allowlist has no `SECTION`, so no fixture has ever reached `TaskSection`.
- Fix: add three `it.each(MALICIOUS)` cases (under a task heading, as an output fence, as a target line), add `SECTION` to the allowlist, and keep the `on*`, `style` and `https://` assertions.

No BLOCKER findings.

Observations (not security findings):
- `pnpm verify` exited 1 during the review: six tests failed in files this change does not touch (`lesson-editor.test.tsx`, `course-editor.test.tsx` 5 s timeouts, `runner.test.ts` NFR-PERF-06 at 11238 ms). All 113 tests in those files pass alone; the failures look load-related.
- `src/domain/workspace/neighbours.ts:1-3` still says the workspace disables previous and next at the ends of a course.

## Confirmed from the diff
- No changes in `supabase/`, `src/app/`, `src/runtime/`, `src/infrastructure/`, `src/grader/`, `src/domain/`, `src/features/admin/server/`, `src/features/catalog/`, `next.config.*`, the proxy, `package.json`, `pnpm-lock.yaml`, or `.github/`.
- No raw HTML sink added; `react/no-danger` and `RAW_HTML_SELECTORS` cover all of `src`, and lint passed.
- `src/content/markdown/structure.ts` imports nothing and only reads the parsed tree. Fence languages are still filtered by the `LANGUAGE` regex in `parse.ts` and reach the page only as text.
- The copy control and its clipboard write are deleted, and `BUTTON` left the T-06 tag allowlist.
- The admin preview still renders on the server through `renderMarkdown`, with the `admin` access level and a size cap.
- T-21: the next-lesson action uses the `lesson.neighbours` the client already received, and is null when previewing.
- The new e2e spec writes rows with `sql()` against the local container only, with constant values.

## Resolution (implementer)
- MAJOR 1: fixed in `19f73302`. `expectInert` is shared by four `it.each(MALICIOUS)` groups: the default path, under `## Your task`, as a program's output, and as the task's target line; `SECTION` is allowed. 125 tests in the file pass.
- `neighbours.ts` comment: fixed in `19f73302`.
- The load-related unit failures happened while the e2e production build ran beside the review; `pnpm verify` passes when run alone (see the description).

# Round 2

Reviewer: `security-reviewer`, on `ab2f6e1b..d0bd7f80`.

Verdict: APPROVE

- MAJOR 1 resolved. `expectInert` holds the tag allowlist with `SECTION` and keeps the `on*`, `style` and `https://` checks. `it.each(MALICIOUS)` runs the default path, the payload under `## Your task`, as a program's output, and as the task's target line. Each new group first asserts that its path rendered, so none can pass vacuously. At `d0bd7f80` the file passed 128 of 128; 108 `[T-06] ... inert` tests, 27 fixtures times 4 groups.
- The rest of the range opens no new T-06 or T-21 path: spacing classes, the title heading choice, responsive padding, a `smallCode` class flag, a link class refactor, a column layout for previous and next, a hint colour, the `neighbours.ts` comment. No HTML sink, no new data to the client, no change in `supabase/`, `src/app/`, `src/runtime/`, `src/infrastructure/`, the admin server code, headers, dependencies or workflows.
- Not run this round, as asked: `pnpm verify` and e2e. Round 1's note on load-related unit failures stands for the owner.
