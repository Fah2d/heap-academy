-- The admin editor's database changes (docs/spec/10-redesign-plan.md section
-- 5, WP-10.4; FR-ADM-04, FR-ADM-07, FR-ADM-09, FR-ADM-10, FR-ADM-13,
-- NFR-I18N-04, T-20, T-21, T-22):
--   1. save_lesson writes the Arabic texts and, when asked, the status, and
--      the previous call with fourteen parameters still works;
--   2. an admin deletes only a draft lesson, and never one with completions;
--   3. completion counts carry a recent window.
-- Each is tried as the four callers: anonymous, a learner, an admin at aal1,
-- and an admin at aal2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

delete from public.completions;
delete from public.lessons;
delete from public.chapters;
delete from public.courses;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000801', 'learner-editor@example.test'),
  ('00000000-0000-4000-8000-000000000802', 'admin-editor@example.test'),
  ('00000000-0000-4000-8000-000000000803', 'learner-two@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000000802');

alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
alter table public.lesson_solutions disable trigger lesson_solutions_after_write;
insert into public.courses (id, slug, title, summary, status) values
  ('80000000-0000-4000-8000-000000000001', 'editor', 'Editor', 'Editor course.', 'published');
insert into public.chapters (id, course_id, title) values
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'One');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, position, instructions_md, tests, status,
   gradable_changed_at, validated_at, published_at, title_ar, instructions_md_ar, hints_ar)
values
  -- A draft with Arabic, never validated.
  ('82000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'draft',
   now() - interval '2 hours', null, null, 'مسودة', 'اطبع hi.', '["تلميح"]'),
  -- Published, with completions: one recent, one older than a week.
  ('82000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'published', 'Published', 1, 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour',
   null, null, null),
  ('82000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'archived', 'Archived', 2, 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'archived',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour',
   null, null, null),
  -- A draft that learners completed while it was published.
  ('82000000-0000-4000-8000-000000000004', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'completed-draft', 'Completed draft', 3, 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'draft',
   now() - interval '2 hours', now() - interval '1 hour', null, null, null, null),
  -- A draft with nothing done to it, to delete.
  ('82000000-0000-4000-8000-000000000005', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'empty-draft', 'Empty draft', 4, '', '[]', 'draft',
   now() - interval '2 hours', null, null, null, null, null);
insert into public.lesson_solutions (lesson_id, solution_code) values
  ('82000000-0000-4000-8000-000000000001', 'print("hi")'),
  ('82000000-0000-4000-8000-000000000002', 'print("hi")');
insert into public.completions (user_id, lesson_id, completed_at) values
  ('00000000-0000-4000-8000-000000000801', '82000000-0000-4000-8000-000000000002', now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000803', '82000000-0000-4000-8000-000000000002', now() - interval '30 days'),
  ('00000000-0000-4000-8000-000000000801', '82000000-0000-4000-8000-000000000004', now() - interval '2 days');
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;
alter table public.lesson_solutions enable trigger lesson_solutions_after_write;

-- 1. save_lesson ------------------------------------------------------------

-- A learner and an admin at aal1 cannot save: the row is hidden, so the
-- function answers as for a missing lesson.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001', now(),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi.', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":"تغيير"}', 'published')$$,
  'P0001', 'lesson_not_found', '[T-20] a learner cannot save a lesson or its Arabic');
reset role;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001', now(),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi.', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":"تغيير"}', 'published')$$,
  'P0001', 'lesson_not_found', '[T-20] an admin at aal1 cannot save a lesson or its Arabic');
reset role;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001', now(),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi.', '[]', '',
    '[]', '', '[]', false, null, null)$$,
  '42501', null, '[T-20] anonymous cannot call save_lesson');
reset role;
select is(
  (select array[title_ar, status] from public.lessons where slug = 'draft'),
  array['مسودة', 'draft'],
  '[T-20] the refused saves changed nothing');

-- An admin at aal2.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;

-- The previous app version's call, with fourteen parameters, keeps the Arabic and the status.
select lives_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false)$$,
  '[FR-ADM-10] the call with fourteen parameters still saves');
select is(
  (select jsonb_build_array(instructions_md, title_ar, instructions_md_ar, hints_ar, status)
   from public.lessons where slug = 'draft'),
  jsonb_build_array('Print hi!', 'مسودة', 'اطبع hi.', '["تلميح"]'::jsonb, 'draft'),
  '[NFR-I18N-04] a save without a translation keeps the Arabic and the status');

-- A translation sets all three columns; a missing key clears its column.
select lives_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":"عنوان","instructions_md_ar":"اطبع hi!"}')$$,
  '[NFR-I18N-04] a save with a translation lives');
select is(
  (select jsonb_build_array(title_ar, instructions_md_ar, hints_ar)
   from public.lessons where slug = 'draft'),
  jsonb_build_array('عنوان', 'اطبع hi!', null),
  '[NFR-I18N-04] a translation sets the Arabic, and a key it leaves out is cleared');
select lives_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '["One"]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":null,"instructions_md_ar":null,"hints_ar":["واحد"]}')$$,
  '[NFR-I18N-04] a translation with JSON nulls lives');
select is(
  (select jsonb_build_array(title_ar, instructions_md_ar, hints_ar)
   from public.lessons where slug = 'draft'),
  jsonb_build_array(null, null, '["واحد"]'::jsonb),
  '[NFR-I18N-04] JSON null clears a column, and Arabic hints are stored');

-- A translation of the wrong shape is refused, and nothing is saved.
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Changed', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":"عنوان","slug":"other"}')$$,
  '22023', 'translation_invalid', '[NFR-I18N-04] a translation with another key is refused');
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Changed', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"hints_ar":"تلميح"}')$$,
  '22023', 'translation_invalid', '[NFR-I18N-04] Arabic hints that are not a list are refused');
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Changed', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '["عنوان"]')$$,
  '22023', 'translation_invalid', '[NFR-I18N-04] a translation that is not an object is refused');
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Changed', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    '{"title_ar":""}')$$,
  '23514', null, '[NFR-I18N-04] an empty Arabic title is refused by the column check');
select is(
  (select title from public.lessons where slug = 'draft'),
  'Draft',
  '[NFR-I18N-04] a refused translation saves nothing else');

-- Save and publish: refused without a passing validation (T-22) ...
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi")', '[]', false,
    null, 'published')$$,
  'P0001', 'lesson_not_validated',
  '[T-22] save and publish without a validation is refused');
select is(
  (select status from public.lessons where slug = 'draft'),
  'draft',
  '[T-22] the refused publish left the lesson a draft');
-- ... and done in one call with one.
select lives_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi!")', '[]', true,
    '{"title_ar":"عنوان","instructions_md_ar":"اطبع hi!"}', 'published')$$,
  '[FR-ADM-07] save and publish with a passing validation lives');
select ok(
  (select status = 'published' and validated_at is not null and published_at is not null
     and title_ar = 'عنوان'
   from public.lessons where slug = 'draft'),
  '[FR-ADM-07] the lesson is saved, validated and published by one call');
select is(
  (select solution_code from public.lesson_solutions
   where lesson_id = '82000000-0000-4000-8000-000000000001'),
  'print("hi!")',
  '[FR-ADM-07] the same call wrote the solution');
-- A stale copy is refused with the status unchanged (FR-ADM-10).
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    now() - interval '1 day',
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi!")', '[]', false,
    null, 'draft')$$,
  'P0001', 'lesson_changed_since_loaded', '[FR-ADM-10] a stale save and status move is refused');
select is(
  (select status from public.lessons where slug = 'draft'),
  'published',
  '[FR-ADM-10] the stale status move changed nothing');
-- An unknown status is refused by the column's check.
select throws_ok(
  $$select public.save_lesson('82000000-0000-4000-8000-000000000001',
    (select updated_at from public.lessons where slug = 'draft'),
    '81000000-0000-4000-8000-000000000001', 'draft', 'Draft', 0, 10, 'Print hi!', '[]', '',
    '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'print("hi!")', '[]', false,
    null, 'hidden')$$,
  '23514', null, '[FR-ADM-09] a status outside draft, published and archived is refused');
reset role;

-- 2. Deleting lessons -------------------------------------------------------

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok(
  $$delete from public.lessons where id = '82000000-0000-4000-8000-000000000005'$$,
  '42501', null, '[T-20] anonymous cannot delete a lesson');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
with removed as (
  delete from public.lessons where id = '82000000-0000-4000-8000-000000000005' returning 1
)
select is(count(*)::int, 0, '[T-20] a learner deletes no draft lesson') from removed;
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
with removed as (
  delete from public.lessons where id = '82000000-0000-4000-8000-000000000005' returning 1
)
select is(count(*)::int, 0, '[T-20] an admin at aal1 deletes no draft lesson') from removed;
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
with removed as (
  delete from public.lessons where id = '82000000-0000-4000-8000-000000000002' returning 1
)
select is(count(*)::int, 0, '[FR-ADM-09] an admin at aal2 deletes no published lesson') from removed;
with removed as (
  delete from public.lessons where id = '82000000-0000-4000-8000-000000000003' returning 1
)
select is(count(*)::int, 0, '[FR-ADM-09] an admin at aal2 deletes no archived lesson') from removed;
select throws_like(
  $$delete from public.lessons where id = '82000000-0000-4000-8000-000000000004'$$,
  '%violates %foreign key constraint "completions_lesson_id_fkey"%',
  '[FR-ADM-09] an admin at aal2 cannot delete a draft that learners completed');
with removed as (
  delete from public.lessons where id = '82000000-0000-4000-8000-000000000005' returning 1
)
select is(count(*)::int, 1, '[FR-ADM-09] an admin at aal2 deletes a draft with no completion')
from removed;
reset role;
select is(
  (select count(*)::int from public.lessons where course_id = '80000000-0000-4000-8000-000000000001'),
  4,
  '[FR-ADM-09] only the draft with no completion is gone');
select is(
  (select count(*)::int from public.lesson_solutions
   where lesson_id = '82000000-0000-4000-8000-000000000005'),
  0,
  '[FR-ADM-09] a deleted draft leaves no solution row');

-- 3. Completion counts with a window ---------------------------------------

select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok('select * from public.lesson_completion_counts(7)', '42501', null,
  '[FR-ADM-13] anonymous cannot read recent completion counts');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok('select * from public.lesson_completion_counts(7)', '42501', 'not_admin',
  '[FR-ADM-13] a learner cannot read recent completion counts');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok('select * from public.lesson_completion_counts(7)', '42501', 'not_admin',
  '[FR-ADM-13] an admin at aal1 cannot read recent completion counts');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq(
  $$select lesson_id, completions, recent_completions
    from public.lesson_completion_counts(7) order by lesson_id$$,
  $$values ('82000000-0000-4000-8000-000000000002'::uuid, 2::bigint, 1::bigint),
           ('82000000-0000-4000-8000-000000000004'::uuid, 1::bigint, 1::bigint)$$,
  '[FR-ADM-13] an admin at aal2 reads all and recent completions per lesson');
select results_eq(
  $$select lesson_id, completions, recent_completions
    from public.lesson_completion_counts(60) order by lesson_id$$,
  $$values ('82000000-0000-4000-8000-000000000002'::uuid, 2::bigint, 2::bigint),
           ('82000000-0000-4000-8000-000000000004'::uuid, 1::bigint, 1::bigint)$$,
  '[FR-ADM-13] a wider window counts the older completion');
select results_eq(
  $$select lesson_id, completions from public.lesson_completion_counts() order by lesson_id$$,
  $$values ('82000000-0000-4000-8000-000000000002'::uuid, 2::bigint),
           ('82000000-0000-4000-8000-000000000004'::uuid, 1::bigint)$$,
  '[FR-ADM-13] the call with no argument still answers, as the previous app version makes it');
select throws_ok('select * from public.lesson_completion_counts(0)', '22023',
  'window_out_of_range', '[FR-ADM-13] a window under one day is refused');
select throws_ok('select * from public.lesson_completion_counts(366)', '22023',
  'window_out_of_range', '[FR-ADM-13] a window over a year is refused');
reset role;

select is(
  (select prosecdef and proconfig @> array['search_path=""']
   from pg_proc where oid = 'public.lesson_completion_counts(integer)'::regprocedure),
  true,
  '[FR-ADM-13] the counts function is security definer with its search path pinned');

select * from finish();
rollback;
