# WP-13.2 design review, round 1

Reviewer: `design-reviewer`, on `2b74ea90..d9de18b6` and the 70 captures in `docs/reports/screens/WP-13.2/` at that commit. The reviewer is read-only; the implementer saved this report as returned, with what was done about each finding.

antislop active: during (global preference).

Verdict: CHANGES REQUIRED

**The done-when count at 1280 holds.** In `workspace-idle-en-1280.png` and `workspace-idle-ar-1280.png` there are three panels: the example (`--bg-deep`, no border), the task (`--surface` with `--border-strong`) and the work pane (`--bg-deep`). There is one bordered button, Run. Check is filled with a transparent border; Reset and "Show a hint" are borderless ghosts. The 768 idle captures give the same count.

Confirmed in the captures and the code: one `--bg-deep` work pane with one line above the actions and one above the output; the 48 px editor bar with "Your code" at 13 px, 500, `--text-dim`, and a 44 px ghost Reset; Run then Check with no `kbd`; Stop taking Run's place on wide screens and the phone bar; the tooltip's style including its 6 px offset, the shortcut left to right in Arabic; the output about 106 px tall and collapsed before the first Run at 768 and 1280, expanded after, never collapsed at 375; console text mono 13 px `--text-2` with no box; no amber tab anywhere; no footer on the lesson route, the admin preview keeping it; Arabic mirroring correct.

Contrast, measured with `.claude/skills/antislop-human/contrast-check.py`:

| Pair | Ratio |
|---|---|
| `--text-faint` on `--bg-deep` | 5.66 |
| `--text-dim` on `--bg-deep` | 7.48 |
| `--text-2` on `--bg-deep` | 12.31 |
| `--text-muted` on `--bg-deep` | 10.52 |
| `--text` on `--surface-3` (tooltip) | 13.23 |

## MAJOR

**M1. The expected and actual output blocks are invisible from 768 px.** `workspace-check-failed-{en,ar}-768.png`; `tests-panel.tsx:301`. The `pre` keeps `bg-bg-deep p-2`, the pane's own colour: an unseen fill and an 8 px indent. In Arabic the label sits at the right edge and the text at the left, with nothing joining them. FR-GRD-07 depends on a visible edge. Fix: `md:bg-surface` (15.05 with `--text`), or drop fill and padding together.
- Implementer: fixed in `a22f507e` with `md:bg-surface`; recaptured (`workspace-check-failed-*`).

**M2. Amber where section 0 forbids it, marked PASS in the Delivery Gate.** `workspace-passed-next-{en,ar}-375.png`: the guest invitation's "Sign in to save your progress" link uses the amber `standalone` variant. Carried from WP-13.1. Fix: `muted`, or record a waiver and mark the gate line FAIL.
- Implementer: fixed in `a22f507e`: the link is `muted`, with a unit test that it carries no accent class. The gate line now passes without an exception.

## MINOR

**m1. Two lines beyond the two section 2.1 allows.** The editor gutter's `borderInlineEnd` (`code-editor-extensions.ts:123`), full height in every wide capture; the tab list's own `border-be` (`tabs.tsx:66`), about 56 px under the output's line when collapsed.
- Implementer: the gutter line is gone from the bare editor at 768 px and wider (`--editor-gutter-border`, made transparent by `.code-bare` in `code.css`; asserted in the journey and in `code-editor.test.ts`). The tab list's baseline stays: it belongs to the `Tabs` primitive everywhere and carries the selected bar, and plan 2.6 changes only the bar's colour (decision 12 in the description).

**m2. An empty band at 768 px where Python is ready.** About 57 px of the 125 px action row is the row reserved for Python's status (`python-status.tsx:60`; decision 8).
- Implementer: kept; listed for the owner to choose (Needs the owner).

**m3. Missing captures.** No learner error in the restyled console, no Check or Reset tooltip, nothing at 320 px for the editor bar.
- Implementer: added `workspace-runtime-error-*` (the error card with standard error below it, three widths, both languages), `workspace-tooltip-check-*` and `workspace-tooltip-reset-*` at 1280, and `workspace-restored-{en,ar}-320` with the sideways check, axe, and Check wholly in view.

**m4. On a phone, Reset's name shows only in a tooltip**, which touch cannot open (03-experience 6.8: no hover-only affordance). The confirm dialog names the action.
- Implementer: kept as the plan's icon-only Reset at every width; listed for the owner.

**m5. In the admin preview the test summary sits tight under the tab rule** (`admin-preview-passed-1280.png`): focusing it scrolls the shorter pane past its padding.
- Implementer: fixed in `a22f507e`: `scroll-mbs-3` on the summary.

**m6. `03-experience.md` 6.1 still says "editor 60 percent of the work pane".**
- Implementer: fixed: "once the output has expanded".

**m7. `DESIGN.md` revision 3 is still unsigned**, and this pull request adds rows to 4.5.
- Implementer: listed under Needs the owner.

## Delivery Gate against the captures

Every line holds except "One accent" (M2, now fixed) and R-03, which evidenced 1280, 768 and 375 only; plan section 3 asks for 320 (now captured for the restored editor bar and the phone bar).

## Screens looked at

All 70 in `docs/reports/screens/WP-13.2/` at `d9de18b6`, and `lesson-idle-en-{1280,768,375}` and `lesson-passed-next-en-375` from `WP-13.1/` for comparison.

# Round 2

Reviewer: `design-reviewer`, on `2b74ea90..2af7af26` and the recaptures in `2af7af26`. Saved by the implementer as returned.

Verdict: CHANGES REQUIRED

Round 1: M1, M2, m1 (gutter), m3, m5 and m6 closed; the tab baseline's reason accepted. No regression: three panels and one bordered button in every wide idle capture in both languages; amber only on Check, the progress bar, `print` and the focus ring; no amber tab. The Delivery Gate holds against the captures, including "One accent" and R-03.

## MAJOR

**M1. Decision 7 is contradicted by `workspace-restored-en-320.png`.** In English, "Your code" and the restored line fill the first row and Reset drops alone onto a second row; only Arabic fits one row. The journey's comment says something else again. Cause: `workspace.tsx:536`, the row wraps and the status `p` has no `min-w-0 flex-1`. Fix: give the `p` `min-w-0 flex-1`; recapture; make decision 7 and the comment match.
- Implementer: fixed in `9d620b92` (`min-w-0 flex-1`; the journey now asserts Reset on the label's row at 320 px); recaptured in `33d4a072` (the line wraps inside its own room, Reset stays at the end of the row). Decision 7 and the comment say so.

## MINOR

**m1. Standard error's Arabic label is in a monospace fallback, its colon on the wrong side** (`workspace-runtime-error-ar-*`; `console-panel.tsx:116`). Predates this package.
- Implementer: fixed in `9d620b92`: the label is `font-sans` in the page's direction with its colon inside; unit test on an Arabic page.

**m2. Reset's tooltip covers the header's sign-in link** (`workspace-tooltip-reset-*`).
- Implementer: fixed in `9d620b92`: `Tooltip` takes `placement`, and Reset's shows at its start; unit test (`data-placement="left"`); recaptured.

**m3. No wide capture shows "Your output" or a whole expected block.**
- Implementer: added `workspace-check-failed-details-{en,ar}-{1280,768}`, with axe.

**m4. Decision 12 departs from the plan but is not listed as a departure.**
- Implementer: listed under "Deviations" and "Needs the owner".

**m5. The learner error card's border uses the button colour** (`learner-error-view.tsx:38`). Predates this package.
- Implementer: fixed in `9d620b92`: `border-border-strong`, as DESIGN.md 4.5 gives cards and notices.

Not run again after these fixes.
