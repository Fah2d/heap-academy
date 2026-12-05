# WP-11.4 code review 2

Reviewer: code-reviewer, fix range 3d60f269..2535622f, light pass over 66171ba5..054cbafb.

CHANGES REQUIRED

antislop active: during (global preference).

Both round 1 majors are fixed. The fix for design review MAJOR 1 introduced one new major: the logo now snaps back if the pointer leaves the card before the turn ends. The rest are minors.

**Round 1 majors**
- **Announced row readable in full: resolved.** Both help strings now say the outcomes are public (`src/messages/admin.ts:131` and `:638`), and pgTAP checks that anon can read them (`18_announced_courses.test.sql:96-100`). One gap is left, in MINOR 2.
- **Faint text on the fade: resolved.** The lesson count is now `text-text-dim` (`course-cards.tsx:120`). `tokens-contrast.test.ts:160-173` checks `--text`, `--text-dim`, `--success` and `--accent` over the full-strength fade of all three tracks, and it passes.

**Findings**

- **MAJOR**, `src/ui/card.css:77-79`, the logo snaps back when the pointer leaves early.
  - **What changed:** commit 2535622f took out `transition: rotate ...` and put a one-off `animation` on `:is(:hover, :focus-within)` in its place.
  - **Why it snaps:** when the pointer leaves, the selector stops matching and the browser cancels the animation. `rotate` goes back to `none` in a single frame, with nothing to ease it home.
  - **Scenario:** a visitor moves the mouse across the grid and is over the Python card for about 400 ms. The logo is around 120 degrees round when the pointer leaves, and it jumps straight back to upright. Before this commit, the transition turned it back smoothly.
  - **Docs and tests:** DESIGN.md:207 says it "then turns back over the next 600 ms, once", which is not what happens on an early leave. Neither the unit test nor the e2e test leaves the card mid-turn.
  - **Fix:** make an interrupted turn ease home. One option is to keep a `rotate` transition beside the animation, but check in a real browser that a cancelled animation starts the transition. The other is the Web Animations API, reversing the turn on `pointerleave` / `focusout`. Then add an e2e step that leaves the card at about 300 ms and checks that the logo is not at `none` straight away.

- **MINOR**, `src/features/catalog/components/course-cards.tsx:120`, nothing pins the lesson count's colour.
  - `tokens-contrast.test.ts` measures pairs of tokens. It never looks at which token the component uses.
  - If someone changes the class back to `text-text-faint`, every unit test still passes. axe cannot help either, because it marks contrast over a gradient as incomplete. That brings back round 1's scenario: on a published Java card the count measures 4.36 to 1.
  - **Fix:** in `catalog.test.tsx`, assert the count's class, or list the card's text tokens in one place that both the component and the contrast test use.

- **MINOR**, `supabase/tests/database/18_announced_courses.test.sql:96-100`, no exact list of the columns anon can read.
  - Security review 1 asked "either way" for an assertion that lists exactly what anon reads. The new assertion only proves the outcomes are readable.
  - **Scenario:** a later migration adds a private column to `courses`, for example owner notes. Every announced draft then exposes it to anon, and this test still passes.
  - Related: the uncommitted description, at "Needs the owner" 1(a), says the admin help discloses edit times. Neither `announceHelp` nor `statusExplainAnnounced` mentions `updated_at` or `created_at`.
  - **Fix:** as anon, compare `array_agg(k order by k)` over `jsonb_object_keys(to_jsonb(c))` for the announced row against the expected column list. Then either add edit times to the help text or drop that claim from the description.

- **MINOR**, `supabase/tests/database/18_announced_courses.test.sql:24-29`, the order assertion is narrower.
  - **Before:** the announced courses came after every course that is not announced.
  - **Now:** they only have to come after `sample-course`, because leftover journey courses broke the old version.
  - This still matches the spec ("Positions after Python basics"), and on a reset database the seed sets the order, so I accept it.
  - Neither version tests the migration's own production path: `max(position) + 1` after courses that already exist.

- **MINOR**, `src/ui/primitives/track-icon.tsx:33-35`, the doc comment is out of date.
  - It still says the logo "turns half a turn". It now turns half a turn and back.

- **MINOR**, the spec and DESIGN.md disagree on the motion.
  - Spec 11 section 5.1 still says "turns 180 degrees over 600 ms". DESIGN.md:207 now says 1200 ms there and back, and DESIGN.md is the lower source.
  - The uncommitted description records this as decision 2 and as a deviation. Unlike FR-CAT-04 ("Needs the owner" 3), it does not ask for a `spec-change` to bring section 5.1 into line.

**Checked and fine**
- **Fix diff (`3d60f269..2535622f`):**
  - The Soon badge now comes first in the heading. The unit and e2e heading strings are updated to match.
  - The Machine Learning icon in `brand/` and in `track-icon.tsx` is the same drawing.
  - The Arabic "وعلّم" is the same in the migration, the e2e test and the unit fixture. `git grep` finds no "لتعلّم" left in any committed file.
  - The reduced-motion e2e test would fail if the media rule were missing.
- **Whole range (`66171ba5..HEAD`):**
  - The catalog query filters on status and also splits the results by status.
  - `readPublishedCourse`, `readPublishedLesson` and `publishedCourse` each refuse a soon course.
  - The trigger clears `announced` only when a course leaves draft.
  - `structureFailure` turns the draft-only check's refusal into `status_not_allowed`.
  - The editor clears `announced` in both its field state and its saved state when the course leaves draft.
  - The status sentence follows the saved value, not the unsaved toggle.
  - The switch's focus ring and its logical `justify-*` classes are correct.
- **Attribution:** `git log --format=fuller 66171ba5..HEAD | grep -iE "claude|anthropic|co-author|generated"` found nothing (grep exit 1). `pnpm attribution` printed no failure.

**What I ran**
- `git diff 3d60f269..2535622f` in full, a lighter pass over `git diff 66171ba5..HEAD`, and the three round 1 reviews.
- `pnpm typecheck`: exit 0.
- `pnpm exec vitest run` on the tokens-contrast, track-icon and catalog test files and on `src/content`: 8 files, 321 tests passed.
- `pnpm format:check`: all files formatted.
- `eslint --max-warnings=0` on catalog, ui, admin, content and the two touched e2e specs: exit 0.
- `stylelint "src/**/*.css"`: exit 0.
- `scripts/check-messages.mjs`: 314 keys match.

**What I did not check**
- e2e and `pnpm test:db`, as instructed. The new pgTAP assertions and the `getAnimations()` e2e test have not been run by me.
- The full `pnpm verify` unit suite.
- The snap above in a real browser. That finding comes from how CSS cancels an animation, not from watching it happen.
- The screenshots, and the contrast figures quoted in the description (such as 5.76 for Java). I relied only on the test passing.
- The uncommitted `docs/reports/pull-requests/wp/11.4-catalog-cards.md`. I read it, but it is outside the range and still holds placeholders (`VERIFY_BLOCK`, `TESTDB_BLOCK`, `E2E_BLOCK`).

Relevant files:
- `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/card.css`
- `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/features/catalog/components/course-cards.tsx`
- `/Users/fahad/heap-fix/.claude/worktrees/wp114/supabase/tests/database/18_announced_courses.test.sql`
- `/Users/fahad/heap-fix/.claude/worktrees/wp114/src/ui/primitives/track-icon.tsx`
- `/Users/fahad/heap-fix/.claude/worktrees/wp114/DESIGN.md`

## What was done

- MAJOR, the logo snapped back when the pointer left mid-turn: `track-icon.tsx` now starts the turn on `pointerenter` or `focusin` of a linked card by setting `data-turning`, and clears it on `animationend`. `card.css` runs the animation on `[data-turning]`, so a started turn runs to its end. Focus moving between the card's own links starts nothing, and under reduced motion nothing starts. Unit tests cover all four cases. The e2e test moves the pointer away right after the turn starts and checks that it is still running, then that it ends with the logo as drawn.
- MINOR, the lesson count's colour: `catalog.test.tsx` asserts that the count uses `text-text-dim` and not `text-text-faint`.
- MINOR, no exact column list: `18_announced_courses.test.sql` now compares the keys of the announced row, as anon, with the full list (plan 37). The switch's help now also says that anyone can see when the course was created and last changed.
- MINOR, the narrower order assertion: accepted, as the reviewer did. The migration's `max(position) + 1` path on a database with existing courses is not tested (noted in the description).
- MINOR, the track-icon doc comment: updated.
- MINOR, spec and DESIGN.md disagree on the motion: the description asks the owner for a `spec-change` to section 5.1 ("Needs the owner").
