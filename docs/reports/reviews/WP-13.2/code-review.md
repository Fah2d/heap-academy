# WP-13.2 code review, round 1

Reviewer: `code-reviewer`, on `2b74ea90..7cadee75`. The reviewer is read-only; the implementer saved this report as returned, with what was done about each finding.

Verdict: CHANGES REQUIRED

The code looks correct. No blocker. Two MAJOR findings are test gaps around required behaviour.

## Findings

**MAJOR 1** `src/features/catalog/components/lesson-page.tsx:151`: `lessonShown` has no test, and the branch that keeps the footer on the error page is unchecked.
- Why it matters: section 2.7 says the not-found and error pages at a lesson address keep the footer (FR-SYS-03, Must).
- Evidence: the only test caller mocks it (`src/app/footer-slot.test.tsx:9`). The end-to-end test covers only the 404 case.
- What slips through: `return read.ok ? read.value !== null : true` passes every test and hides the footer on the error page.
- Fix: cases in `lesson-page.test.ts` beside `lessonBar`'s: a shown lesson true, a missing lesson false, a failed read false.
- Implementer: fixed in `0a632a16` (also the security review's MINOR 1): four `[FR-SYS-03] lessonShown` tests, including a failed lesson read and a failed course read.

**MAJOR 2** `src/features/workspace/components/workspace.test.tsx:962-1054` with `src/features/workspace/client/stop-face.ts:24`: the timer tests would not notice if the delay stopped applying after the first run.
- What slips through: remove `setLate(false)` from the cleanup and the next run shows Stop at once.
- Smaller gaps: nothing pins `STOP_FACE_DELAY_MS` to 300; returning `late` alone passes.
- Fix: in one mount, run, Stop, run ends; a second run shows no Stop at `STOP_FACE_DELAY_MS - 1` and Stop at the delay.
- Implementer: fixed in `5b0d19c4`: "waits the delay again on the next run, after a run that showed Stop", and "waits the plan's 300 ms". The mutation (no `setLate(false)`) was applied and the new test failed (`× waits the delay again on the next run`), then the file was restored. `going && late` is kept: it is what makes the face drop to Run in the same render that `going` ends, before the cleanup's state update lands; no test isolates it.

**MINOR 1** `e2e/lesson-workspace-journey.spec.ts:266-269`: section 4 asks "Stop appears for a waiting program and focus stays on the button"; the test asserts focus moves to the input line, by `03-experience.md` section 6.3. Focus staying on the button is tested on a runaway loop. Record the conflict.
- Implementer: recorded under "Decisions taken without the owner" and "Needs the owner".

**MINOR 2** `src/app/@footer/[locale]/learn/[course]/[lesson]/page.tsx:9`: the footer comes back only when the database read fails. A crash in the browser, or a later throw in `LessonPage`, shows the error page at the lesson address with no footer. `@bar` has the same limit.
- Implementer: stated as a limit in the description.

**MINOR 3** `workspace.test.tsx:1120`: the title says "a request for input or an error", only input is tested.
- Implementer: fixed in `5b0d19c4`: a separate test for an error that arrives without a press.

**MINOR 4** `src/ui/primitives/tooltip.test.tsx:41`: the hover test waited about 1.5 s of real time.
- Implementer: fixed in `5b0d19c4`: fake timers, `fireEvent` for the pointer, `act` to advance 1.5 s. (`userEvent` with fake timers hung every test in the file, so the events are fired directly.)

**MINOR 5** `src/ui/primitives/tooltip.tsx:42`: `offset={6}` is a raw pixel value.
- Implementer: fixed in `5b0d19c4`: recorded in `DESIGN.md` section 4.5 ("6 px from its control"), with a comment that React Aria takes the gap as a number of pixels, not a length.

**MINOR 6** `src/ui/primitives/button.tsx:60` and `:85`: ghost buttons no longer draw the `--border` edge when disabled or pending, everywhere, including the admin content tree and the profile picture.
- Implementer: named in the description (decision 4).

**MINOR 7** `src/messages/ar.json:394` and `console-panel.tsx`: two fixes beyond section 2 (the Arabic Tab key's name, the prompt set left to right). The Tab name had no unit test; section 5 requires the changed Arabic string in the description.
- Implementer: `symbol-row.test.tsx` now checks, in both languages, that a key that shows a word has it in its name (`5b0d19c4`; it fails on the old Arabic). The string is in the description's message table.

**MINOR 8** `docs/spec/10-redesign-plan.md:79`: "section 2.2" and "section 2.4" read as sections of file 10.
- Implementer: fixed in `5b0d19c4`; each names `13-lesson-declutter-plan.md`.

**MINOR 9** (not in the range): the description and the committed captures did not exist yet; about 400 screenshots of earlier packages were overwritten in the worktree by an end-to-end run.
- Implementer: the description and `docs/reports/screens/WP-13.2/` are committed; the other packages' screenshots were restored, not committed.

## Checked and found sound

- `git diff 2b74ea90..HEAD --stat -- src/runtime src/grader` printed nothing.
- All commits `Author: Fahad`; no AI attribution, suppression, `.skip`, `.only` or retry.
- Stop button: one element, pending before the delay, `aria-keyshortcuts` only while Run, focus kept. A tooltip open when Run turns to Stop is closed by React Aria's key-down and pointer-down handlers.
- Output area: sticky once opened; dropping `setOutputOpened` from `press`, dropping `tab === "tests"`, or making it un-sticky each fails a test. The phone root has no `data-output`; the collapsed tokens apply only inside the 48rem media query.
- Footer slot mirrors `@bar`, including `[...rest]`, so a move inside the app brings the footer back.
- No existing test weakened. Logical properties only; every word from the catalog.

## What the reviewer ran

- `pnpm verify`: passed once another Vitest process released `coverage/` (209 files, 3893 tests). During the contention, `runner.test.ts` (550 ms against 500 ms) and `lesson-editor.test.tsx` (5 s timeout) failed and passed alone.
- `workspace.test.tsx` verbose: every new test passed.
- Not run: `pnpm test:e2e`, `pnpm test:db`; captures not looked at; tooltip placement in a scrolled `main` not verified.
