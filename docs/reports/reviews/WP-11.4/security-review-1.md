# WP-11.4 security review 1

Reviewer: `security-reviewer`, commit range `66171ba5..3d60f269`. Saved as returned; "What was done" is the implementer's.

**CHANGES REQUIRED**

The admin write path, the chapter, lesson and solution policies, and the cache handling all hold up. One finding: anyone can read more of an announced draft than the owner is told.

**MAJOR: anyone can read an announced draft's outcomes and edit times, beyond the "title and summary" the owner is promised**

- **Where:** `supabase/migrations/20261205100000_announced_courses.sql:71-74`. The owner-facing copy that makes the promise is at `src/messages/admin.ts:130-131` and `:637-638`.
- **Threat:** T-21, drafts unreachable from any non-admin path.
- **Attack:** a guest uses the public anon key and sends `GET /rest/v1/courses?select=*&status=eq.draft`. They get every column of an announced draft: `outcomes`, `outcomes_ar`, `title_ar`, `summary_ar`, `position`, `created_at`, `updated_at`. The owner switched on "Show as soon", and the help text says only the title and summary become public. Outcomes he is still writing, and when he last edited them, leak without his knowledge. The anon grant covers the whole table (`20261120120200_content.sql:83`), and row level security filters rows, not columns.
- **Evidence:** I ran a read-only query as `anon` against the local database, in a transaction I rolled back. It returned `j15-1796497815137 | draft | t | ["Say hello and goodbye"] | ... | 903 | 2026-12-05 19:10:21`, so the draft outcome text from the J-15 fixture is readable. `18_announced_courses.test.sql` checks only title, summary and track. No test pins down which columns are exposed.
- **Fix:** section 5.2 says "select a course row", so pick one of these:
  - (a) Preferred: keep the course policy as published-only. Add a `security definer` function, `set search_path = ''`, that returns only `slug, title, title_ar, summary, summary_ar, track, level, position` for announced drafts. `src/content` calls it.
  - (b) Keep the row policy. Change both admin strings to say outcomes are public too, and add a pgTAP test listing exactly what anon reads, including `outcomes`.

  Either way, add a pgTAP assertion that the exposed columns are what the owner was told.

**Checks that held**

- **Learner or anon writing `announced`:** anon has only the select grant (tested, 42501). The learner and admin at `aal1` updates return no rows (tested). Admin at `aal2` can update. A published course is refused by the check, and so is an archived insert. The trigger clears `announced` on publish and archive (tested).
- **Chapter, lesson, completion and solution policies:** their subqueries test `courses.status = 'published'` explicitly, not just whether the course row is visible, so the wider course policy does not leak through them. Checked in `20261120120200_content.sql:107-127` and `20261120120400_completions.sql:28-31`. `lesson_solutions` is unchanged and is tested for anon and learner.
- **`src/content`:** `readPublishedCourses` repeats the status filter and forces `lessons: []` for a soon course; `readPublishedCourse` and `readPublishedLesson` add `status = published`; the lesson query uses `courses!inner`; `publishedCourse` refuses a soon address before it creates any cache entry; the sitemap drops soon courses; the cache key moved to `published-courses-4`; `saveCourse` and `setCourseStatus` call `contentChanged()`.
- **Admin path:** the action wrapper with `access: "admin"` and `maxBytes`; a `strictObject` input that requires a boolean `announced`; `toDb` maps fields explicitly; the database enforces the admin policy and the draft-only check again.

**What I ran:** `git diff 66171ba5..HEAD`; the migration beside its pgTAP file; the earlier content, completions and reorder migrations; every `courses` reader in `src`; `pnpm exec vitest run` on the content, structure-actions, sitemap and course-details tests (87 passed); the read-only `anon` query above, rolled back.

**What I did not check:** `pnpm test:db` (it resets the shared database), `pnpm verify`, `pnpm test:e2e`, the T-21 canary, `pnpm infra:verify`, and the deployed PostgREST settings.

## What was done

- MAJOR: option (b). Section 5.2 of the plan, which outranks the reviewer's preference here, says visitors "may select a course row" of an announced draft, so the row policy stays. Both admin strings now say what is readable: `courseSettings.announceHelp` ("Anyone can also read its outcomes, in English and Arabic, through the site's public data") and `courseEditor.statusExplainAnnounced` ("anyone can read its title, summary and outcomes"). `18_announced_courses.test.sql` gives the announced fixture an outcome and asserts anonymous reads it, with a comment that row level security filters rows, not columns. The two courses the migration announces have no outcomes. Recorded as a decision in the description, with option (a) as the way to narrow it if the owner wants.
