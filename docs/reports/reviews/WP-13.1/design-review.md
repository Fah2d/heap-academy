# WP-13.1 design review, round 1

Reviewer: `design-reviewer`, on `7d83bf26..ab2f6e1b`, with the 42 captures in `docs/reports/screens/WP-13.1/`. The reviewer is read-only; the implementer saved this report as returned.

antislop active: during (global preference).

Verdict: CHANGES REQUIRED

The pane mostly matches plan 13 section 1. Right in all 42 captures: one borderless example panel with its output, and the "Output" label in the page's language; one task panel, with the target line at 18 px and kept left to right; no Copy control; a quiet hint control; previous and next at the end of the column, with no disabled end link; amber in the instructions only on the `print` syntax colour, and the Next button after a pass is the one amber action.

## Findings

**MAJOR 1: the task's target line is cut off mid-word at 768 px, in both languages.** `lesson-idle-*-768.png` and the other 768 captures show "I am learning Pyth". The column has about 256 px of content at that width; the 18 px line with its padding needs about 300 px. It follows 1.3 (`overflow-x: auto`), but the one line the learner must type is the one line they cannot fully see. Fix: keep the full line visible where the column is narrow, or ask the owner.

**MAJOR 2: a section after the task is styled as a second 22 px lesson title.** `firstHeading` is worked out for each slice rendered with `top`; the slice after the task always starts with a level-two heading. Fix: find the first heading once and pass it down; start with a failing test.

**MAJOR 3: the admin preview capture is missing; `docs/reports/screens/WP-10.4/admin-lesson-content-1280.png` is the old one** with "Copy code". From code alone the gallery sample looks right. Fix: run the gallery, look at the capture, commit it.

**MINOR 4: inline code in hints is 16 px, not 14 px** (`text-with-code.tsx`).

**MINOR 5: revealed hints read louder than the lesson** (`text-text` against the prose's `text-text-2`).

**MINOR 6: previous and next fall onto two staggered rows** at 1280 and 768. Fix: stack them deliberately, next still at the end edge.

**MINOR 7: in Arabic, inline code breaks inside the code span in the task panel** (`lesson-last-ar-*`). Predates WP-13.1; the task panel makes it prominent.

**MINOR 8: some captures cannot show what they claim**: `lesson-last-*-375` and `-768` do not reach the end of the Lesson view.

## Not checked, or outside this package
- The Delivery Gate and axe output: the description did not exist yet. The e2e helper runs axe and the sideways check on every captured state.
- `DESIGN.md` revision 3 is unsigned ("Signed: awaiting the owner"); this change adds tokens to it. For the owner.
- Accepted as briefed: the off-scale tokens, the `muted` link variant, the hint icon 16 px in from the text edge, the 24 px top padding on phones, the amber "Sign in to save your progress" link.
- Work pane items are WP-13.2.
- Older issue: the Arabic completion line shows "XP 10" in the wrong order; out of scope.

## Resolution (implementer)
- MAJOR 1: fixed in `19f73302`. From 768 to 1023 px the target line is 14 px with 12 px inline padding and the task panel 16 px, so "I am learning Python." fits; a longer line scrolls. Listed under "Decisions taken without the owner" (the plan says 18 px).
- MAJOR 2: fixed in `19f73302`, with two tests (a section after the task is `text-lg`; a task heading first leaves no heading with the title look).
- MAJOR 3: recaptured by the gallery run and committed with this description.
- MINOR 4, 5, 6, 8: fixed in `19f73302` (`TextWithCode smallCode`; hint text `--text-2`; a row each, previous at the start edge and next at the end edge; `lesson-last-end-*` captures at 768 and 375 with an assertion at each width).
- MINOR 7: not changed. `whitespace-nowrap` on all inline code would let a long code run push a 320 px page sideways (NFR-A11Y-05). Listed under "Needs the owner".

# Round 2

Reviewer: `design-reviewer`, at `441539fb`.

Verdict: CHANGES REQUIRED, one BLOCKER in the description, no code change.

- **BLOCKER**: the Delivery Gate's "One accent" line said the Next action is "the one amber control in the pane". In `lesson-passed-next-*-1280` and `-768` the output pane also shows the selected Tests tab's amber bar and the amber progress bar. Fix: Next is the one amber action; the tab bar stays until WP-13.2 (plan 2.6); the progress bar is amber by plan section 0.
- Not verified at the time: the evidence section was still being filled.

Re-checked: MAJOR 1 fixed (the line fits whole at 768 in both languages, 18 px at 1280 and 375, decision 3 for the owner; accepted). MAJOR 2 fixed. MAJOR 3 fixed (the admin sample shows the example with "Output", the table, quote, link and the task with "Hello, Sara!" at 18 px, no Copy). MINORs 4, 5, 6, 8 fixed; at 768 the previous link's title wraps onto a second line, no change asked. MINOR 7 accepted as left for the owner. The other Gate lines match the captures and the code.

## Resolution (implementer)
- BLOCKER: the line is reworded as asked in the description.
- Evidence: filled in with the real run output.
