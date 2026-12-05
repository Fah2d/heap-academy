# WP-11.3 security review 1

Reviewer: `security-reviewer`, on `596ae0d5..9e90c2b0`. Verdict: CHANGES REQUIRED.

The migration itself is sound. I found nothing in it that lets it write outside the `_ar` columns and the `name_ar`/`hint_ar` keys, unpublish or un-validate a lesson, or be called by anyone except the migration role. The one blocker was already on `main` before this range. You asked whether the content files hold anything that should not be in the repository, and the answer is yes. Fixing it needs a decision from the owner, not a change to the migration.

## Findings

**BLOCKER (already on `main`; this range keeps it and the spec now requires it)**: `content/python-basics/*/*.json:21-22` (for example `07-reuse/03-return-a-value.json:21`, `01-say-something/01-print-a-message.json:21`). Threat T-21.
- **Attack:** a learner opens the public GitHub repository and reads `solution_code` and `wrong_answers` for all 21 lessons of the course this migration targets on production.
- **Evidence:**
  - `gh repo view --json visibility` returns `PUBLIC`. ADR-0029 and `docs/spec/06-security-privacy.md` line 78 also say the repository is public.
  - The files have held these fields since db5c49ca (2026-11-26). This range edits all 21 files again.
  - `docs/spec/11-arabic-and-catalog-plan.md` section 4 says "the repository copy stays the full source".
  - `e2e/python-basics-arabic-journey.spec.ts:67-68` now reads the solutions from these files.
  - T-21's control ("Solutions and wrong answers live in a separate admin-only table") does not hold for the repository copy. `supabase/seed.sql` has the same problem for the three sample lessons.
- **Fix:** the owner has to decide. Removing the fields now does not un-publish them, because git history keeps them. The options are:
  - (a) record an accepted residual risk in `06-security-privacy.md` section 6 or an ADR, stating that the Python basics solutions are public by design;
  - (b) move solutions and wrong answers out of the public repository, and rewrite those lessons' tasks if secrecy matters.

  Either way, the spec conflict (section 11 versus T-21) needs a `spec-change` pull request. This does not gate the migration.

**MINOR**: `supabase/migrations/20261205090000_python_basics_arabic.sql:628`. Content integrity, not a security issue.
- **Problem:** `test_case.item - 'name_ar' - 'hint_ar' || arabic.texts` causes two side effects:
  - It deletes a `hint_ar` an admin wrote on production wherever the file has none. My probe showed `"hint_ar":"owner wrote this"` removed from `prints-falcon`.
  - It adds a `hint_ar` to a production test case that has no English hint. The probe added one to `animal-holds-falcon`, which had no `hint` key.
- **Why it matters:** the content test enforces "an Arabic hint stands beside an English one, never alone" for the files only. Outcomes and hints have a length guard in the migration; test-case hints have none. Both effects stay inside the `_ar` keys, so this is not a scope breach. But "only set" in the spec does not obviously cover deleting.
- **Fix:** apply `hint_ar` only when `coalesce(item->>'hint','') <> ''`, and leave an existing `hint_ar` alone when the file has none. Or accept the current behaviour in the PR text.

**MINOR**: `supabase/migrations/20261205090000_python_basics_arabic.sql:25,651`.
- **Problem:** `private.python_basics_arabic()` stays in production after the one run. Anyone with the `postgres` role who calls it later silently overwrites any Arabic the admin has edited since.
- **Fix:** none needed. Only the owner's own role can call it, and the pgTAP test needs it, so this is a note for the PR rather than a change.

## Checks that passed

- **Execute rights.** `proacl` is `{postgres=X/postgres}`, `prosecdef=f` and `search_path=""`. `has_function_privilege` is false for `anon`, `authenticated`, `service_role`, `backup_reader` and `authenticator`. `private` has no default grant of function execute to the API roles. The API exposes only `public` (`config.toml:8`). Live calls in a rolled-back transaction failed: as `authenticated`, "permission denied for function python_basics_arabic"; as `anon`, "permission denied for schema private".
- **Grading, validation and publishing.** In a rolled-back probe I ran it against a published, validated lesson whose test cases had extra keys (`stdin`, `match`, `afterCode`) and one case the files do not have. Results: all other columns unchanged, `gradable_tests` unchanged, `status=published`, `validated_at` kept. The notice reported 1 course, 1 chapter, 1 lesson and 2 test cases. `lessons_before_write` would have cleared `validated_at`, and raised `lesson_not_validated` for a published lesson, if the graded part had moved. So the probe proves it did not.
- **Matching.** Lesson slugs are unique per course (`lessons_course_id_slug_key`), so lessons with the same slug in other courses are not touched. The 45 test-case rows and 21 lesson rows have no duplicate keys, so the left join cannot duplicate a test case. Course and chapter triggers only manage `updated_at` and `created_at`.
- **Temporary table (line 569).** It is created in the caller's own `pg_temp`, explicitly qualified, and dropped both explicitly and `on commit drop`. It is invoker rights and only the migration role can run it, so no other role can plant a table under that name. A clash with an existing table of the same name errors out instead of reading foreign data.
- **Drift from the files.** My script compared every Arabic string in the migration with the content files (course, outcomes, 7 chapters, 21 lessons, instructions byte for byte, hints, every test case by slug and id). It found no mismatches.
- **Guest exposure.** The migration and seed never touch `lesson_solutions`. The new text has no raw HTML outside fenced code, no links, and no bidi or zero-width characters. No secrets in the migration, seed, content or new e2e file. This range changes nothing in `src/app`, `src/content`, `src/infrastructure`, dependencies, the lockfile or workflows.
- **e2e helpers.** `e2e/admin-helpers.ts:13` uses `docker exec supabase_db_heap-academy` only, so local only.

## What I ran

- `supabase test db supabase/tests/database/17_python_basics_arabic.test.sql` failed before any assertion. Line 10, `delete from public.lessons`, hit the restrict foreign key `completions_lesson_id_fkey`, because the running e2e suite had created 2 completions. Files 02, 03, 04 and 15 start the same way, so this is how the suite was already written, not a fault of this change. Test 17 is **not verified** by me. I covered its assertions with the manual probe above instead.
- `pnpm exec vitest run scripts/content-python-basics.test.ts src/messages/arabic-style.test.ts`: 204 of 204 tests passed.
- Catalog queries on the local database: triggers, constraints, ACLs, default privileges, applied migrations.
- My own probes, each in a transaction that rolled back.
- The file-to-migration comparison script.

## What I could not check

- `pnpm verify`, the full `pnpm test:db`, and the T-21 canary: not run, because the e2e run was in progress against the same database and machine.
- e2e: not run, as instructed.
- Production and staging: whether the python-basics course matches by chapter order and lesson slug there, whether it has owner-written `hint_ar` values the migration would overwrite, or whether any published lesson there would trip `lesson_not_validated`. That would show in the deploy log's notice and errors.

## What the implementer did

- BLOCKER: not fixable in this package (git history keeps the files, and section 4 requires the full source in the repository). Listed under "Needs the owner" in the description.
- MINOR 1: fixed in `f9914b30`. An Arabic hint is written only beside an English hint, and an Arabic hint the files do not have is kept. Two pgTAP assertions cover it.
- MINOR 2: stated in the description under "Risks and rollback".
