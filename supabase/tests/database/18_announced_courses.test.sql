-- Announced courses (docs/spec/11-arabic-and-catalog-plan.md section 5.2;
-- FR-CAT-01, FR-ADM-03, FR-ADM-14, T-21): a draft the owner announces shows
-- its course row to everyone, and nothing inside it; a draft that is not
-- announced stays hidden; only a draft can be announced; publishing or
-- archiving clears it; the two new tracks are allowed; and the migration
-- inserted the two announced courses.
begin;
create extension if not exists pgtap with schema extensions;
select plan(37);

-- The migration's two courses, as the reset database has them, before the
-- fixtures replace every course.
select results_eq(
  $$select slug, track, status, announced from public.courses
    where slug in ('machine-learning', 'java') order by position$$,
  $$values ('machine-learning'::text, 'machine-learning'::text, 'draft'::text, true),
           ('java', 'java', 'draft', true)$$,
  '[FR-CAT-01] the migration inserted Machine Learning and Java as announced drafts, in that order');
select is(
  (select count(*)::integer from public.courses
   where slug in ('machine-learning', 'java') and title_ar is not null and summary_ar is not null),
  2,
  '[FR-CAT-01] both announced courses have an Arabic title and summary');
-- On a reset database: after the seed's sample course, which the seed puts
-- first (journeys running beside this file add courses later, at the end).
select ok(
  (select min(position) from public.courses where slug in ('machine-learning', 'java'))
    > (select position from public.courses where slug = 'sample-course'),
  '[FR-CAT-01] the announced courses come after the seed''s course');

delete from public.lessons;
delete from public.chapters;
delete from public.courses;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000801', 'learner-soon@example.test'),
  ('00000000-0000-4000-8000-000000000802', 'admin-soon@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000000802');

-- An announced draft with a chapter, a published lesson and a solution, so
-- the test can prove none of them is readable; a draft that is not
-- announced; and a published course.
alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
alter table public.lesson_solutions disable trigger lesson_solutions_after_write;
insert into public.courses (id, slug, title, summary, status, track, announced, outcomes) values
  ('80000000-0000-4000-8000-000000000001', 'published', 'Published', 'Published.', 'published',
   'python', false, '[]'),
  ('80000000-0000-4000-8000-000000000002', 'announced', 'Announced', 'Announced.', 'draft',
   'java', true, '["Write a class"]'),
  ('80000000-0000-4000-8000-000000000003', 'hidden', 'Hidden', 'Hidden.', 'draft',
   'machine-learning', false, '[]');
insert into public.chapters (id, course_id, title) values
  ('81000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001', 'Published chapter'),
  ('81000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000002', 'Announced chapter');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status,
   gradable_changed_at, validated_at, published_at)
values
  ('82000000-0000-4000-8000-000000000001', '80000000-0000-4000-8000-000000000001',
   '81000000-0000-4000-8000-000000000001', 'published-lesson', 'Published lesson', 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'),
  ('82000000-0000-4000-8000-000000000002', '80000000-0000-4000-8000-000000000002',
   '81000000-0000-4000-8000-000000000002', 'announced-lesson', 'Announced lesson', 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour');
insert into public.lesson_solutions (lesson_id, solution_code) values
  ('82000000-0000-4000-8000-000000000002', 'print("announced solution")');
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;
alter table public.lesson_solutions enable trigger lesson_solutions_after_write;

-- Anonymous.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;

select results_eq('select slug from public.courses order by slug', array['announced', 'published'],
  '[FR-CAT-01] [T-21] anonymous reads the announced course row and the published one');
select is((select count(*)::integer from public.courses where slug = 'hidden'), 0,
  '[FR-ADM-14] [T-21] anonymous cannot read a draft that is not announced');
select is(
  (select count(*)::integer from public.chapters
   where course_id = '80000000-0000-4000-8000-000000000002'),
  0, '[FR-ADM-14] [T-21] anonymous reads none of the announced course''s chapters');
select is(
  (select count(*)::integer from public.lessons
   where course_id = '80000000-0000-4000-8000-000000000002'),
  0, '[FR-ADM-14] [T-21] anonymous reads none of the announced course''s lessons, even a published one');
select throws_ok('select 1 from public.lesson_solutions', '42501', null,
  '[T-21] anonymous still cannot read a solution');
select is(
  (select count(*)::integer from public.courses
   where slug = 'announced' and title = 'Announced' and summary = 'Announced.' and track = 'java'),
  1, '[FR-CAT-01] anonymous reads the announced course''s title, summary and track');
-- Row level security filters rows, not columns: the whole row of an
-- announced course is readable, outcomes included. The Settings help tells
-- the owner so (src/messages/admin.ts, courseSettings.announceHelp).
select is((select outcomes from public.courses where slug = 'announced'), '["Write a class"]'::jsonb,
  '[T-21] anonymous reads an announced course''s outcomes too, as the owner is told');
-- Exactly these columns, so a column added to courses later is a decision
-- made here, where the owner's help text is checked against it.
select is(
  (select array_agg(key order by key) from public.courses c, jsonb_object_keys(to_jsonb(c)) key
   where c.slug = 'announced'),
  array['announced', 'created_at', 'id', 'level', 'outcomes', 'outcomes_ar', 'position', 'slug',
        'status', 'summary', 'summary_ar', 'title', 'title_ar', 'track', 'updated_at'],
  '[T-21] anonymous reads exactly these columns of an announced course, and no other');
select throws_ok(
  $$update public.courses set announced = false where slug = 'announced'$$,
  '42501', null, '[FR-ADM-03] anonymous cannot change whether a course is announced');
reset role;

-- A learner.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000801","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select results_eq('select slug from public.courses order by slug', array['announced', 'published'],
  '[FR-CAT-01] [T-21] a learner reads the announced course row and the published one');
select is(
  (select count(*)::integer from public.chapters
   where course_id = '80000000-0000-4000-8000-000000000002'),
  0, '[FR-ADM-14] [T-21] a learner reads none of the announced course''s chapters');
select is(
  (select count(*)::integer from public.lessons
   where course_id = '80000000-0000-4000-8000-000000000002'),
  0, '[FR-ADM-14] [T-21] a learner reads none of the announced course''s lessons');
select is_empty('select lesson_id from public.lesson_solutions',
  '[T-21] a learner reads no solution');
select is_empty(
  $$update public.courses set announced = true where slug = 'hidden' returning id$$,
  '[FR-ADM-03] a learner cannot announce a course');
select is_empty(
  $$update public.courses set announced = false where slug = 'announced' returning id$$,
  '[FR-ADM-03] a learner cannot withdraw an announcement');
reset role;

-- An admin at aal1, who is a visitor until the second step.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;

select results_eq('select slug from public.courses order by slug', array['announced', 'published'],
  '[FR-ADM-14] an admin at aal1 reads only the announced and the published course');
select is_empty(
  $$update public.courses set announced = true where slug = 'hidden' returning id$$,
  '[FR-ADM-03] an admin at aal1 cannot announce a course');
reset role;

-- An admin at aal2.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000802","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;

select results_eq('select slug from public.courses order by slug',
  array['announced', 'hidden', 'published'],
  '[FR-ADM-03] an admin reads every course');
select lives_ok(
  $$update public.courses set announced = true where slug = 'hidden'$$,
  '[FR-ADM-03] an admin announces a draft');
select is((select announced from public.courses where slug = 'hidden'), true,
  '[FR-ADM-03] the draft is announced');
select lives_ok(
  $$update public.courses set announced = false where slug = 'hidden'$$,
  '[FR-ADM-03] an admin withdraws the announcement');
select throws_ok(
  $$update public.courses set announced = true where slug = 'published'$$,
  '23514', null, '[FR-ADM-03] a published course cannot be announced');
select throws_ok(
  $$insert into public.courses (slug, title, summary, status, announced)
    values ('archived-announced', 'A', 'A.', 'archived', true)$$,
  '23514', null, '[FR-ADM-03] an archived course cannot be announced');
reset role;

-- The trigger: a course leaving draft stops being announced. Written as the
-- owner, so the publish guard is the only rule in the way.
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status)
values
  ('82000000-0000-4000-8000-000000000003', '80000000-0000-4000-8000-000000000002',
   '81000000-0000-4000-8000-000000000002', 'draft-in-announced', 'Draft', '', '[]', 'draft');
select lives_ok(
  $$update public.courses set status = 'archived' where slug = 'announced'$$,
  '[FR-ADM-03] an announced course can be archived');
select is((select announced from public.courses where slug = 'announced'), false,
  '[FR-ADM-03] archiving clears the announcement');
select lives_ok(
  $$update public.courses set status = 'draft', announced = true where slug = 'announced'$$,
  '[FR-ADM-03] a restored draft can be announced again');
select lives_ok(
  $$update public.courses set status = 'published' where slug = 'announced'$$,
  '[FR-ADM-03] an announced course with a published lesson can be published');
select is((select announced from public.courses where slug = 'announced'), false,
  '[FR-ADM-03] publishing clears the announcement');
select is(
  (select count(*)::integer from public.lessons
   where course_id = '80000000-0000-4000-8000-000000000002' and status = 'published'),
  1, '[FR-ADM-03] publishing the course left its lessons as they were');

-- Tracks.
select lives_ok(
  $$update public.courses set track = 'machine-learning' where slug = 'hidden'$$,
  '[FR-CAT-01] the machine-learning track is allowed');
select lives_ok(
  $$update public.courses set track = 'java' where slug = 'hidden'$$,
  '[FR-CAT-01] the java track is allowed');
select throws_ok(
  $$update public.courses set track = 'javascript' where slug = 'hidden'$$,
  '23514', null, '[FR-CAT-01] a track that is not known is refused');
select throws_ok(
  $$update public.courses set announced = null where slug = 'hidden'$$,
  '23502', null, '[FR-ADM-03] announced is never null');
select col_default_is('public', 'courses', 'announced', 'false',
  '[FR-ADM-03] a new course is not announced');

select * from finish();
rollback;
