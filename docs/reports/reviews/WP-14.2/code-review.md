# WP-14.2 code review

Reviewer: `code-reviewer`. First pass on `69e5cb55..209f81ab`: CHANGES REQUIRED, no BLOCKER. Second pass on `69e5cb55..a28ee41a`: CHANGES REQUIRED, no BLOCKER; the two MAJORs were the committed spec and the working tree, both settled in `48659247` and `285eda9f`. Outcomes after each finding.

## First pass

### MAJOR

1. **The range under review was not what would ship**: uncommitted scroll changes in `tests-panel.tsx` and the e2e files, and `uncutTop` with no test of its own.
   - Outcome: committed. The scroll now goes through the pure `completionScroll` (`src/features/workspace/client/completion-scroll.ts`) with 11 unit tests; `uncutTop` is gone.
2. **`209f81ab` replaced four WP-7.5 screenshots** (`home-editor-{failed,no-editor,too-large,unsupported}-768.png`) with no mention.
   - Outcome: restored from `69e5cb55` in `d783f273`.
3. **The new scroll also ran below 768 px**, where plan 2.1 says nothing changes.
   - Outcome: fixed in `ed2c672c`. `TestsPanel` takes `scrollToAction`, `Workspace` passes `!phone`, and below 768 px and in the preview the old order (the line, then the focused summary) stays, with a unit test. The phone branch of `learner-screens-journey` now checks the focused summary is in view (second pass MINOR 1).

### MINOR

1. **`courseLessons` optional; a missing list would throw on render** for a learner.
   - Outcome: fixed. `Workspace`'s props are a union; outside the preview `lesson` must be a `LearnerLesson`, which carries `courseLessons`. The compiler found the two callers.
2. **The lessons-left unit row did not tell first from last unfinished, nor count two.**
   - Outcome: case added (`completedIds` empty, `passedId: "c"`, left 2, target `a`).
3. **The 768 px captures show a scroll the learner did not make.**
   - Outcome: said in the description's Screens section.
4. **`passPassed` unclear.**
   - Outcome: renamed `passKept`.
5. **A bare boolean in `useDeviceCompletions(store, enabled)`.**
   - Outcome: kept; it follows the existing positional `store` argument. The reviewer accepted it.

### NOTE

- "all 1 lessons" for a one-lesson course: listed under Needs the owner with a proposed plural.
- How the block avoids "1 lesson left": in the description.

## Second pass

### MAJOR

1. **The committed spec contradicted the new scroll order** (the lesson-complete line also wins over the end of the block).
   - Outcome: `48659247` (spec-change) commits FR-WSP-24 and 03-experience 6.1 to match. Decision 1 stays under Needs the owner, and the description notes that plan 14 section 2.1 still says the end of the block is in view.
2. **The working tree was not clean**: a Playwright run in progress, uncommitted spec and e2e edits, an `AGENTS.md`, and other packages' screenshots rewritten.
   - Outcome: the spec and e2e edits are committed; other packages' screenshots are restored after every run; `AGENTS.md` is deleted and never committed.

### MINOR

1. **No test would notice `scrollToAction={!phone}` breaking.**
   - Outcome: the phone branch of `learner-screens-journey` asserts the focused summary is in view after the pass.
2. **No 320 px sideways check for the 14.2 states.**
   - Outcome: committed in `course-completion-journey` (every state, after its captures).
3. **Two edge cases of `completionScroll` untested** (`back >= -room.up`, `past === room.down`).
   - Outcome: two tests added.

### NOTE

- The completion journey passes at 1280×900, not an FR-WSP-24 size: accepted by the reviewer, since `completion-in-view-journey` measures the three sizes.
- `pnpm verify` failed for the reviewer with two timing tests in untouched files (`runner.test.ts` NFR-PERF-06, `course-editor.test.tsx`) while my Playwright run loaded the machine (load 14.77); both passed alone. My `verify` was rerun on a quiet machine (description, Evidence).

## Checked, no finding

Attribution clean on all commits; nothing in `src/runtime` or `src/grader` changed; no suppression, skip or `.only`; `settledBox` matches the `rise` keyframes' `translate`; `md:pbe-8` gives enough room for a 44 px row.
