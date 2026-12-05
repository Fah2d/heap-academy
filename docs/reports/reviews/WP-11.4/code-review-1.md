# WP-11.4 code review 1

Reviewer: code-reviewer, range 66171ba5..3d60f269.

CHANGES REQUIRED

antslop active: during (session override, per CLAUDE.md rule 5).

No blocker in the committed range. Two majors need fixing before merge.

**MAJOR**, `supabase/migrations/20261205100000_announced_courses.sql:71-73` together with `src/messages/admin.ts:631` (committed text): the select policy shows the whole row of an announced draft to `anon`. That includes `outcomes`, `outcomes_ar`, `level`, `id` and `updated_at`, because the grant from `20261120120200_content.sql:83` covers every column. The committed help text tells the owner that only the title and summary become public.
- Scenario: the owner announces a draft whose outcomes are still unfinished. Anyone with the public anon key can run `GET /rest/v1/courses?select=outcomes,outcomes_ar` and read them.
- Your working tree already has uncommitted edits: help text that discloses the outcomes, and a pgTAP fixture with outcomes. I have not reviewed them because they are outside `66171ba5..HEAD`.
- Fix: commit the disclosure, and add a pgTAP assertion naming exactly what `anon` can read. If outcomes should stay private, the alternative is a column-limited view.

**MAJOR**, `src/ui/tokens.css:45-46` and `src/ui/tokens-contrast.test.ts:147-158`: section 5.2 requires that "every text and badge on the card keeps 4.5:1". The new test only checks the soon card's half-strength fade, with `--text`, `--text-dim` and `--text-muted`. It never checks the lesson count (`text-text-faint`, `course-cards.tsx:117`) on a published card at the full 0.18 fade. I computed those ratios with the same formula as the test, over `--surface #13161b`:
```
py   0.18  faint 4.42
ml   0.18  faint 4.42
java 0.18  faint 4.36
```
- Scenario: the owner publishes the Java course. Its "N lessons" line then fails AA. The Python card already measures 4.42, a defect from before this package that the extended test still misses.
- `DESIGN.md` now says "a published card of any track reads the same", but no test backs that.
- Fix: add `--text-faint` and `--success` at `--card-fade-strength` for all three tracks, then adjust the tokens or the fade until the test passes.

**MINOR**, `brand/README.md` / `src/ui/primitives/track-icon.tsx:13`: the spec says "unaltered", but the Devicon file's shadow ellipse is dropped. The reasoning is sound and documented. Under section 7 it still belongs in the PR description under "Decisions taken without the owner", and `docs/reports/pull-requests/wp/11.4-*.md` does not exist yet.
- Related, for the owner: after the 180-degree turn the two snakes match in shape, but the colours sit in swapped places (yellow at top left) for as long as the card is hovered. The spec's claim that it "settles looking the same" holds for shape, not colour. That is a spec-level point, not an implementation bug.

**MINOR**, `docs/reports/screens/WP-11.4/courses-ar-375.png` (untracked): the "Done when" evidence was captured on a database full of e2e leftovers (canary, "English only", two J-15 courses, one of them still announced). It does not show the target state: Python basics plus two soon cards. Retake it on a fresh `supabase db reset`.

**MINOR**, working tree: the running e2e has rewritten about 150 tracked screenshots from earlier packages (WP-1.4 through WP-10.4). Keep them out of the commit.

**Judgement calls**
- **Trigger clears `announced` only when status leaves draft:** right. Clearing it on every non-draft write would silently undo a mistaken write that the check should refuse instead. Postgres runs the BEFORE trigger before the check, and pgTAP covers both archive and publish.
- **Seed only repositions the migration's courses:** right. With an empty seed database the migration puts them at 0 and 1, and the seed moves them after the sample course.
- **`.or(...)` filter on top of RLS:** fine as defence in depth. The JS split by `status` then guards a second time, and `readPublishedCourse`, `readPublishedLesson` (through `courses!inner`) and `publishedCourse` (through `!course.soon`) each refuse announced courses on their own.

**Checked and fine**
- The chapter, lesson and completion policies all test `courses.status = 'published'` directly. None of them depends on course RLS, so nothing inside an announced course leaks.
- Profile progress drops courses with no completions, so soon courses never appear there.
- The sitemap leaves soon courses out.
- Structure actions call `contentChanged()`, so toggling the switch expires the catalog cache.
- Attribution: `git log --format=fuller 66171ba5..HEAD` has no credit to Claude or Anthropic.

**What I ran**
- `pnpm vitest run` on the content, catalog, track-icon, switch, card, tokens-contrast, admin (components, server, domain) and announced-courses test files: 26 files, 542 tests passed.
- `pnpm typecheck`: exit 0.
- A Python contrast calculation for the figures above.

**What I did not check**
- e2e and `pnpm test:db`: not run, as instructed.
- The uncommitted pgTAP and `admin.ts` edits.
- `pnpm verify` on HEAD.
- Visual review of the other 16 screenshots.
- The ML and Java icon geometry against their `brand/` files, beyond the test passing.
- Whether the Arabic summaries follow section 2, beyond the script test.

## What was done

- MAJOR, announced row readable in full: the row policy stays, as spec 11 section 5.2 writes it. The switch's help and the status sentence now say that anyone can read the outcomes, in English and Arabic. `18_announced_courses.test.sql` checks that anon reads them. Recorded under "Decisions taken without the owner" and "Needs the owner" in the pull request description, with the column-limited alternative.
- MAJOR, faint text on the fade: the lesson count on a course card now uses `--text-dim`. `tokens-contrast.test.ts` measures `--text`, `--text-dim`, `--success` and `--accent` on a published card of every track at the fade's full strength. All pass; the lowest is `--text-dim` on Java, 5.76 to 1.
- MINOR, logo shadow: recorded as a decision in the pull request description. The colour swap while hovered is fixed: the logo turns there and back, and always settles as drawn (design review 1, MAJOR 1).
- MINOR, polluted screens: retaken on a fresh database, each journey run alone.
- MINOR, other packages' screens: restored before every commit; none is committed.
