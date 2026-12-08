# 13 Lesson screen declutter

Owner's brief (2026-12-06): the lesson screen has too much clutter and strains the eyes. The owner approved the design canvas "Heap Academy — lesson screen declutter" (two artboards: before the first run, after Run). This file states everything those artboards show, so the canvas is not needed to build from.

What was measured on the live page (`/ar/learn/python-basics/print-a-message`, 1024 and 1440 wide): twelve bordered boxes on one screen (two code panels, two Copy buttons, the hint button, Reset, Run, Check, Stop, the console box, and two full-width bars at the bottom); amber in four places (progress, Check, the selected tab, the next-lesson link); a 147 px console box holding one sentence; and the task, the one line a learner must act on, set as ordinary inline code.

This file is the source for WP-13.1 and WP-13.2. Everything in `05-engineering-handbook.md` holds except where section 8 replaces it. Where this file and an earlier spec disagree, this file wins, and the package that makes the change edits the earlier spec in the same pull request (section 7). Arabic strings follow `11-arabic-and-catalog-plan.md` section 2.

## 0. Decisions already made

| Topic | Decision |
|---|---|
| Tokens | No token value changes. Every colour, size, and radius below is an existing token. |
| Boxes | At 768 px and wider, in the idle state, exactly three bordered or filled panels: the example, the task, and the work pane. Buttons with a border: Run only. |
| Accent | Amber appears on Check, the progress bar, the caret and focus ring, the builtin syntax colour, and the Next action after a pass. Nowhere else on this screen. |
| Copy control | Removed from lesson code blocks. A learner types the example. |
| Stop | One button is Run or Stop. Stop is never shown as a third, disabled control. |
| Shortcuts | Shown in tooltips and exposed with `aria-keyshortcuts`, not printed inside the buttons. |
| Lesson order links | Previous and next move from the full-width bar into the end of the instructions. At an end of the course the missing direction is absent, not shown disabled. |
| Footer | The lesson workspace has no site footer. Every other page keeps it. |
| Not touched | The header bar, the statechart, the runtime, the grader, the three-view phone structure, the admin area, the home page, the database. No migration. No new dependency. |

## 1. Instructions pane (WP-13.1)

All of this lives in `src/features/workspace/components/lesson-content.tsx` and its neighbours, so the admin preview shows the same result (`renderInstructionsPreview`).

### 1.1 Example with its output

- A fenced code block whose language is `text`, or that has no language, and that directly follows a fenced block in another language, is that block's output. The two render as one panel: the code, a 1 px `--border` line inset by the panel's padding, a 12 px `--text-faint` label from a new message `lesson.content.output`, then the output in `--text-2` mono.
- The panel: `bg-bg-deep`, radius 8, no border, padding 14 px 18 px. Code and output stay `dir="ltr"`; the label follows the interface language.
- One `role="group"` for the pair, named by a new message `lesson.content.codeBlockWithOutput` ("Code in {language}, with its output"). The output part is its own scrollable `pre` with `tabIndex={0}` when it can overflow, as today.
- A `text` block that follows a paragraph, a heading, or another `text` block is not an output. It renders alone, in the same borderless panel.
- The pairing is a pure function over the document's blocks, placed beside the Markdown document types and unit tested: code then text pairs; text first does not; code, text, text pairs only the first; a pair inside a list item or a quote pairs the same way.

### 1.2 No copy control

- Remove `CopyCodeButton` from `CodeBlock`. If nothing else imports it, delete `copy-code-button.tsx`, its tests, and the messages `copyCode`, `copied`, `copyFailed` from both catalogs. If the admin or the home page uses it, leave it there and say so in the description.
- Code blocks keep `tabIndex={0}` and remain selectable, so copying by selection works.

### 1.3 The task panel

- The task section starts at a level-two heading whose text, trimmed, equals `Your task` (any letter case) or `مهمتك`, and runs to the next level-two heading or the end. The two strings live in one exported constant. The match does not depend on the page's language, because an Arabic page can show an English lesson.
- That section renders inside one `section` named by its heading: `bg-surface`, 1 px `--border-strong`, radius 8, padding 20 px, 12 px between children.
- Inside it the heading is 13 px, weight 500, `--text-dim`. It stays an `h2`. Paragraphs are 16 px in `--text`.
- Inside it, a paragraph whose only content is one inline code run is the target line. It renders as a block: `dir="ltr"`, mono 18 px weight 500, `--text` on `bg-bg-deep`, radius 6, padding 14 px 16 px, `overflow-x: auto` with `tabIndex={0}`. A fenced block inside the task panel uses the same inset style at 14 px.
- A lesson with no task heading renders as it does today, with no panel. Nothing is inferred from position.
- Finding the section is a pure function with unit tests: both headings, mixed case, a heading that only contains the words (`Your task today`) does not match, a task followed by another level-two section ends there, no task heading returns nothing.

### 1.4 Hints

- Behaviour is unchanged (FR-WSP-22): one hint per request, focus moves to the new hint, no control when a lesson has no hints.
- The "Hints" `h2` becomes `sr-only`. The control becomes a `ghost` button with a chevron-down icon, aligned to the start, no border, 44 px high, `--text-muted`, using the existing words.
- Revealed hints keep their `h3` and text. No box around them.

### 1.5 Previous and next

- `LessonNav` moves to the end of the instructions column, after the hints, pushed to the bottom of the pane with `margin-block-start: auto` when the lesson is short. Previous sits at the start edge, next at the end edge. Both use the `standalone` link variant in `--text-muted`, never amber.
- At the first lesson there is no previous link and at the last no next link. Delete the `Disabled` element and the messages `noPrevious` and `noNext`.
- The `passed` prop leaves `LessonNav`. After a pass, the completion block in the Tests panel carries the one primary action: the next lesson as an `action` link, when a next lesson exists. If that block already links to the next lesson, keep that single link.
- Below 768 px the nav sits at the end of the Lesson view, under the action that switches to Code.
- The full-width `nav` row leaves the workspace grid at every width. Update the grid-row tokens' use so no empty row remains.

### 1.6 Type and spacing

- Instructions column: `max-w-instructions` stays; the column is centred in its pane from 1280 px so wide screens do not leave a gap on one side only. Top padding 40 px, 28 px between the lesson's blocks' groups (heading with its paragraph, example, task, hints).
- First heading 22 px weight 600 `--text`. Prose 16 px, line height 1.7, `--text-2`. Inline code 14 px `--text`.

## 2. Work pane (WP-13.2)

In `src/features/workspace/components/workspace.tsx` and the parts it composes. The statechart, the events it receives, and every live region stay as they are.

### 2.1 Surfaces

- From 768 px the whole work column (editor, actions, output) is `bg-bg-deep` with one 1 px `--border` line at its inline-start edge. The instructions pane is `bg-bg`.
- The editor has no border, no radius, and no surface of its own.
- One 1 px `--border` line above the action row and one above the output area. No other lines.

### 2.2 Editor bar

- One row, 48 px: the existing "Your code" `h2`, now visible at 13 px weight 500 `--text-dim` (it is `sr-only` nowhere at these widths), and at the end the Reset control.
- Reset is icon-only: a `ghost` button, 44 px square, the existing `Reset` icon, accessible name from `workspace.reset`, and a tooltip with the same words. `ConfirmDialog`, Undo, and the "stays focusable with the starter code in place" rule are unchanged (FR-WSP-10). `Button` gains an icon-only form that requires an accessible name; cover it in the primitive's tests.
- The "your code from your last visit is back" line moves into this row, after the label, 13 px `--text-faint`, `role="status"`. It is removed at the learner's first edit, Run, Check, or Reset. No timer.
- The reset-done line and Undo keep their place under the bar.

### 2.3 Run, Stop, Check

- Order from the start edge: Run (`secondary`, the only bordered button), Check (`primary`; `secondary` once the lesson has passed, as today). Both 44 px high. No `kbd` inside either.
- Run and Stop are one button element whose label, icon, and action change, so focus never moves when it changes:
  - idle: Run, as today, including the "Runs when Python is ready" label for a remembered press;
  - a run or a check has been going for `STOP_FACE_DELAY_MS` (300, one exported constant): Stop, with the stop icon, dispatching `STOP`, enabled when `canStop(chart)`;
  - before the delay passes the button stays Run in its pending form, so a program that ends at once never flashes Stop and a double press cannot stop what it just started.
- A program waiting for input counts as running and shows Stop.
- `aria-keyshortcuts` is present only while the face is Run. The run shortcut does nothing while the face is Stop, as it does today while a program runs.
- The same single button is used in the phone action bar, which then holds Run or Stop, Check, Python's status, and the symbol row in the Code view.
- Tests use fake timers for the delay: a run that ends at 100 ms never shows Stop; one still going at 300 ms shows Stop and keeps focus; Stop pressed returns the button to Run with focus still on it (FR-WSP-07, NFR-A11Y-03).

### 2.4 Tooltips

- New `Tooltip` primitive in `src/ui` on React Aria Components (`TooltipTrigger`, `Tooltip`), with a component test: appears on hover and on keyboard focus, closes on Escape, is not the control's accessible name.
- Style: `bg-surface-3`, 1 px `--border-strong`, radius 4, 12 px `--text`, 6 px 8 px padding, no shadow, no arrow. Fade only, off under reduced motion.
- Used for: Run (the existing `shortcut` message, no shift), Check (with shift), Reset (its name). The shortcut text stays `dir="ltr"`.

### 2.5 Output area

- The console and tests panels lose the bordered `--surface` box. Console text is mono 13 px, line height 1.6, `--text-2`, directly on the pane.
- Collapsed: while the Console tab is selected and nothing has run in this visit, the output area is only as tall as its tab list and the one-line empty state (14 px `--text-faint`), and the editor takes the rest.
- Expanded: at the first Run, Check, error, or input request, or when the learner selects the Tests tab, the area takes the height it has today. It stays expanded until the page is left. The change is not animated.
- The switch is one data attribute on the workspace root that selects the grid-row token; add the collapsed row tokens beside the existing `--workspace-rows*` tokens. The preview layout (`*-titled`) gets the same pair.
- Below 768 px nothing collapses: the Output view is a full view.
- A third state, `passed` (`14-launch-gaps-plan.md` section 2.1): after a check that passes every test, the attribute selects the `--workspace-rows-passed` pair, in which the editor and the output share the height equally, until the page is left. Not animated.
- The Tests tab before a check still lists every test case as not run (03-experience 6.4).

### 2.6 Tabs

- The `Tabs` primitive's selected indicator changes from `--accent` to `--text-2` everywhere it is used (output tabs, the phone's three views, the admin tabs). Selected text stays `--text` at weight 600. Update the primitive's test and `DESIGN.md`.

### 2.7 Footer

- The lesson route renders no `SiteFooter`, at any width. Do it the way the bar is already swapped for this route (the `@bar` parallel slot), so the layout stays the one place that decides, and the not-found and error pages at a lesson address keep the footer.
- Every other page keeps the footer. The `contentinfo` tests for the shell stay; add one that the lesson route has none and the course page has one.

## 3. States to build and capture

English and Arabic, at 375, 768, and 1280, into `docs/reports/screens/WP-13.x/`:

idle with starter code; restored-code line showing; one hint open and all hints open; lesson with no hints; lesson with no task heading; example with output and example without; running with Stop showing (a lesson that waits for `input()`); after Run with output; Tests tab before a check; a failed check with the first failure open; a passed check with the Next action; first lesson and last lesson of the course; Python loading; Python failed with Retry; unsupported browser; the admin lesson preview.

Look at every capture. Run axe on each state (NFR-A11Y-02). At 320 px the page does not scroll sideways (NFR-A11Y-05). Every control is at least 44 by 44 px (NFR-A11Y-06).

## 4. Tests that must change, and how

Change a test only where this file changes the behaviour it describes; say which lines of this file justify each change in the description. Do not delete a test whose behaviour still exists.

- `lesson-content.test.tsx`: copy control gone; pairing; task panel; target line.
- `workspace.test.tsx`, `workspace-parts.test.tsx`, `workspace-output.test.tsx`: the single Run or Stop button, the delay, the restored line's removal, the collapsed and expanded output, the nav's new place, no disabled end links.
- `src/ui/primitives/tabs.test.tsx`, `button.test.tsx`, new `tooltip.test.tsx`.
- `shell.test.tsx`: footer absent on the lesson route only.
- `src/messages`: both catalogs keep the same keys (`check-messages`), `arabic-style.test.ts` passes on the new strings.
- e2e: every journey that presses Stop, reads a shortcut from a button, presses Copy, or uses the bottom nav (`workspace-runtime`, `workspace-a11y-runtime`, `workspace-phone`, `workspace-preview-runtime`, `journeys-wide-runtime`, `journeys-phone`, `j14-arabic-learner-journey`, `python-basics-arabic-journey`, `arabic-content-journey`, `lesson-route-journey`, `keyboard-gallery`, `admin-gallery`, `legal`, `shell`). Find the rest with a search before changing any.
- New e2e, wide and phone, both languages: Stop appears for a waiting program and focus stays on the button; the output area grows at the first Run; the task panel and the paired example render for the seeded first lesson; Next after a pass is the completion block's link; the keyboard walk reaches Reset, Run, Check, the tabs, the hint control, and the nav in reading order.

## 5. New and removed messages

| Key | English | Arabic (first pass, owner corrects) |
|---|---|---|
| `lesson.content.output` | Output | الناتج |
| `lesson.content.codeBlockWithOutput` | Code in {language}, with its output | كود {language} مع ناتجه |

Removed: `lesson.content.copyCode`, `copied`, `copyFailed` (if unused), `workspace.noPrevious`, `workspace.noNext`. The description lists every added, changed, and removed string in a table (key, en, ar).

## 6. Work packages

### WP-13.1 Instructions pane

Depends on: `main` at or after the merge of #43. Branch `wp/13.1-lesson-instructions` from `docs/plan-13`. Time box: half a day.

Section 1 in full, the messages of section 5, the spec edits of section 7 that belong to it, and its share of sections 3 and 4.

Done when: the seeded first lesson shows one example panel with its output and one task panel with the target line at 18 px, in both languages and in the admin preview; no Copy control exists in a lesson; hints work exactly as before with the new control; previous and next sit at the end of the instructions at 768 px and wider and at the end of the Lesson view below it, with no disabled end link; a lesson without a task heading is unchanged; the pure functions have unit tests; axe passes on every state; `pnpm verify` and `pnpm test:e2e` pass; captures exist and were looked at.

### WP-13.2 Work pane

Depends on: 13.1. Branch `wp/13.2-lesson-workspace` from `wp/13.1-lesson-instructions`. Time box: one day.

Section 2 in full, the spec edits of section 7 that belong to it, and its share of sections 3 and 4.

Done when: in the idle state at 1280 the screen has three panels and one bordered button, counted in the capture and stated in the description; Run and Stop are one element and the three timer tests pass; shortcuts work as before and appear only in tooltips and `aria-keyshortcuts`; the output area is collapsed before the first run and expanded after, on wide screens only; the restored line leaves at the first edit; the selected tab is not amber anywhere; the lesson route has no footer and every other page has one; nothing in `src/runtime`, `src/grader`, or the statechart changed (`git diff --stat` pasted); axe passes on every state; `pnpm verify` and `pnpm test:e2e` pass; captures exist and were looked at.

## 7. Spec edits these packages make

Each pull request carries the `spec-change` note in its description and names the IDs.

| Where | Change | Package |
|---|---|---|
| `01-requirements.md` FR-WSP-02 | Code samples have no copy control. | 13.1 |
| `01-requirements.md` FR-WSP-11 | At an end of the course the missing control is absent. | 13.1 |
| `04-content-system.md` section 5 | No copy control. A `text` block right after a code block is its output. Section 6 gains one line: write the task under `## Your task` or `## مهمتك`, with the exact line to produce as inline code in a paragraph of its own. | 13.1 |
| `03-experience.md` 6.1 | The regions drawing loses the bottom row; the output area is collapsed until the first run. | 13.2 |
| `01-requirements.md` FR-WSP-07 | Stop takes Run's place while code runs. | 13.2 |
| `01-requirements.md` FR-WSP-12 | Shortcuts are shown in tooltips and exposed to assistive technology. | 13.2 |
| `01-requirements.md` FR-SYS-03, `03-experience.md` section 4 | Linked from every page except the lesson workspace. | 13.2 |
| `10-redesign-plan.md` 1.4, `DESIGN.md` 4.5 | Tabs indicator is `--text-2`. Add the `Tooltip` primitive and the icon-only button. | 13.2 |

## 8. Running unattended

The rules of `11-arabic-and-catalog-plan.md` section 7 apply, with these branches. In addition:

- If the main checkout is not clean or is on another branch, work in a Git worktree under `.claude/worktrees/` and leave the main checkout as it is.
- Packages run one after the other. They share one local Supabase stack and one dev-server port, and both edit `workspace.tsx`.
- Local checks need Node 24.
- A lesson in production whose task heading is worded differently will show no task panel. Do not guess at production content; list this under "Needs the owner".
- Write the descriptions to `docs/reports/pull-requests/wp/13.1-lesson-instructions.md` and `docs/reports/pull-requests/wp/13.2-lesson-workspace.md`.

## 9. Out of scope

A light theme; the header bar; a file name on the editor; animated panel changes; resizing panes by dragging; any change to lesson content in the database; the admin editor beyond what the shared renderer and the `Tabs` primitive bring.
