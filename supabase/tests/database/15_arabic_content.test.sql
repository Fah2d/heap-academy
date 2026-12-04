-- Content in two languages (docs/spec/10-redesign-plan.md section 4.2;
-- NFR-I18N-04, FR-GRD-01, FR-ADM-07, FR-ADM-12, T-20, T-22):
-- the Arabic columns and their size checks, track and level, a test case's
-- Arabic name and hint, the lesson trigger that does not count those two as
-- graded, an import that carries Arabic, and who may read and write the new
-- columns (the policies are the tables' own, unchanged).
begin;
create extension if not exists pgtap with schema extensions;
select plan(46);

delete from public.lessons;
delete from public.chapters;
delete from public.courses;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000701', 'learner-ar@example.test'),
  ('00000000-0000-4000-8000-000000000702', 'admin-ar@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000000702');

alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
alter table public.lesson_solutions disable trigger lesson_solutions_after_write;
insert into public.courses (id, slug, title, summary, status, title_ar, summary_ar) values
  ('70000000-0000-4000-8000-000000000001', 'published', 'Published', 'Published.', 'published',
   'منشورة', 'دورة منشورة.');
insert into public.chapters (id, course_id, title, title_ar) values
  ('71000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001', 'One', 'الأول');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status,
   gradable_changed_at, validated_at, published_at, title_ar, instructions_md_ar, hints_ar,
   updated_at)
values
  ('72000000-0000-4000-8000-000000000001', '70000000-0000-4000-8000-000000000001',
   '71000000-0000-4000-8000-000000000001', 'published-lesson', 'Published lesson', 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi","name_ar":"يطبع hi"}]', 'published',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour',
   'درس منشور', 'اطبع hi.', '["", "تلميح"]', now() - interval '1 hour'),
  ('72000000-0000-4000-8000-000000000002', '70000000-0000-4000-8000-000000000001',
   '71000000-0000-4000-8000-000000000001', 'draft-lesson', 'Draft lesson', '', '[]', 'draft',
   now() - interval '2 hours', null, null, 'درس مسودة', 'مسودة.', null, now());
insert into public.lesson_solutions (lesson_id, solution_code) values
  ('72000000-0000-4000-8000-000000000001', 'print("hi")');
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;
alter table public.lesson_solutions enable trigger lesson_solutions_after_write;

-- Defaults: a course is a beginner Python course until the owner says otherwise.
select is(
  (select array[track, level] from public.courses where id = '70000000-0000-4000-8000-000000000001'),
  array['python', 'beginner'],
  '[NFR-I18N-04] a course is a beginner Python course by default');
select is(
  (select array[title_ar, instructions_md_ar] from public.lessons where slug = 'draft-lesson'),
  array['درس مسودة', 'مسودة.'],
  '[NFR-I18N-04] a lesson stores its Arabic title and instructions');
select ok(
  (select co.outcomes_ar is null and c.summary_ar is null and l.hints_ar is null
   from public.courses co, public.chapters c, public.lessons l
   where co.slug = 'published' and c.id = '71000000-0000-4000-8000-000000000001'
     and l.slug = 'draft-lesson'),
  '[NFR-I18N-04] Arabic that was not written is null');

-- Track and level checks.
select throws_ok(
  $$update public.courses set track = 'javascript' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] a track other than python is refused');
select throws_ok(
  $$update public.courses set track = null where slug = 'published'$$,
  '23502', null, '[NFR-I18N-04] a course always has a track');
select throws_ok(
  $$update public.courses set level = 'expert' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] a level outside beginner, intermediate and advanced is refused');
select lives_ok(
  $$update public.courses set level = 'advanced' where slug = 'published'$$,
  '[NFR-I18N-04] advanced is a level');
select lives_ok(
  $$update public.courses set level = 'intermediate' where slug = 'published'$$,
  '[NFR-I18N-04] intermediate is a level');

-- Size checks: the English limits, and null or at least one character.
select throws_ok(
  $$update public.courses set title_ar = repeat('ع', 61) where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] a course title in Arabic is at most 60 characters');
select lives_ok(
  $$update public.courses set title_ar = repeat('ع', 60) where slug = 'published'$$,
  '[NFR-I18N-04] a course title in Arabic of 60 characters is kept');
select throws_ok(
  $$update public.courses set title_ar = '' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] an empty Arabic course title is refused: null means not written');
select throws_ok(
  $$update public.courses set summary_ar = repeat('ع', 141) where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] a course summary in Arabic is at most 140 characters');
select throws_ok(
  $$update public.courses set outcomes_ar = '["a","b","c","d","e","f"]' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] a course has at most five Arabic outcomes');
select throws_ok(
  $$update public.courses set outcomes_ar = jsonb_build_array(repeat('ع', 141)) where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] an Arabic outcome is at most 140 characters');
select throws_ok(
  $$update public.courses set outcomes_ar = '[1]' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] an Arabic outcome is text');
select throws_ok(
  $$update public.courses set outcomes_ar = '{"a":"b"}' where slug = 'published'$$,
  '23514', null, '[NFR-I18N-04] Arabic outcomes are a list');
select lives_ok(
  $$update public.courses set outcomes_ar = '["", "نتيجة"]' where slug = 'published'$$,
  '[NFR-I18N-04] an empty Arabic outcome stands for the English one at its place');
select throws_ok(
  $$update public.chapters set title_ar = repeat('ع', 61) where id = '71000000-0000-4000-8000-000000000001'$$,
  '23514', null, '[NFR-I18N-04] a chapter title in Arabic is at most 60 characters');
select throws_ok(
  $$update public.chapters set summary_ar = '' where id = '71000000-0000-4000-8000-000000000001'$$,
  '23514', null, '[NFR-I18N-04] an empty Arabic chapter summary is refused');
select throws_ok(
  $$update public.chapters set summary_ar = repeat('ع', 141) where id = '71000000-0000-4000-8000-000000000001'$$,
  '23514', null, '[NFR-I18N-04] a chapter summary in Arabic is at most 140 characters');
select throws_ok(
  $$update public.lessons set title_ar = repeat('ع', 61) where slug = 'draft-lesson'$$,
  '23514', null, '[NFR-I18N-04] a lesson title in Arabic is at most 60 characters');
select throws_ok(
  $$update public.lessons set instructions_md_ar = repeat('ع', 20001) where slug = 'draft-lesson'$$,
  '23514', null, '[NFR-I18N-04] Arabic instructions are at most 20,000 characters');
select throws_ok(
  $$update public.lessons set instructions_md_ar = '' where slug = 'draft-lesson'$$,
  '23514', null, '[NFR-I18N-04] empty Arabic instructions are refused: null means not written');
select throws_ok(
  $$update public.lessons set hints_ar = jsonb_build_array(repeat('ع', 301)) where slug = 'draft-lesson'$$,
  '23514', null, '[NFR-I18N-04] an Arabic hint is at most 300 characters');
select throws_ok(
  $$update public.lessons set hints_ar = '["1","2","3","4","5","6"]' where slug = 'draft-lesson'$$,
  '23514', null, '[NFR-I18N-04] a lesson has at most five Arabic hints');

-- A test case's Arabic name and hint.
select throws_ok(
  $$update public.lessons set tests = jsonb_build_array(jsonb_build_object(
      'id', 't1', 'name', 'n', 'expected', 'x', 'name_ar', repeat('ع', 81)))
    where slug = 'draft-lesson'$$,
  '23514', null, '[FR-GRD-01] an Arabic test case name is at most 80 characters');
select throws_ok(
  $$update public.lessons set tests = jsonb_build_array(jsonb_build_object(
      'id', 't1', 'name', 'n', 'expected', 'x', 'hint_ar', repeat('ع', 201)))
    where slug = 'draft-lesson'$$,
  '23514', null, '[FR-GRD-01] an Arabic test case hint is at most 200 characters');
select throws_ok(
  $$update public.lessons set tests = '[{"id":"t1","name":"n","expected":"x","name_ar":3}]'
    where slug = 'draft-lesson'$$,
  '23514', null, '[FR-GRD-01] an Arabic test case name is text');
select throws_ok(
  $$update public.lessons set tests = '[{"id":"t1","name":"n","expected":"x","title_ar":"ع"}]'
    where slug = 'draft-lesson'$$,
  '23514', null, '[FR-GRD-01] a test case still refuses a field the model does not have');
select lives_ok(
  $$update public.lessons set tests = '[{"id":"t1","name":"n","expected":"x","name_ar":"ع","hint_ar":"ت"}]'
    where slug = 'draft-lesson'$$,
  '[FR-GRD-01] a test case keeps an Arabic name and hint');

-- The lesson trigger: the Arabic test texts are not graded.
create temporary table before_change on commit drop as
  select gradable_changed_at, validated_at, updated_at from public.lessons
  where slug = 'published-lesson';
update public.lessons
  set tests = '[{"id":"t1","name":"Prints hi","expected":"hi","name_ar":"يطبع كلمة hi","hint_ar":"استخدم print"}]'
  where slug = 'published-lesson';
select is(
  (select gradable_changed_at from public.lessons where slug = 'published-lesson'),
  (select gradable_changed_at from before_change),
  '[FR-ADM-07] [T-22] changing only the Arabic name and hint does not move gradable_changed_at');
select ok(
  (select validated_at is not null and status = 'published'
   from public.lessons where slug = 'published-lesson'),
  '[FR-ADM-07] the published lesson stays validated and published');
select ok(
  (select updated_at > (select updated_at from before_change)
   from public.lessons where slug = 'published-lesson'),
  '[FR-ADM-10] the edit still gives the lesson a new version for open editors');
update public.lessons set title_ar = 'عنوان آخر', instructions_md_ar = 'نص آخر.', hints_ar = '["ت"]'
  where slug = 'published-lesson';
select is(
  (select gradable_changed_at from public.lessons where slug = 'published-lesson'),
  (select gradable_changed_at from before_change),
  '[FR-ADM-07] changing the Arabic title, instructions and hints does not move gradable_changed_at');
select throws_ok(
  $$update public.lessons
    set tests = '[{"id":"t1","name":"Prints hi twice","expected":"hi","name_ar":"يطبع كلمة hi"}]'
    where slug = 'published-lesson'$$,
  'P0001', 'lesson_not_validated',
  '[FR-ADM-07] [T-22] changing the English name still counts as graded, so a published lesson must be validated again');
select throws_ok(
  $$update public.lessons
    set tests = '[{"id":"t1","name":"Prints hi","expected":"hi!","name_ar":"اسم عربي جديد"}]'
    where slug = 'published-lesson'$$,
  'P0001', 'lesson_not_validated',
  '[FR-ADM-07] [T-22] an Arabic name changed together with the expected output still counts as graded');
update public.lessons set status = 'draft' where slug = 'published-lesson';
update public.lessons
  set tests = '[{"id":"t1","name":"Prints hi","expected":"hi!","name_ar":"يطبع كلمة hi"}]'
  where slug = 'published-lesson';
select ok(
  (select validated_at is null and gradable_changed_at > (select gradable_changed_at from before_change)
   from public.lessons where slug = 'published-lesson'),
  '[FR-ADM-07] changing the expected output beside an Arabic name moves gradable_changed_at and clears validation');

-- The pure helper the trigger uses.
select is(
  private.gradable_tests('[{"id":"a","name":"n","name_ar":"ع","hint_ar":"ت"},{"id":"b","name":"m"}]'),
  '[{"id":"a","name":"n"},{"id":"b","name":"m"}]'::jsonb,
  '[FR-ADM-07] the graded part of the test cases keeps their order and drops only name_ar and hint_ar');

-- Put the published lesson back for the reads below.
alter table public.lessons disable trigger lessons_before_write;
update public.lessons set status = 'published', validated_at = now() where slug = 'published-lesson';
alter table public.lessons enable trigger lessons_before_write;

-- Anonymous reads the Arabic of what is published, and nothing of a draft.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is(
  (select title_ar from public.lessons where slug = 'published-lesson'),
  'عنوان آخر',
  '[NFR-I18N-04] anonymous reads the Arabic title of a published lesson');
select is_empty(
  $$select title_ar from public.lessons where slug = 'draft-lesson'$$,
  '[T-21] anonymous reads no Arabic of a draft lesson');
reset role;

-- A learner cannot write Arabic.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000701","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
update public.lessons set title_ar = 'تغيير' where slug = 'published-lesson';
select is_empty(
  $$select title_ar, instructions_md_ar, hints_ar from public.lessons where slug = 'draft-lesson'$$,
  '[T-21] a learner reads no Arabic of a draft lesson');
reset role;
select is(
  (select title_ar from public.lessons where slug = 'published-lesson'),
  'عنوان آخر',
  '[T-20] a learner cannot change a lesson''s Arabic title');

-- An admin at aal1 cannot write Arabic.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000702","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
update public.courses set summary_ar = 'تغيير' where slug = 'published';
select is_empty(
  $$select title_ar, instructions_md_ar, hints_ar from public.lessons where slug = 'draft-lesson'$$,
  '[T-21] an admin at aal1 reads no Arabic of a draft lesson');
reset role;
select is(
  (select summary_ar from public.courses where slug = 'published'),
  'دورة منشورة.',
  '[T-20] an admin at aal1 cannot change a course''s Arabic summary');

-- An admin at aal2 imports a lesson with its Arabic, as the import action
-- does: insert with the Arabic texts, then save_lesson with the rest.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000000702","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
insert into public.lessons
  (course_id, chapter_id, title, slug, position, title_ar, instructions_md_ar, hints_ar)
values ('70000000-0000-4000-8000-000000000001', '71000000-0000-4000-8000-000000000001',
        'Imported', 'imported', 5, 'مستورد', 'تعليمات.', '["تلميح"]');
select public.save_lesson(
  (select id from public.lessons where slug = 'imported'),
  (select updated_at from public.lessons where slug = 'imported'),
  '71000000-0000-4000-8000-000000000001', 'imported', 'Imported', 5, 10, 'Instructions.',
  '["Hint"]', '', '[{"id":"t1","name":"n","expected":"x","name_ar":"ع"}]', 'print("x")', '[]', false);
select is(
  (select jsonb_build_array(title_ar, instructions_md_ar, hints_ar, tests -> 0 ->> 'name_ar', validated_at)
   from public.lessons where slug = 'imported'),
  jsonb_build_array('مستورد', 'تعليمات.', '["تلميح"]'::jsonb, 'ع', null),
  '[FR-ADM-12] an imported lesson keeps its Arabic through save_lesson and is not validated');
select is(
  (select array[title_ar, instructions_md_ar] from public.lessons where slug = 'draft-lesson'),
  array['درس مسودة', 'مسودة.'],
  '[T-21] an admin at aal2 reads the Arabic of a draft lesson');
reset role;

select * from finish();
rollback;
