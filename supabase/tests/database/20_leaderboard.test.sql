-- The leaderboard's data (docs/spec/15-leaderboard-and-frames-plan.md
-- sections 1.1 and 1.2; ADR-0036, ADR-0037, ADR-0038): the stored XP total
-- and its trigger, the order, "listed", the four functions, the public
-- picture policy and the join counter, as anonymous, learners, an admin at
-- aal1 and an admin at aal2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(100);

-- Learners: A and B listed, C has not joined, D was removed, E joined with no
-- XP, G and H tie on XP, 60 more listed below them, and an admin.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000002001', 'board-a@example.test'),
  ('00000000-0000-4000-8000-000000002002', 'board-b@example.test'),
  ('00000000-0000-4000-8000-000000002003', 'board-c@example.test'),
  ('00000000-0000-4000-8000-000000002004', 'board-d@example.test'),
  ('00000000-0000-4000-8000-000000002005', 'board-e@example.test'),
  ('00000000-0000-4000-8000-000000002007', 'board-g@example.test'),
  ('00000000-0000-4000-8000-000000002008', 'board-h@example.test'),
  ('00000000-0000-4000-8000-000000002009', 'board-admin@example.test');
insert into auth.users (id, email)
select format('00000000-0000-4000-8000-%s', lpad((3000 + n)::text, 12, '0'))::uuid,
       format('board-%s@example.test', n)
from generate_series(1, 60) as n;
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000002009');
update public.profiles set display_name = 'Learner A' where user_id = '00000000-0000-4000-8000-000000002001';

-- A published course with four lessons: 10, 20, 30 and 15 XP.
alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
insert into public.courses (id, slug, title, summary, status) values
  ('10000000-0000-4000-8000-000000002001', 'board-course', 'Board course', 'Course.', 'published');
insert into public.chapters (id, course_id, title) values
  ('20000000-0000-4000-8000-000000002001', '10000000-0000-4000-8000-000000002001', 'Chapter');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status, xp, position,
   gradable_changed_at, validated_at, published_at)
select format('30000000-0000-4000-8000-00000000200%s', n)::uuid,
       '10000000-0000-4000-8000-000000002001', '20000000-0000-4000-8000-000000002001',
       format('board-lesson-%s', n), format('Lesson %s', n), 'Print hi.',
       '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published', xp, n,
       now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'
from (values (1, 10), (2, 20), (3, 30), (4, 15)) as l (n, xp);
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;

-- The stored total equals the sum of the completions (FR-PRG-04, ADR-0037).
-- One insert.
insert into public.completions (user_id, lesson_id) values
  ('00000000-0000-4000-8000-000000002001', '30000000-0000-4000-8000-000000002001');
select is(
  (select xp from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002001'),
  10, '[FR-PRG-04] after one completion the stored total is its XP');
-- Several in one statement.
insert into public.completions (user_id, lesson_id) values
  ('00000000-0000-4000-8000-000000002001', '30000000-0000-4000-8000-000000002002'),
  ('00000000-0000-4000-8000-000000002001', '30000000-0000-4000-8000-000000002003');
select is(
  (select xp from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002001'),
  60, '[FR-PRG-04] after several completions in one statement the stored total is their sum');
-- A merge: a lesson the account already has, sent again with a new one, the
-- way the completion store's upsert sends a guest's progress.
insert into public.completions (user_id, lesson_id, completed_at) values
  ('00000000-0000-4000-8000-000000002001', '30000000-0000-4000-8000-000000002001', now() - interval '3 days'),
  ('00000000-0000-4000-8000-000000002001', '30000000-0000-4000-8000-000000002004', now() - interval '2 days')
on conflict (user_id, lesson_id) do nothing;
select is(
  (select xp from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002001'),
  75, '[FR-PRG-04] a merge adds only the completions it stores, not the ones the account had');

-- Everyone else.
insert into public.completions (user_id, lesson_id) values
  ('00000000-0000-4000-8000-000000002002', '30000000-0000-4000-8000-000000002002'),
  ('00000000-0000-4000-8000-000000002002', '30000000-0000-4000-8000-000000002003'),
  ('00000000-0000-4000-8000-000000002003', '30000000-0000-4000-8000-000000002002'),
  ('00000000-0000-4000-8000-000000002004', '30000000-0000-4000-8000-000000002003'),
  ('00000000-0000-4000-8000-000000002008', '30000000-0000-4000-8000-000000002004');
-- H got to 15 XP an hour before G: the time a transaction an hour ago would
-- have stored. G has the lower user ID, so only the tie-break time puts H first.
update private.xp_totals set reached_at = now() - interval '1 hour'
where user_id = '00000000-0000-4000-8000-000000002008';
insert into public.completions (user_id, lesson_id)
select format('00000000-0000-4000-8000-%s', lpad((3000 + n)::text, 12, '0'))::uuid,
       '30000000-0000-4000-8000-000000002001'
from generate_series(1, 60) as n;
update public.profiles set on_leaderboard = true
where user_id <> '00000000-0000-4000-8000-000000002003'
  and user_id <> '00000000-0000-4000-8000-000000002009';
update public.profiles set leaderboard_blocked = true
where user_id = '00000000-0000-4000-8000-000000002004';
-- Three of the 60 below the first 50: a name that reverses text, a name that
-- draws nothing, and an Arabic name, which is safe.
update public.profiles set display_name = E'\u202Eevil' where user_id = '00000000-0000-4000-8000-000000003059';
update public.profiles set display_name = E'\u3164\u200B' where user_id = '00000000-0000-4000-8000-000000003060';
update public.profiles set display_name = 'سارة' where user_id = '00000000-0000-4000-8000-000000003057';

-- G, now, sends a completion dated years ago.
insert into public.completions (user_id, lesson_id, completed_at) values
  ('00000000-0000-4000-8000-000000002007', '30000000-0000-4000-8000-000000002004', '2020-01-01T00:00:00Z');
select is(
  (select reached_at from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002007'),
  now(), '[T-10] [T-27] the tie-break time is the database''s clock, not the completed_at a client sends');

select is_empty(
  $$ select 1
     from private.xp_totals as total
     full join (select user_id, sum(xp)::integer as xp from public.completions group by user_id) as sums
       on sums.user_id = total.user_id
     where total.xp is distinct from sums.xp $$,
  '[FR-PRG-04] for every learner the stored total equals the sum of their completions, and no other row exists');

-- The table and the two views are closed to every API role.
select is(
  (select relrowsecurity from pg_class where oid = 'private.xp_totals'::regclass),
  true, '[T-08] row level security is on for xp_totals');
select is(
  (select count(*)::int from pg_policies where schemaname = 'private' and tablename = 'xp_totals'),
  0, '[T-08] xp_totals has no policy');
select is(
  (select bool_or(has_table_privilege(r, t, p))
   from unnest(array['anon', 'authenticated', 'service_role']) r,
        unnest(array['private.xp_totals', 'private.listed_learners', 'private.leaderboard_ranking',
                     'private.leaderboard_changes']) t,
        unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p),
  false, '[T-08] no API role has any right on xp_totals, the listing views or the join counter');
select is(
  (select count(*)::int from pg_class where relnamespace = 'listing'::regnamespace),
  0, '[NFR-SEC-06] the listing schema holds no table or view');
select is(
  (select array_agg(proname::text) from pg_proc where pronamespace = 'listing'::regnamespace),
  array['is_listed_picture'], '[NFR-SEC-06] the listing schema holds the one picture check');
select is(
  has_schema_privilege('anon', 'private', 'usage'), false,
  '[NFR-SEC-06] anonymous still has no access to the private schema');

-- Anonymous.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select throws_ok($$ select * from private.xp_totals $$, '42501', null,
  '[T-08] anonymous cannot read xp_totals');
select throws_ok($$ insert into private.xp_totals values (gen_random_uuid(), 1, now()) $$, '42501', null,
  '[T-08] anonymous cannot write xp_totals');
select is((select count(*)::int from public.leaderboard()), 50,
  '[T-25] the leaderboard gives 50 learners at most');
select is(
  (select array_agg(place order by place) from public.leaderboard()),
  (select array_agg(n) from generate_series(1, 50) as n),
  '[T-10] places run 1 to 50 with none shared');
select is(
  (select array_agg(user_id order by place) from public.leaderboard() where place <= 5),
  array['00000000-0000-4000-8000-000000002001', '00000000-0000-4000-8000-000000002002',
        '00000000-0000-4000-8000-000000002008', '00000000-0000-4000-8000-000000002007',
        '00000000-0000-4000-8000-000000003001']::uuid[],
  '[T-10] [T-27] most XP first; on the same XP whoever reached it first by the database''s clock, then the user ID');
select is(
  (select array_agg(xp order by place) from public.leaderboard() where place <= 6),
  array[75, 50, 15, 15, 10, 10], '[T-10] each row carries its learner''s XP earned');
select is_empty(
  $$ select 1 from public.leaderboard()
     where user_id in ('00000000-0000-4000-8000-000000002003', '00000000-0000-4000-8000-000000002004',
                       '00000000-0000-4000-8000-000000002005', '00000000-0000-4000-8000-000000002009') $$,
  '[T-08] only listed learners: not one who has not joined, one removed, one with no XP, or one who never completed');
select is(
  (select display_name from public.leaderboard() where place = 1),
  'Learner A', '[T-26] a row shows the learner''s display name');
select throws_ok($$ select * from public.leaderboard_standing() $$, '42501', null,
  '[T-08] anonymous has no standing to ask for');
select throws_ok($$ select * from public.admin_leaderboard() $$, '42501', null,
  '[T-19] anonymous cannot read the owner''s leaderboard');
select throws_ok(
  $$ select public.set_leaderboard_block('00000000-0000-4000-8000-000000002001', true) $$,
  '42501', null, '[T-19] anonymous cannot remove a learner');
select throws_ok($$ update public.profiles set on_leaderboard = true $$, '42501', null,
  '[T-08] anonymous cannot join anyone');
select throws_ok('select public.count_leaderboard_change()', '42501', null,
  '[T-14] anonymous cannot call the join counter');
reset role;

-- Learner A: listed.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from private.xp_totals $$, '42501', null,
  '[T-08] a learner cannot read xp_totals');
select throws_ok($$ update private.xp_totals set xp = 100000 $$, '42501', null,
  '[T-10] a learner cannot raise their stored total');
select throws_ok(
  $$ update public.completions set xp = 50 $$,
  '42501', null, '[T-10] a learner cannot change a completion, so the total cannot drift through one');
select throws_ok(
  $$ delete from public.completions $$,
  '42501', null, '[T-10] a learner cannot delete a completion, so the total cannot drift through one');
select is((select count(*)::int from public.leaderboard()), 50,
  '[T-08] a learner reads the same first 50 as anyone');
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, false, 75, 1, true) $$,
  '[T-10] a listed learner''s standing: joined, not removed, their XP and their place');
select is(
  (select sum(xp)::integer from public.completions),
  (select xp from public.leaderboard_standing()),
  '[FR-PRF-01] the XP the profile derives from the learner''s own completions equals the stored total');
select throws_ok(
  $$ update public.profiles set leaderboard_blocked = false $$,
  '42501', null, '[T-26] a learner cannot set leaderboard_blocked, not even on their own row');
with changed as (
  update public.profiles set on_leaderboard = false
  where user_id = '00000000-0000-4000-8000-000000002002' returning 1)
select is(count(*)::int, 0, '[T-08] a learner cannot set another learner''s on_leaderboard') from changed;
select throws_ok($$ select * from public.admin_leaderboard() $$, '42501', 'not_admin',
  '[T-19] a learner cannot read the owner''s leaderboard');
select throws_ok(
  $$ select public.set_leaderboard_block('00000000-0000-4000-8000-000000002002', true) $$,
  '42501', 'not_admin', '[T-19] a learner cannot remove a learner');
select is(
  (select array_agg(public.count_leaderboard_change()) from generate_series(1, 11)),
  array[true, true, true, true, true, true, true, true, true, true, false],
  '[T-14] ten joins an hour are allowed, the eleventh is refused');
reset role;
select is(
  (select leaderboard_blocked from public.profiles where user_id = '00000000-0000-4000-8000-000000002001'),
  false, '[T-26] the learner''s refused write left leaderboard_blocked as it was');
select is(
  (select on_leaderboard from public.profiles where user_id = '00000000-0000-4000-8000-000000002002'),
  true, '[T-08] another learner''s on_leaderboard is unchanged');
select is(
  (select hits from private.leaderboard_changes where user_id = '00000000-0000-4000-8000-000000002001'),
  11, '[T-14] the join counter keeps one row for the learner this hour');

-- The standings of everyone else.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (false, false, 20, null::integer, true) $$,
  '[T-08] a learner who has not joined has XP and no place');
select is(public.count_leaderboard_change(), true,
  '[T-14] another learner''s joins do not use up this learner''s allowance');
with changed as (update public.profiles set on_leaderboard = true returning 1)
select is(count(*)::int, 1, '[T-26] a learner joins by setting on_leaderboard on their own row') from changed;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, false, 20, 3, true) $$,
  '[T-10] a learner who just joined has their place among every listed learner at once');
reset role;
update public.profiles set on_leaderboard = false where user_id = '00000000-0000-4000-8000-000000002003';

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, true, 30, null::integer, true) $$,
  '[T-26] a removed learner who joined has no place, and is told they were removed');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, false, 0, null::integer, true) $$,
  '[T-08] a learner who joined with no XP has no place yet');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000003058","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, false, 10, 62, true) $$,
  '[T-10] a learner outside the first 50 gets their real place, counted over every listed learner');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000003059","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select on_leaderboard, blocked, xp, place, name_shown from public.leaderboard_standing() $$,
  $$ values (true, false, 10, null::integer, false) $$,
  '[T-26] a learner kept off the list by their name has no place, and is told their name cannot be shown');
reset role;

-- A removed learner is absent whatever on_leaderboard says.
select is_empty(
  $$ select 1 from public.leaderboard() where user_id = '00000000-0000-4000-8000-000000002004' $$,
  '[T-26] a removed learner who joined is not on the leaderboard');
select is_empty(
  $$ select 1 from private.leaderboard_ranking where user_id = '00000000-0000-4000-8000-000000002004' $$,
  '[T-26] a removed learner has no place anywhere in the ranking');
select is_empty(
  $$ select 1 from private.leaderboard_ranking where user_id = '00000000-0000-4000-8000-000000003059' $$,
  '[T-07] [T-26] a learner whose name reorders text is not listed, however it was written');
select is_empty(
  $$ select 1 from private.leaderboard_ranking where user_id = '00000000-0000-4000-8000-000000003060' $$,
  '[T-07] [T-26] a learner whose name draws nothing is not listed');
select is(
  (select display_name from private.leaderboard_ranking where user_id = '00000000-0000-4000-8000-000000003057'),
  'سارة', '[T-26] an Arabic name is listed as it is');
select is(
  (select array_agg(private.is_public_name(name) order by n)
   from (values (1, E'\u00AD'), (2, E'\u2062'), (3, E'\u034F'), (4, E'\uFE0F'), (5, E'\U000E0020'),
                (6, E'\u180E'), (7, E'\u0301\u0301'), (8, E'\u064E\u0650'), (9, E'\u200B \u3000'),
                (10, E'Ann\u202EMarie'), (11, E'a\nb'), (12, E'\U0001BCA0\U0001BCA0'), (13, E'\uFFF0'),
                (14, E'\U000E0080'), (15, E'\U00013430'), (16, E'\u0600')) as names (n, name)),
  array[false, false, false, false, false, false, false, false, false, false, false, false, false, false,
        false, false],
  '[T-07] [T-26] names that draw nothing (format characters, tags, variation selectors, lone marks, blanks) or reorder text are not public');
select is(
  (select array_agg(private.is_public_name(name) order by n)
   from (values (1, 'Ann-Marie'), (2, E'e\u0301'), (3, 'سَارَة'), (4, E'\U0001F600'), (5, '李'),
                (6, '.')) as names (n, name)),
  array[true, true, true, true, true, true],
  '[T-26] names in any script, with marks on letters, emoji or punctuation alone, are public');
select is(
  (select count(*)::int from private.leaderboard_ranking), 62,
  '[T-26] every listed learner, and only they, has a place');

-- An admin at aal1 is a learner to the database.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002009","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.admin_leaderboard() $$, '42501', 'not_admin',
  '[T-19] an admin at aal1 cannot read the owner''s leaderboard');
select throws_ok(
  $$ select public.set_leaderboard_block('00000000-0000-4000-8000-000000002002', true) $$,
  '42501', 'not_admin', '[T-19] an admin at aal1 cannot remove a learner');
select throws_ok($$ select * from private.xp_totals $$, '42501', null,
  '[T-08] an admin at aal1 cannot read xp_totals');
select is((select count(*)::int from public.leaderboard()), 50,
  '[T-08] an admin at aal1 reads the same first 50 as anyone');
reset role;
select is(
  (select leaderboard_blocked from public.profiles where user_id = '00000000-0000-4000-8000-000000002002'),
  false, '[T-19] the refused removals changed nothing');

-- An admin at aal2.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002009","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select throws_ok($$ select * from private.xp_totals $$, '42501', null,
  '[T-08] an admin at aal2 cannot read xp_totals directly either');
select is((select count(*)::int from public.leaderboard()), 50,
  '[T-08] an admin at aal2 reads the same first 50 as anyone');
select throws_ok(
  $$ update public.profiles set leaderboard_blocked = true $$,
  '42501', null, '[T-26] an admin at aal2 cannot write leaderboard_blocked directly, only through the function');
select is((select count(*)::int from public.admin_leaderboard() where not blocked), 50,
  '[T-26] the owner sees the first 50 listed learners');
select results_eq(
  $$ select user_id, xp, place, blocked from public.admin_leaderboard() where blocked or place <= 2 $$,
  $$ values ('00000000-0000-4000-8000-000000002001'::uuid, 75, 1, false),
            ('00000000-0000-4000-8000-000000002002'::uuid, 50, 2, false),
            ('00000000-0000-4000-8000-000000002004'::uuid, 30, null::integer, true) $$,
  '[T-26] listed learners in order with their places, then every removed learner with no place');
select is(public.set_leaderboard_block('00000000-0000-4000-8000-000000002004', false), true,
  '[T-26] the owner allows a removed learner again');
select is(
  (select place from public.leaderboard() where user_id = '00000000-0000-4000-8000-000000002004'),
  3, '[T-26] an allowed learner who had joined is listed again in their place');
select is(public.set_leaderboard_block('00000000-0000-4000-8000-000000002001', true), true,
  '[T-26] the owner removes a learner');
select is_empty(
  $$ select 1 from public.leaderboard() where user_id = '00000000-0000-4000-8000-000000002001' $$,
  '[T-26] a learner the owner removed leaves the leaderboard at once');
select is(public.set_leaderboard_block('00000000-0000-4000-8000-0000000029ff', true), false,
  '[T-26] removing a user who does not exist changes nothing and says so');
select throws_ok(
  $$ select public.set_leaderboard_block('00000000-0000-4000-8000-000000002001', null) $$,
  '22023', null, '[T-26] a removal must say whether to remove or allow');
reset role;
select is(
  (select on_leaderboard from public.profiles where user_id = '00000000-0000-4000-8000-000000002001'),
  true, '[T-26] a removal leaves the learner''s own choice to join as it was');
-- Back as before, for the pictures below.
update public.profiles set leaderboard_blocked = (user_id = '00000000-0000-4000-8000-000000002004');

-- Pictures. A: a current picture and an older object. B, C, D: one each, and
-- the 58th of the 60, listed outside the first 50.
insert into storage.objects (bucket_id, name) values
  ('avatars', '00000000-0000-4000-8000-000000002001/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp'),
  ('avatars', '00000000-0000-4000-8000-000000002001/a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0.webp'),
  ('avatars', '00000000-0000-4000-8000-000000002002/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp'),
  ('avatars', '00000000-0000-4000-8000-000000002003/cccccccccccccccccccccccccccccccc.webp'),
  ('avatars', '00000000-0000-4000-8000-000000002004/dddddddddddddddddddddddddddddddd.webp'),
  ('avatars', '00000000-0000-4000-8000-000000003058/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp'),
  ('avatars', '00000000-0000-4000-8000-000000003059/99999999999999999999999999999999.webp');
-- 3059 joined and has XP, but their name reverses text, so they are not listed.
update public.profiles
set avatar_path = '00000000-0000-4000-8000-000000003059/99999999999999999999999999999999.webp'
where user_id = '00000000-0000-4000-8000-000000003059';
update public.profiles set avatar_path = user_id::text || '/' || repeat(
  case user_id
    when '00000000-0000-4000-8000-000000002001' then 'a'
    when '00000000-0000-4000-8000-000000002002' then 'b'
    when '00000000-0000-4000-8000-000000002003' then 'c'
    when '00000000-0000-4000-8000-000000002004' then 'd'
    else 'e' end, 32) || '.webp'
where user_id in ('00000000-0000-4000-8000-000000002001', '00000000-0000-4000-8000-000000002002',
                  '00000000-0000-4000-8000-000000002003', '00000000-0000-4000-8000-000000002004',
                  '00000000-0000-4000-8000-000000003058');

select results_eq(
  $$ select cmd, roles from pg_policies
     where schemaname = 'storage' and tablename = 'objects'
       and policyname = 'anyone selects a listed learner''s current picture' $$,
  $$ values ('SELECT'::text, array['anon', 'authenticated']::name[]) $$,
  '[T-08] the public picture policy allows select only, to anonymous and signed-in callers');

-- Storage sets the operation of each request; only its authenticated download
-- route may read a listed picture.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('storage.operation', 'storage.object.get_authenticated', true);
set local role anon;
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' order by name $$,
  array['00000000-0000-4000-8000-000000002001/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp',
        '00000000-0000-4000-8000-000000002002/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp',
        '00000000-0000-4000-8000-000000003058/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp'],
  '[FR-PRF-02] anonymous downloads the current picture of each listed learner, the first 50 or not');
select is_empty(
  $$ select 1 from storage.objects
     where name = '00000000-0000-4000-8000-000000002003/cccccccccccccccccccccccccccccccc.webp' $$,
  '[T-08] anonymous cannot read the picture of a learner who has not joined');
select is_empty(
  $$ select 1 from storage.objects
     where name = '00000000-0000-4000-8000-000000002004/dddddddddddddddddddddddddddddddd.webp' $$,
  '[T-26] anonymous cannot read a removed learner''s picture');
select is_empty(
  $$ select 1 from storage.objects
     where name = '00000000-0000-4000-8000-000000002001/a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0a0.webp' $$,
  '[T-08] anonymous cannot read an older object in a listed learner''s folder');
select is_empty(
  $$ select 1 from storage.objects
     where name = '00000000-0000-4000-8000-000000003059/99999999999999999999999999999999.webp' $$,
  '[T-07] [T-26] anonymous cannot read the picture of a learner kept off the list by their name');
select set_config('storage.operation', 'storage.object.sign', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot sign a URL for a listed learner''s picture');
select set_config('storage.operation', 'storage.object.sign_many', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot sign URLs in bulk for a listed learner''s picture');
select set_config('storage.operation', 'storage.object.list', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot list a listed learner''s picture');
select set_config('storage.operation', 'object.get_authenticated_info', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot read the details of a listed learner''s picture');
select set_config('storage.operation', 'object.head_authenticated_info', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot ask for the headers of a listed learner''s picture');
select set_config('storage.operation', 'storage.object.info_authenticated', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot read the stored details of a listed learner''s picture');
select set_config('storage.operation', 'storage.object.copy', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot copy a listed learner''s picture');
select set_config('storage.operation', '', true);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-26] [T-08] anonymous cannot read, with no Storage operation, a listed learner''s picture');
reset role;
select set_config('storage.operation', '', true);

-- Learner C reads their own folder and the listed pictures, nothing else.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002003","role":"authenticated","aal":"aal1"}', true);
select set_config('storage.operation', 'storage.object.get_authenticated', true);
set local role authenticated;
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' order by name $$,
  array['00000000-0000-4000-8000-000000002001/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp',
        '00000000-0000-4000-8000-000000002002/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp',
        '00000000-0000-4000-8000-000000002003/cccccccccccccccccccccccccccccccc.webp',
        '00000000-0000-4000-8000-000000003058/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp'],
  '[T-08] a learner downloads their own pictures and the listed learners'' current ones only');
select set_config('storage.operation', 'storage.object.sign', true);
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' order by name $$,
  array['00000000-0000-4000-8000-000000002003/cccccccccccccccccccccccccccccccc.webp'],
  '[T-26] a learner can sign only their own pictures, never a listed learner''s');
reset role;

-- An admin at aal1, then at aal2: the listed pictures, like anyone.
select set_config('storage.operation', 'storage.object.get_authenticated', true);
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002009","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 3,
  '[T-08] an admin at aal1 downloads only the three listed learners'' current pictures');
reset role;
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000002009","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select is((select count(*)::int from storage.objects where bucket_id = 'avatars'), 3,
  '[T-08] an admin at aal2 downloads only the three listed learners'' current pictures');
reset role;

-- A leaves: their picture stops being public at once.
update public.profiles set on_leaderboard = false where user_id = '00000000-0000-4000-8000-000000002001';
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select set_config('storage.operation', 'storage.object.get_authenticated', true);
set local role anon;
select is_empty(
  $$ select 1 from storage.objects where name like '00000000-0000-4000-8000-000000002001/%' $$,
  '[T-08] a learner who left has no public picture');
select is_empty(
  $$ select 1 from public.leaderboard() where user_id = '00000000-0000-4000-8000-000000002001' $$,
  '[T-08] a learner who left is not on the leaderboard');
reset role;

-- A user who is deleted leaves no total, no counter row and no place.
select isnt_empty(
  $$ select 1 from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002002' $$,
  '[T-17] B has a stored total before deletion');
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where name like '00000000-0000-4000-8000-000000002002/%';
delete from auth.users where id = '00000000-0000-4000-8000-000000002002';
select is_empty(
  $$ select 1 from private.xp_totals where user_id = '00000000-0000-4000-8000-000000002002' $$,
  '[T-17] a deleted learner''s stored total is gone');
select is_empty(
  $$ select 1 from public.leaderboard() where user_id = '00000000-0000-4000-8000-000000002002' $$,
  '[T-17] a deleted learner is gone from the leaderboard');
delete from auth.users where id = '00000000-0000-4000-8000-000000002001';
select is_empty(
  $$ select 1 from private.leaderboard_changes where user_id = '00000000-0000-4000-8000-000000002001' $$,
  '[T-17] the join counter goes with the user');
select is_empty(
  $$ select 1
     from private.xp_totals as total
     full join (select user_id, sum(xp)::integer as xp from public.completions group by user_id) as sums
       on sums.user_id = total.user_id
     where total.xp is distinct from sums.xp $$,
  '[FR-PRG-04] after deletions every stored total still equals the sum of its completions');

-- The trigger and the functions: owner's rights, a pinned search path, and
-- the trigger runs after the completion trigger has set the XP.
select has_trigger('public', 'completions', 'completions_after_insert',
  '[FR-PRG-04] completions has the total trigger');
select is(
  (select bool_and(has_function_privilege(r, f, 'execute') = false)
   from unnest(array['anon', 'authenticated', 'service_role']) r,
        unnest(array['private.completions_after_insert()', 'private.count_leaderboard_change()']) f),
  true, '[T-08] no API role may call the trigger function or the private counter');
select is(
  (select array_agg(format('%s:%s', r, f) order by format('%s:%s', r, f) collate "C")
   from unnest(array['anon', 'authenticated']) r,
        unnest(array['public.leaderboard()', 'public.leaderboard_standing()',
                     'public.admin_leaderboard()', 'public.set_leaderboard_block(uuid, boolean)',
                     'public.count_leaderboard_change()', 'listing.is_listed_picture(text)']) f
   where has_function_privilege(r, f, 'execute')),
  array['anon:listing.is_listed_picture(text)', 'anon:public.leaderboard()',
        'authenticated:listing.is_listed_picture(text)', 'authenticated:public.admin_leaderboard()',
        'authenticated:public.count_leaderboard_change()', 'authenticated:public.leaderboard()',
        'authenticated:public.leaderboard_standing()',
        'authenticated:public.set_leaderboard_block(uuid, boolean)'],
  '[T-25] each role may call exactly the leaderboard functions this plan grants it');

select * from finish();
rollback;
