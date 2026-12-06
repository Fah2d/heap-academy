# WP-13.1 code review, round 1

Reviewer: `code-reviewer`, on `7d83bf26..ab2f6e1b`. The reviewer is read-only; the implementer saved this report as returned.

antislop active: during (global preference).

Verdict: CHANGES REQUIRED

The package mostly meets plan sections 1, 4, 5 and 7. Every commit is authored and committed by Fahad, with no trailers or credit to Claude or Anthropic, and the attribution check passed.

## Findings

- **MAJOR**, `lesson-content.tsx:366` and `:462`: a second heading gets the 22 px title style. `LessonContent` calls `Blocks` with `top` for the blocks before and after the task; the blocks after always start with a level-two heading, so it gets `text-lesson-title`. No test catches it. Fix: work out the first heading once and pass its index down; add a test.
- **MINOR**, `lesson-content.tsx:346`: a table ignores the group gap.
- **MINOR**: the 28 px gap is built two ways (`gap-lesson-group` outside, `gap-4` plus `mbs-3` inside `LessonContent`). Use the token in both places.
- **MINOR**: the preview's "no nav, no Next" guards are no longer tested, because the preview tests use a lesson with no neighbours and `LessonNav` now returns null for that. Add a preview test with neighbours.
- **MINOR**, `e2e/lesson-route-journey.spec.ts:21` and `:83`: the header comment and a test title still say Next is shown disabled.
- **MINOR**, `e2e/lesson-instructions-journey.spec.ts:146-148`: the phone checks are weak (a missing box passes; the phone Next action is not asserted).
- **MINOR**: previous and next sit on two rows even at 1280; the design reviewer's call.
- **MINOR**: plan section 0 says every size is an existing token, yet new tokens were added. Adding tokens without changing a value is right; list it, and the `muted` variant (plan 1.5 says `standalone`), under "Needs the owner" with a `spec-change` note. `link.test.tsx` has no case for `muted`, which also copies the underline classes.
- **MINOR**, `docs/spec/03-experience.md:116-118`: the new bullet is a separate one-item list; the drawing still shows "Run Check Stop", which 13.2 changes.
- **MINOR**, `workspace-parts.test.tsx`: the hint control's `ghost` look and chevron are not tested.

## Checked and correct
`pairOutputs`, `findTaskSection` and `targetLine` behave as plan 1.1 and 1.3 say, each guard with a test that would fail if removed; keys are stable; `LessonNav` leaves out a missing direction and renders nothing for a course of one; Next after a pass is the completion block's `action` link; the nav row is gone from all four row tokens; the phone nav is only in the Lesson view; the copy control and its messages are gone; no inline strings, logical properties only, tokens only; no test skipped or weakened; `structure.ts` is pure.

## What the reviewer ran
`pnpm verify`: format, lint, the message check (335 keys), `tsc` and attribution passed; coverage could not run because another Vitest process held the directory. `vitest run` on the markdown, workspace, primitives and messages folders: 488 tests passed. Not run: `pnpm test:e2e`.

## Resolution (implementer), all in `19f73302`
- MAJOR: fixed, with two tests.
- Table gap, the single token, the preview guards, the journey wording, the phone checks, the `muted` test and shared underline classes, the 03-experience list, the hint control test: fixed.
- Previous and next: a row each at every width (design review MINOR 6).
- Tokens and the `muted` variant: under "Needs the owner" and in the `spec-change` note of the description.

# Round 2

Reviewer: `code-reviewer`, on `ab2f6e1b..d0bd7f80`.

Verdict: CHANGES REQUIRED. Every round-1 code finding is fixed.

- **MAJOR**: the committed WP-13.1 captures predated round 2, the retaken ones were uncommitted, the four `lesson-last-end-*` captures untracked, and about 500 other packages' screenshots were rewritten by the running e2e. Fix: commit only `docs/reports/screens/WP-13.1/`, look at them, leave the other folders.
- **MINOR**: decision 3 (14 px target line from 768 to 1023 px) is not raised under "Needs the owner" item 2, though plan 1.3 and the Done-when line say 18 px.
- **MINOR**: the `workspace-a11y-runtime` drift fix (Breadcrumb, no language switch) and the `learner-screens-journey` change are not described; both look right.
- **MINOR**: `workspace-parts.test.tsx:111` `border-transparent` would also pass for `primary`; also assert no `bg-accent` and no `border-border-control`.

Checked and closed: `titleAt` once over the whole document with two tests that fail on the round-1 code; all top-level space from `Look.space`; the table takes it; preview guards tested with neighbours; `muted` on the shared `underline` with a test; a row each for previous and next; hint text and code; T-06 cases; journey checks and wording; the `03-experience.md` list and the `neighbours.ts` comment. Ran: 5 files, 202 tests, passed. Not run, as asked: `pnpm verify`, e2e.

## Resolution (implementer)
- MAJOR: `441539fb` commits only `docs/reports/screens/WP-13.1/` and the admin sample `WP-10.4/admin-lesson-content-1280.png` (design review MAJOR 3); every other screenshot was restored. The captures were looked at.
- MINORs: decision 3 added to Needs the owner 2; both journey changes described under Evidence; the ghost test tightened in `441539fb`.
