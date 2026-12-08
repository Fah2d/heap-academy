# WP-14.2 design review

Reviewer: `design-reviewer`. First pass on `69e5cb55..209f81ab` with `docs/reports/screens/WP-14.2/`: CHANGES REQUIRED, two BLOCKERs. Second pass on `69e5cb55..a28ee41a`: both first-pass BLOCKERs resolved on screen; CHANGES REQUIRED for the description (written after the review) and the working tree. Outcomes after each finding.

## First pass

### BLOCKER

1. **At 1024×768 with four tests the lesson-complete line scrolled out of view**, and the e2e check that guarded it had been removed.
   - Outcome: fixed. The scroll brings the end of the block in, then the lesson-complete line, then the action (`completionScroll`), measured without the rise's `translate`, which had left the line 8 px cut. The line's in-view check is back in `learner-screens-journey`. `completion-in-view-journey` checks the line's and the action's boxes at all 18 cases, and `course-completion-journey` does so after every pass. Recorded as decision 1 for the owner.
2. **No description, no Delivery Gate, no evidence.**
   - Outcome: written in `docs/reports/pull-requests/wp/14.2-completion.md`, from real output.

### MINOR

1. **Text cut in half under the tab bar.**
   - Outcome: fixed. The panel scrolls past a line its top edge would cut, or back to show it whole when it cannot scroll further. The block has 64 px of room after it from 768 px. Checked in both journeys.
2. **"all 1 lessons" for a one-lesson course.**
   - Outcome: the plan's string is kept; a plural is proposed under Needs the owner.
3. **The completion moment depends on a device read with no rejection handling.**
   - Outcome: no change. The store catches device failures and `completions()` cannot reject (`progress-store.ts` lines 159-211); the reviewer confirmed this in the second pass.

### NOTE

1. Focus stays on a summary scrolled out of view: under Needs the owner.
2. The lesson bar wraps at 768 px when signed in (older): under Needs the owner.
3. The 768 px completion captures are staged after a resize: said in Screens.
4. No home page capture after the change (same cards as the list; no code change): said in Screens.
5. `DESIGN.md` section 11 unsigned (older): under Needs the owner.

## Second pass

### MAJOR

1. **The working tree must be cleaned**: other packages' captures, WP-14.2 captures newer than the commit, uncommitted spec and e2e edits, `AGENTS.md`.
   - Outcome: the spec edits are their own spec-change commit (`48659247`), the e2e edits are committed, other packages' captures are restored, `AGENTS.md` is not committed, and the WP-14.2 captures committed are from the final run of the final code.

### MINOR

A. **The progress bar left alone at the top of the panel** when the summary is scrolled past.
   - Outcome: fixed in `285eda9f`. The summary and its bar are one line for the scroll, and the journeys' cut checks treat them as one.

B. **The action captured hovered**: after the pass the action lands where Check was clicked.
   - Outcome: the journey moves the pointer away before each capture. The click-through risk (a second click on Check after the layout changes would follow the action) is listed under Needs the owner.

### NOTE

- The 768 px captures are taken after a resize and do not show the 768 design: said in Screens.
- The course list captures show leftover local journey courses: said in Screens.
- The lesson-complete line sits right against the tab rule at 1024×768: whole, as the rule asks; the Delivery Gate does not claim even spacing.
