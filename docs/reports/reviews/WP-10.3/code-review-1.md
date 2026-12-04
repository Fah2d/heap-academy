# WP-10.3 code review 1

- Reviewer: `code-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `f2ccc21..8515c24`
- Verdict: **CHANGES REQUIRED**. One MAJOR, several MINORs and NITs, no BLOCKER.

## Report

antislop active: during (session override).

CHANGES REQUIRED

I found no blocker. One MAJOR, about how hints and test names on an Arabic page get their direction and language, should be fixed before WP-10.2 builds on it. Everything you asked me to look at closely checks out (see "Questions you raised").

**MAJOR**

- **The page loses each hint's and test name's language, and guesses direction instead.** `/Users/fahad/heap-fix/.claude/worktrees/wp103/src/content/published.ts:309`, `src/features/workspace/components/hints.tsx:52`, `src/features/workspace/components/tests-panel.tsx:139,245`
  - `localizedList` and `localizedTests` already know whether each hint or test name is Arabic or the English fallback. `published.ts` then drops that (`.map(({ text }) => text)`), so the workspace falls back to `dir="auto"`.
  - `dir="auto"` picks a direction from the first letter that has one. An Arabic test name or hint that opens with code, such as "`print()` يطبع النص", is laid out left to right with its punctuation on the wrong side. Test names often start with code.
  - English fallback hints and names also get no `lang="en"`. Course, chapter, lesson titles and outcomes do get it through `textLanguage`, so this breaks WCAG 3.1.2 inconsistently. Section 4.2 asks for English inside an Arabic page in a `dir="ltr"` block, not a guess.
  - Fix: return `Localized[]` for hints (or a `lang` per hint) and a language per test text, and render them through `textLanguage`. Add a component test with an Arabic name that starts with a backtick.

**MINOR**

- **`hints_ar` drifts when English hints change.** `supabase/migrations/20261204010000_arabic_content.sql:15-17`, `src/content/localize.ts:73`
  - `hints_ar` and `outcomes_ar` are matched to the English list by position. Today's editor can delete English hints and drops blank lines, but never touches `hints_ar`.
  - After deleting English hint 1, the Arabic hint written for it is shown beside what was hint 2. Nothing in this package writes `hints_ar` except the seed and import, so it is latent.
  - Fix: record it as a constraint for WP-10.4 (moving or removing an English hint moves or removes the Arabic one too), or decide now whether to store hints as pairs.
- **`cachedReader` still defaults to a tag nothing expires.** `src/content/published.ts:332`
  - The default is still `[CONTENT_TAG]`, but `contentChanged()` now expires only `content:en` and `content:ar`. Any future reader that keeps the default would never be cleared by an admin change, only by the 60-second revalidation.
  - `CONTENT_TAG` and `contentTag` are also exported from `src/content/index.ts`, and nothing outside the module uses them.
  - Fix: make `tags` required, or add `CONTENT_TAG` to `CONTENT_TAGS`. Drop the unused exports.
- **The test-case check now contains invisible characters.** `supabase/migrations/20261204010000_arabic_content.sql:92`
  - The copied blank-name regex now holds literal invisible characters (bytes `c2a0 e19a80 e28080-e2808a … efbbbf`) where the original in `20261120120100_content_checks.sql:20` used `\u00a0` escapes.
  - It means the same in a UTF-8 database. But the characters can't be seen in review, and an editor or formatter can silently strip U+FEFF.
  - Fix: restore the escaped form exactly. This needs a new migration only if this one has already been applied anywhere.
- **Test titles cite the wrong requirement.** `NFR-I18N-01` is "no inline user-facing strings; catalogs hold the same keys" (`docs/spec/01-requirements.md:252`). This package uses it for Arabic content resolution, the trigger and the round-trip test.
  - No requirement ID covers content in two languages, so these tests trace to nothing real.
  - Fix: propose an ID through a `spec-change`, or cite the plan section, and record it in the description.
- **The content spec is now behind.** `docs/spec/04-content-system.md` section 8 still shows file `version: 1`, and its test-case schema does not mention `name_ar` or `hint_ar`. Propose a `spec-change`; do not edit it in this package.

**NIT**

- `src/content/published.ts:235`: the course page query fetches the full `instructions_md_ar` (up to 20,000 characters) for every lesson just to compute `lessonHasArabic`. Only the cache-miss query pays for this, since the cached value is the mapped result.
- `src/features/catalog/components/lesson-page.tsx` `lessonBar`: an English course title sits inside the Arabic "back to course" label with no `lang`.
- Fallback rules that go beyond section 4.2 need recording under "Decisions taken without the owner" (section 9): course card all-or-nothing, the chapter rule for an empty English summary, empty items standing for English in lists. No `docs/reports/pull-requests/wp/10.3-*.md` existed when I reviewed.

**Questions you raised**

- **Trigger against `gradableText`:** consistent. The only diff from the prior trigger is the `private.gradable_tests` comparison (checked with `diff`). The SQL side removes only `name_ar` and `hint_ar` and otherwise compares the raw JSON, so it flags at least everything `gradableText` would. It can never call a change ungraded that the app calls graded.
  - The pgTAP case "changing only the Arabic name and hint does not move gradable_changed_at" would fail on the old trigger: it would raise `lesson_not_validated` on the published row.
  - The English-name and expected-output cases cover the reverse direction.
- **Import (insert, then `save_lesson`):** sound. `save_lesson` (`20261123010000`) updates only English columns, so the Arabic set by the insert survives. pgTAP covers this as an `aal2` admin.
  - The editor keeps `name_ar` and `hint_ar`, because `test-case-list.tsx:106` spreads each test case.
  - The Zod limits for the Arabic fields match or are stricter than the database checks.
- **Per-locale cache:** key parts `published-{courses,course,lesson}-3-{en,ar}` are distinct and asserted in a test. The tags are `content:<locale>`. `contentChanged` expires both, also asserted.
- **Fallback against section 4.2:** lessons need both title and instructions in Arabic, so partial Arabic shows as English with `hasTranslation=false` on `/ar`. Hints and test texts fall back one by one. Pages never read `_ar` fields.

**What I ran**

- `git log --format=fuller`: one author and committer, no attribution credit.
- I searched the diff for added TODO, `eslint-disable`, `ts-ignore` and `.skip`/`.only`: none.
- `pnpm tsc --noEmit`: exit 0.
- `pnpm vitest run` on 21 affected files: 442 passed.
- `pnpm eslint` on the changed TS/TSX files: exit 0. `prettier --check` on the changed files: clean.
- I counted the pgTAP assertions: 42, matching `plan(42)`.

**What I did not check:** `pnpm verify` as a whole, `pnpm test:db` (pgTAP not run, as instructed), Playwright (the e2e spec and its screenshots were read, not run), the seed's Arabic wording, and the screenshots themselves.

## What was done

- MAJOR, language of each hint and test text: fixed in 1b5a5b7. `src/content` returns each hint as `Localized` and a `testLanguages` map by test case ID; `WorkspaceLesson.languages` carries them; `Hints` and `TestsPanel` spread `textLanguage` instead of `dir="auto"`. Component tests cover an Arabic name that starts with backticked code, an English name and hint on an Arabic page, and English fallback hints.
- MINOR, hints_ar drift by position: kept as specified (section 4.2 says each hint falls back individually). Recorded as a constraint for WP-10.4's editor in the pull request.
- MINOR, `cachedReader` default tag: fixed; `tags` is required and non-empty, and `CONTENT_TAG`, `CONTENT_TAGS` and `contentTag` are no longer exported from `src/content`.
- MINOR, invisible characters in the migration: fixed in d7b7b4a (escaped, identical to content_checks).
- MINOR, tests citing NFR-I18N-01: NFR-I18N-04 added to `docs/spec/01-requirements.md` (addc7d9, for the owner to approve) and every WP-10.3 test retagged (4dd1bbc).
- MINOR, `04-content-system.md` section 8 stale: listed under "Needs the owner" as a spec-change.
- NIT, the course query fetches full `instructions_md_ar`: kept; see "Deviations" in the pull request.
- NIT, the back label and the next and previous titles carry no `lang`: not done; they sit inside one catalog message, so marking them needs rich-text messages in both catalogs. Listed in the pull request.
- NIT, fallback rules to be recorded: recorded under "Decisions taken without the owner".
