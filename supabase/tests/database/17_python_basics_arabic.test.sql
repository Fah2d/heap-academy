-- The Python basics course in Arabic (docs/spec/11-arabic-and-catalog-plan.md
-- section 4; NFR-I18N-04): migration 20261205090000_python_basics_arabic.sql
-- runs private.python_basics_arabic() once. Here it runs again on a seeded
-- copy of the course, to prove what it writes, what it matches, and what it
-- leaves alone.
begin;
create extension if not exists pgtap with schema extensions;
select plan(28);

delete from public.lessons;
delete from public.chapters;
delete from public.courses;

-- A published Python basics course as the owner may have built it: chapter
-- positions with a gap (a chapter was deleted), a lesson the files do not
-- have, and a test case the files do not have. Another course has a lesson
-- with a slug from the course.
alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
insert into public.courses (id, slug, title, summary, outcomes, status) values
  ('77000000-0000-4000-8000-000000000001', 'python-basics', 'Python basics', 'Basics.',
   '["One", "Two", "Three", "Four", "Five"]', 'published'),
  ('77000000-0000-4000-8000-000000000002', 'other-course', 'Other course', 'Other.', '[]',
   'published');
insert into public.chapters (id, course_id, title, summary, position) values
  ('77100000-0000-4000-8000-000000000001', '77000000-0000-4000-8000-000000000001',
   'Say something', 'Print.', 0),
  ('77100000-0000-4000-8000-000000000002', '77000000-0000-4000-8000-000000000001',
   'Remember things', 'Store.', 2),
  ('77100000-0000-4000-8000-000000000004', '77000000-0000-4000-8000-000000000001',
   'Ask and calculate', 'Ask.', 3),
  ('77100000-0000-4000-8000-000000000005', '77000000-0000-4000-8000-000000000001',
   'Decide', 'Choose.', 4),
  ('77100000-0000-4000-8000-000000000006', '77000000-0000-4000-8000-000000000001',
   'Repeat', 'Loop.', 5),
  ('77100000-0000-4000-8000-000000000007', '77000000-0000-4000-8000-000000000001',
   'Collect', 'Lists.', 6),
  ('77100000-0000-4000-8000-000000000008', '77000000-0000-4000-8000-000000000001',
   'Reuse', 'Functions.', 7),
  ('77100000-0000-4000-8000-000000000003', '77000000-0000-4000-8000-000000000002',
   'Other chapter', 'Other.', 0);
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, hints, starter_code, tests, status,
   gradable_changed_at, validated_at, published_at, updated_at)
values
  ('77200000-0000-4000-8000-000000000001', '77000000-0000-4000-8000-000000000001',
   '77100000-0000-4000-8000-000000000001', 'print-a-message', 'Print a message',
   'Print it.', '["One line.", "Use print().", "Replace the dots."]', '# Write below.',
   '[{"id":"prints-sentence","name":"Prints the sentence","expected":"I am learning Python.","hint":"Check the full stop."},'
   '{"id":"owner-added","name":"Owner case","expected":"I am learning Python."}]',
   'published', now() - interval '2 hours', now() - interval '1 hour',
   now() - interval '1 hour', now() - interval '1 hour'),
  ('77200000-0000-4000-8000-000000000004', '77000000-0000-4000-8000-000000000001',
   '77100000-0000-4000-8000-000000000001', 'print-several-lines', 'Print several lines',
   'Print them.', '["Count the lines."]', '',
   '[{"id":"countdown","name":"Counts down","expected":"3"}]', 'draft',
   now() - interval '2 hours', null, null, now() - interval '1 hour'),
  ('77200000-0000-4000-8000-000000000005', '77000000-0000-4000-8000-000000000001',
   '77100000-0000-4000-8000-000000000002', 'make-a-variable', 'Make a variable', 'Store it.',
   '[]', '',
   '[{"id":"prints-falcon","name":"Prints falcon","expected":"falcon","hint":"Owner hint","hint_ar":"تلميح كتبه المالك"}]',
   'draft', now() - interval '2 hours', null, null, now() - interval '1 hour'),
  ('77200000-0000-4000-8000-000000000002', '77000000-0000-4000-8000-000000000001',
   '77100000-0000-4000-8000-000000000001', 'owner-lesson', 'Owner lesson', '', '[]', '', '[]',
   'draft', now() - interval '2 hours', null, null, now() - interval '1 hour'),
  ('77200000-0000-4000-8000-000000000003', '77000000-0000-4000-8000-000000000002',
   '77100000-0000-4000-8000-000000000003', 'print-a-message', 'Print a message', '', '[]', '',
   '[{"id":"prints-sentence","name":"Prints","expected":"x"}]', 'draft',
   now() - interval '2 hours', null, null, now() - interval '1 hour');
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;

-- What the rows held before, without the Arabic and without updated_at,
-- which the triggers own.
create temporary table before_lessons as
  select id, to_jsonb(lessons) - 'title_ar' - 'instructions_md_ar' - 'hints_ar' - 'tests'
      - 'updated_at' as kept,
    private.gradable_tests(tests) as graded,
    tests
  from public.lessons;
create temporary table before_courses as
  select id, to_jsonb(courses) - 'title_ar' - 'summary_ar' - 'outcomes_ar' - 'updated_at' as kept
  from public.courses;
create temporary table before_chapters as
  select id, to_jsonb(chapters) - 'title_ar' - 'summary_ar' - 'updated_at' as kept
  from public.chapters;

select ok(
  not has_function_privilege('anon', 'private.python_basics_arabic()', 'execute')
    and not has_function_privilege('authenticated', 'private.python_basics_arabic()', 'execute'),
  '[NFR-I18N-04] only the migration role runs the Arabic data function');

select lives_ok($$select private.python_basics_arabic()$$,
  '[NFR-I18N-04] the Arabic data function runs on the seeded course');

-- The course card and its outcomes.
select is(
  (select array[title_ar, summary_ar] from public.courses where slug = 'python-basics'),
  array['أساسيات Python',
    'اكتب أول برامجك في Python: نصوص، وأرقام، وقرارات، وحلقات، وقوائم، ودوال.'],
  '[NFR-I18N-04] the course card has its Arabic title and summary');
select is(
  (select jsonb_array_length(outcomes_ar) from public.courses where slug = 'python-basics'),
  5,
  '[NFR-I18N-04] the course has its five Arabic outcomes');

-- Chapters by their place, whatever the gaps in position.
select is(
  (select array[title_ar, summary_ar] from public.chapters
   where id = '77100000-0000-4000-8000-000000000001'),
  array['قل شيئًا', 'اطبع نصًا على الشاشة، واترك ملاحظات في الكود.'],
  '[NFR-I18N-04] the first chapter has its Arabic title and summary');
select is(
  (select title_ar from public.chapters where id = '77100000-0000-4000-8000-000000000002'),
  'احفظ القيم',
  '[NFR-I18N-04] the second chapter is matched by its place, not its position number');

-- The lesson.
select is(
  (select title_ar from public.lessons where id = '77200000-0000-4000-8000-000000000001'),
  'اطبع رسالة',
  '[NFR-I18N-04] the seeded lesson has its Arabic title');
select ok(
  (select instructions_md_ar like E'## اعرض نصًا على الشاشة\n%'
      and strpos(instructions_md_ar, E'```python\nprint("Good morning!")\n```') > 0
   from public.lessons where id = '77200000-0000-4000-8000-000000000001'),
  '[NFR-I18N-04] the Arabic instructions keep the code block byte for byte');
select is(
  (select jsonb_array_length(hints_ar) from public.lessons
   where id = '77200000-0000-4000-8000-000000000001'),
  3,
  '[NFR-I18N-04] the seeded lesson has its three Arabic hints');

select ok(
  (select title_ar = 'اطبع أكثر من سطر' and hints_ar is null from public.lessons
   where id = '77200000-0000-4000-8000-000000000004'),
  '[NFR-I18N-04] Arabic hints are left out where the English hints are not the same number');

-- Test cases by id.
select is(
  (select tests -> 0 ->> 'name_ar' from public.lessons
   where id = '77200000-0000-4000-8000-000000000001'),
  'يطبع `I am learning Python.`',
  '[NFR-I18N-04] a test case gets its Arabic name by its id');
select is(
  (select tests -> 0 ->> 'hint_ar' from public.lessons
   where id = '77200000-0000-4000-8000-000000000001'),
  'تأكّد من الأحرف الكبيرة ومن النقطة في آخر الجملة.',
  '[NFR-I18N-04] a test case gets its Arabic hint by its id');
select is(
  (select tests -> 1 from public.lessons where id = '77200000-0000-4000-8000-000000000001'),
  (select tests -> 1 from before_lessons where id = '77200000-0000-4000-8000-000000000001'),
  '[NFR-I18N-04] a test case the files do not have is kept as it was');

select ok(
  (select tests -> 0 ->> 'name_ar' = 'يطبع `3` و`2` و`1` و`Go!` في أربعة أسطر'
      and not tests -> 0 ? 'hint_ar'
   from public.lessons where id = '77200000-0000-4000-8000-000000000004'),
  '[NFR-I18N-04] a test case with no English hint gets its Arabic name and no Arabic hint');
select is(
  (select tests -> 0 ->> 'hint_ar' from public.lessons
   where id = '77200000-0000-4000-8000-000000000005'),
  'تلميح كتبه المالك',
  '[NFR-I18N-04] an Arabic hint the files do not have is kept');

-- Nothing graded moves, and the lesson stays published.
select is(
  (select l.gradable_changed_at from public.lessons l
   where l.id = '77200000-0000-4000-8000-000000000001'),
  (select (kept ->> 'gradable_changed_at')::timestamptz from before_lessons
   where id = '77200000-0000-4000-8000-000000000001'),
  '[NFR-I18N-04] gradable_changed_at does not move');
select is(
  (select status from public.lessons where id = '77200000-0000-4000-8000-000000000001'),
  'published',
  '[NFR-I18N-04] a published lesson stays published');
select is(
  (select private.gradable_tests(l.tests) from public.lessons l
   where l.id = '77200000-0000-4000-8000-000000000001'),
  (select graded from before_lessons where id = '77200000-0000-4000-8000-000000000001'),
  '[NFR-I18N-04] the graded part of the test cases is unchanged');

-- No other column or key changes.
select is(
  (select count(*)::integer from public.lessons l join before_lessons b using (id)
   where to_jsonb(l) - 'title_ar' - 'instructions_md_ar' - 'hints_ar' - 'tests' - 'updated_at'
     is distinct from b.kept),
  0,
  '[NFR-I18N-04] no lesson column but the Arabic ones changes');
select is(
  (select count(*)::integer from public.courses c join before_courses b using (id)
   where to_jsonb(c) - 'title_ar' - 'summary_ar' - 'outcomes_ar' - 'updated_at'
     is distinct from b.kept),
  0,
  '[NFR-I18N-04] no course column but the Arabic ones changes');
select is(
  (select count(*)::integer from public.chapters c join before_chapters b using (id)
   where to_jsonb(c) - 'title_ar' - 'summary_ar' - 'updated_at' is distinct from b.kept),
  0,
  '[NFR-I18N-04] no chapter column but the Arabic ones changes');

-- Rows that do not match are skipped.
select ok(
  (select title_ar is null and summary_ar is null and outcomes_ar is null
   from public.courses where slug = 'other-course')
    and (select title_ar is null from public.chapters
         where id = '77100000-0000-4000-8000-000000000003'),
  '[NFR-I18N-04] another course and its chapter get no Arabic');
select is(
  (select title_ar from public.chapters where id = '77100000-0000-4000-8000-000000000008'),
  'أعد استخدام الكود',
  '[NFR-I18N-04] the seventh chapter has its Arabic title');
select ok(
  (select title_ar is null and instructions_md_ar is null from public.lessons
   where id = '77200000-0000-4000-8000-000000000002'),
  '[NFR-I18N-04] a lesson the files do not have is skipped');
select ok(
  (select l.title_ar is null and l.tests = b.tests
   from public.lessons l join before_lessons b using (id)
   where l.id = '77200000-0000-4000-8000-000000000003'),
  '[NFR-I18N-04] a lesson with the same slug in another course is skipped');

-- Running it again writes the same text, and leaves out outcomes and
-- chapters that no longer line up with the files.
update public.courses set outcomes = '["Only one"]', outcomes_ar = null
where slug = 'python-basics';
update public.chapters set title_ar = null
where id = '77100000-0000-4000-8000-000000000002';
insert into public.chapters (course_id, title, summary, position) values
  ('77000000-0000-4000-8000-000000000001', 'Added by the owner', '', 1);
select lives_ok($$select private.python_basics_arabic()$$,
  '[NFR-I18N-04] the Arabic data function can run again');
select ok(
  (select outcomes_ar is null and title_ar = 'أساسيات Python' from public.courses
   where slug = 'python-basics'),
  '[NFR-I18N-04] Arabic outcomes are left out where the English outcomes are not the same number');
select ok(
  (select title_ar is null from public.chapters where id = '77100000-0000-4000-8000-000000000002'),
  '[NFR-I18N-04] no chapter is written when the course has a chapter the files do not');

select * from finish();
rollback;
