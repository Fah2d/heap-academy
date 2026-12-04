# WP-10.4 security review 1

- Reviewer: `security-reviewer` subagent, fresh context
- Date: 2026-12-04
- Range: `e0520a72..be744ed8` (branch `wp/10.4-admin-editor`)
- Verdict: **CHANGES REQUIRED**. One MAJOR, one MINOR, three NITs. No BLOCKER.

## Report

CHANGES REQUIRED

I found no way for a non-admin to change content or read a solution, wrong answer or draft. The one MAJOR is a missing test: the new `/admin/learners` page is not in the threat tests for T-19 and T-21.

**Your questions**

- **Admin actions.** These are wired correctly:
  - `saveLesson`, `duplicateLesson`, `deleteLesson`, `createLesson`, `exportLesson`, `reorder` (now with `to`), `saveChapter` and `saveCourse` (now with Arabic, track and level) all use `defineAction` with `access: "admin"`.
  - Each has a `strictObject` input and a `maxBytes` limit, and uses `services.db`, the session client.
  - Failures come back as typed codes. No database message reaches the client.
  - The refusal tests cover every new action: guest, learner, admin at `aal1`, and nothing reaches the database (`lesson-actions.test.ts:90-122`, `transfer-actions.test.ts:145`).
  - The size and shape refusals include `publish: false`, an extra `force`, and an Arabic title of 61 characters.
- **Publish and the hash.** Correct.
  - The server hashes the parsed draft and test cases itself (`lesson-actions.ts:37-45`).
  - `publish` with no hash, or a hash that does not match, returns `needs_validation` before any read (`:50`).
  - `p_validated` is true only when the hashes match.
  - An archived lesson cannot be published this way (`lesson-store.ts:93`).
  - The trigger is still the backstop. I traced a save that changes only the solution with `p_status = 'published'`: the solutions trigger clears `validated_at` after the lesson update, so the lesson trigger raises `lesson_not_validated` and the whole call rolls back.
  - `gradableText` is unchanged and leaves out only `name_ar` and `hint_ar`, the same two fields the database trigger leaves out.
- **Migrations.** Correct.
  - **`save_lesson`:** stays `security invoker` with `set search_path = ''`. Anon's execute right is revoked and only `authenticated` may call it. I checked the applied function in the local database: 16 arguments, `prosecdef=f`, `search_path=""`. A learner or an admin at `aal1` matches no row under the update policy, so the call raises `lesson_not_found` before the solution upsert runs.
  - **`p_translation`:** checked for type and allowed keys. The column checks enforce the sizes.
  - **Delete policy:** now `is_admin() and status = 'draft'`, and the RESTRICT foreign key from completions still applies. Confirmed in the database.
  - **`lesson_completion_counts(p_days)`:** `security definer`, search path pinned, checks admin first, rejects windows outside 1–365, execute for `authenticated` only. `01_admin_gate`'s list of definer functions still holds.
  - **pgTAP:** `16_admin_editor` tries all four callers on the save, the delete and the counts. The edit to `04_triggers` moves the lesson to draft so the foreign-key test still asserts the foreign key. It does not weaken the test.
- **Solutions and drafts.**
  - `readLessonExport` reads `lesson_solutions` through the admin session. Row level security hides the row from anyone else, and the wrapper refuses non-admins before the read.
  - `ContentLayout`, `DashboardLayout` and `LearnersPage` each call `requireAdminStage("allow")` before any read. `guard-coverage.test.ts` enforces this, and its count of inner layouts was raised to 2.
  - `/admin/*` gets `private, no-store` from `isAdminPath` in `proxy.ts`.
  - None of the 22 client components imports server code or `@/infrastructure`. The only imports from `@/content` are `import type { LessonDocument }`.
  - The diff adds no `dangerouslySetInnerHTML`, `eval` or privileged import. The Arabic preview goes through `renderMarkdown`.
- **dnd-kit.**
  - All three packages are pinned exactly and have lockfile integrity hashes. They are named in `10-redesign-plan.md` section 5.1.
  - `@dnd-kit/accessibility` 3.1.1 is the only new transitive package. `tslib@2.9.1` was already in the lockfile.
  - None of the four packages has an install script. Their `dist` files contain no `eval` or `new Function`, and none injects a `<style>` element.
  - The `transform` and `transition` styles are React style props. The live region is added through a portal only after mount. The existing policy already allows `style-src-attr 'unsafe-inline'` (`security-headers.test.ts:51`), and `style-src` stays `'self' 'nonce-…'`. The CSP does not need to change.

**Findings**

1. **MAJOR** `e2e/admin-gate.spec.ts:13-20`, `e2e/admin-gate-journey.spec.ts:19-26`, `e2e/canary-journey.spec.ts:258-264`. Threats T-19 and T-21.
   - **Gap:** the new address `/admin/learners` is not in the guest or learner sweeps that expect not-found (J-12), nor in the canary's page list. The same is true of the new `(dashboard)` and `(content)` layouts as their own route.
   - **Failure scenario:** a later edit moves `readLearnerCounts` or `readContentTree` above the guard, or the guard is dropped from a layout while a page keeps it. A learner would then get a dashboard page with published titles and an error notice, not the standard not-found page, and no behaviour test would fail. `guard-coverage.test.ts` checks only the shape of the source.
   - The database still refuses the counts (`not_admin`) and hides drafts, so nothing secret leaks today. But "every /admin address answers not found" is the T-19 control, and the threat table names J-12 as its test.
   - **Fix:** add `"/admin/learners"` to all three lists. While there, add `"/admin/courses/new"` to the two J-12 lists, which is an older gap.
2. **MINOR** Spec section 5.2 says each new action needs "an integration test against local Supabase".
   - `duplicateLesson`, `deleteLesson` and `exportLesson` are tested at the action level with `fakeDb`.
   - The database side of delete is covered in pgTAP. Duplicate and export depend on policies that were already tested. J-15 covers Duplicate and course export.
   - I did not run e2e, so I could not confirm whether the single-lesson Delete and Export JSON run against the stack anywhere.
   - **Fix:** confirm an e2e or stack test covers them, or add one to J-15.
3. **NIT** `supabase/migrations/20261204120000_save_lesson_translation.sql:94`.
   - **Gap:** `status = coalesce(p_status, status)` takes any allowed status. The allowed moves (for example archived → draft only) are enforced only in the action. An `aal2` admin calling the RPC directly could move archived → published with a validated save.
   - This is the same exposure as the existing direct `update` used by `setLessonStatus`, and only for an admin. The publish rule still holds.
   - **Fix:** none needed now. If wanted, refuse any `p_status` other than `'published'` in the function.
4. **NIT** `supabase/migrations/20261204120100_delete_draft_lessons_only.sql:13`.
   - An admin can unpublish a published lesson that has no completions and then delete it. The spec intends this, and the foreign key protects learners' progress.
   - **Fix:** none needed. Recorded so the two-step path is a known decision.
5. **NIT** `src/features/admin/server/structure-input.ts:56`.
   - The comment "five outcomes of 140 characters is the largest" is out of date now that Arabic is included.
   - The worst case of `saveCourse` with 4-byte characters is about 7.6 KiB against the 8 KiB `MAX_STRUCTURE_BYTES`. That is a refusal, not a hole.
   - **Fix:** update the comment, or derive the limit from the field limits as `MAX_SAVE_LESSON_BYTES` does.

**What I ran**

- Read the full server, migration, test, route and layout diff, plus the code it calls: `gate.ts`, `proxy.ts` `finish()`, the content policies and triggers, and the `lesson_solutions` trigger.
- `npx supabase test db` on the local stack, after checking that its latest migrations are this branch's three: `Files=18, Tests=537 … Result: PASS`.
- Through `docker exec … psql`: confirmed the applied delete policy, the attributes of both functions, and that only `authenticated` has execute on them.
- `pnpm verify`: exit 0, `Test Files 193 passed (193)`, `Tests 3274 passed (3274)`.
- Inspected the dnd-kit packages in `node_modules` for install scripts, `eval` and style injection.
- Searched the components for client files that import server code or infrastructure.

**What I could not check from here**

- `pnpm test:e2e`, including J-12, J-15 and the T-21 canary against a build, and the client-bundle token search. Not run.
- `pnpm infra:verify` and the deployed CSP and headers. Not run.
- Provider settings outside the repository, such as auth limits.

## What was done

1. MAJOR, `/admin/learners` missing from the T-19 and T-21 sweeps: fixed in c5ea8e5e. `/admin/learners` is in `e2e/admin-gate.spec.ts`, `e2e/admin-gate-journey.spec.ts` and the canary's page list. `/admin/courses/new` is now in both J-12 lists too.
2. MINOR, single-lesson Delete and Export JSON against the stack: J-15 now exports the second copy (`say-hello-copy-2.lesson.json`, its slug and title checked), then deletes it after the question, and checks that the tree no longer holds it. Both run against local Supabase in the `stack` project.
3. NIT, `p_status` takes any allowed status: kept. As the review says, it is the same exposure as `setLessonStatus`'s direct update, and only for an `aal2` admin; the publish rule holds.
4. NIT, unpublish then delete: kept as intended. Listed in the pull request's decisions.
5. NIT, the size comment in `structure-input.ts`: updated to the course save with its Arabic, using this review's worst case of about 7.6 KiB.
