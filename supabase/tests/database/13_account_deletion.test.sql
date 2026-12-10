-- Deleting the auth user erases every row of theirs, in every table that
-- names a user, and nothing of anyone else's (FR-PRF-03, J-10, T-17).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

delete from public.lessons;
delete from public.chapters;
delete from public.courses;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'leaving@example.test'),
  ('00000000-0000-4000-8000-000000000002', 'staying@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000000001');

alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
insert into public.courses (id, slug, title, summary, status) values
  ('10000000-0000-4000-8000-000000000001', 'course', 'Course', 'Course.', 'published');
insert into public.chapters (id, course_id, title) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Chapter');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status,
   gradable_changed_at, validated_at, published_at)
values
  ('30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001', 'lesson', 'Lesson', 'Print hi.',
   '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published',
   now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour');
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;

insert into public.completions (user_id, lesson_id, xp, code) values
  ('00000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 10, 'print("hi")'),
  ('00000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', 10, 'print("hi")');
-- A frame each, bought and worn (docs/spec/15-leaderboard-and-frames-plan.md section 3.1).
insert into public.purchases (user_id, cosmetic_id, price) values
  ('00000000-0000-4000-8000-000000000001', 'ring-sky', 30),
  ('00000000-0000-4000-8000-000000000002', 'ring-sky', 30);
update public.profiles set frame = 'ring-sky'
where user_id in ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002');

-- A new table that names a user must be added here, with its cascade.
select is(
  (select string_agg(c.relname::text, ',' order by c.relname)
   from pg_attribute a join pg_class c on c.oid = a.attrelid
   where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
     and a.attname = 'user_id' and not a.attisdropped),
  'admins,completions,profiles,purchases',
  'the tables that name a user are the ones inspected below'
);
select is(
  (select count(*)::int from pg_constraint
   where contype = 'f' and confrelid = 'auth.users'::regclass
     and connamespace = 'public'::regnamespace and confdeltype <> 'c'),
  0,
  'every reference to a user from public cascades'
);
-- The same for `private`, where the stored XP total and the counters live
-- (docs/spec/15-leaderboard-and-frames-plan.md section 1.2).
select is(
  (select string_agg(c.relname::text, ',' order by c.relname)
   from pg_constraint as k join pg_class as c on c.oid = k.conrelid
   where k.contype = 'f' and k.confrelid = 'auth.users'::regclass
     and k.connamespace = 'private'::regnamespace),
  'avatar_changes,frame_changes,leaderboard_changes,xp_totals',
  'the private tables that name a user are the ones inspected below'
);
select is(
  (select count(*)::int from pg_constraint
   where contype = 'f' and confrelid = 'auth.users'::regclass
     and connamespace = 'private'::regnamespace and confdeltype <> 'c'),
  0,
  'every reference to a user from private cascades'
);

-- The auth service's sign-in flow records name a user with no foreign key.
insert into auth.flow_state (id, user_id, provider_type, authentication_method) values
  ('40000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001', 'email', 'email/signup'),
  ('40000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000002', 'email', 'email/signup');

select lives_ok(
  $$ delete from auth.users where id = '00000000-0000-4000-8000-000000000001' $$,
  'a user with a profile, a completion and an admin row can be deleted'
);

select is_empty(
  $$ select 1 from public.profiles where user_id = '00000000-0000-4000-8000-000000000001' $$,
  'the profile is gone'
);
select is_empty(
  $$ select 1 from public.completions where user_id = '00000000-0000-4000-8000-000000000001' $$,
  'the completions and their code are gone'
);
select is_empty(
  $$ select 1 from public.admins where user_id = '00000000-0000-4000-8000-000000000001' $$,
  'the admin row is gone'
);
select is_empty(
  $$ select 1 from private.xp_totals where user_id = '00000000-0000-4000-8000-000000000001' $$,
  'the stored XP total is gone'
);
select isnt_empty(
  $$ select 1 from private.xp_totals where user_id = '00000000-0000-4000-8000-000000000002' $$,
  'another stored XP total stays'
);
select isnt_empty(
  $$ select 1 from public.profiles where user_id = '00000000-0000-4000-8000-000000000002' $$,
  'another profile stays'
);
select isnt_empty(
  $$ select 1 from public.completions where user_id = '00000000-0000-4000-8000-000000000002' $$,
  'another completion stays'
);
select is_empty(
  $$ select 1 from auth.flow_state where user_id = '00000000-0000-4000-8000-000000000001' $$,
  'the sign-in flow records are gone'
);
select isnt_empty(
  $$ select 1 from auth.flow_state where user_id = '00000000-0000-4000-8000-000000000002' $$,
  'another user''s sign-in flow record stays'
);
select is_empty(
  $$ select 1 from public.purchases where user_id = '00000000-0000-4000-8000-000000000001' $$,
  '[T-17] the purchases are gone'
);
select isnt_empty(
  $$ select 1 from public.purchases where user_id = '00000000-0000-4000-8000-000000000002' $$,
  'another learner''s purchase stays'
);
select isnt_empty($$ select 1 from public.cosmetics where id = 'ring-sky' $$, 'the catalog stays');
select isnt_empty($$ select 1 from public.courses $$, 'the course stays');
select isnt_empty($$ select 1 from public.chapters $$, 'the chapter stays');
select isnt_empty($$ select 1 from public.lessons $$, 'the lesson stays');

select * from finish();
rollback;
