-- Frames (docs/spec/15-leaderboard-and-frames-plan.md sections 3.1 and 3.2;
-- ADR-0039; T-08, T-14, T-30): the catalog, purchases, the worn frame, the
-- two functions and the counter, as anonymous, learners, an admin at aal1 and
-- an admin at aal2. The brief's rule: a purchase leaves XP earned, the public
-- list and the buyer's standing exactly as they were.
--
-- Two purchases sent together are in e2e/frames-journey.spec.ts: this tool
-- runs in one transaction and cannot hold a second one open.
begin;
create extension if not exists pgtap with schema extensions;
select plan(83);

-- Learners: S is short (25 XP), R is rich (95 XP) and listed, O owns a frame
-- already (50 XP) and is listed, N has XP (50) but no profile row, and an
-- admin with no XP.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000004001', 'frames-s@example.test'),
  ('00000000-0000-4000-8000-000000004003', 'frames-r@example.test'),
  ('00000000-0000-4000-8000-000000004004', 'frames-o@example.test'),
  ('00000000-0000-4000-8000-000000004005', 'frames-n@example.test'),
  ('00000000-0000-4000-8000-000000004009', 'frames-admin@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000004009');

-- A published course with four lessons: 10, 15, 20 and 50 XP.
alter table public.courses disable trigger courses_before_write;
alter table public.lessons disable trigger lessons_before_write;
insert into public.courses (id, slug, title, summary, status) values
  ('10000000-0000-4000-8000-000000004001', 'frames-course', 'Frames course', 'Course.', 'published');
insert into public.chapters (id, course_id, title) values
  ('20000000-0000-4000-8000-000000004001', '10000000-0000-4000-8000-000000004001', 'Chapter');
insert into public.lessons
  (id, course_id, chapter_id, slug, title, instructions_md, tests, status, xp, position,
   gradable_changed_at, validated_at, published_at)
select format('30000000-0000-4000-8000-00000000400%s', n)::uuid,
       '10000000-0000-4000-8000-000000004001', '20000000-0000-4000-8000-000000004001',
       format('frames-lesson-%s', n), format('Lesson %s', n), 'Print hi.',
       '[{"id":"t1","name":"Prints hi","expected":"hi"}]', 'published', xp, n,
       now() - interval '2 hours', now() - interval '1 hour', now() - interval '1 hour'
from (values (1, 10), (2, 15), (3, 20), (4, 50)) as l (n, xp);
alter table public.courses enable trigger courses_before_write;
alter table public.lessons enable trigger lessons_before_write;

insert into public.completions (user_id, lesson_id) values
  ('00000000-0000-4000-8000-000000004001', '30000000-0000-4000-8000-000000004001'),
  ('00000000-0000-4000-8000-000000004001', '30000000-0000-4000-8000-000000004002'),
  ('00000000-0000-4000-8000-000000004003', '30000000-0000-4000-8000-000000004001'),
  ('00000000-0000-4000-8000-000000004003', '30000000-0000-4000-8000-000000004002'),
  ('00000000-0000-4000-8000-000000004003', '30000000-0000-4000-8000-000000004003'),
  ('00000000-0000-4000-8000-000000004003', '30000000-0000-4000-8000-000000004004'),
  ('00000000-0000-4000-8000-000000004004', '30000000-0000-4000-8000-000000004004'),
  ('00000000-0000-4000-8000-000000004005', '30000000-0000-4000-8000-000000004004');
delete from public.profiles where user_id = '00000000-0000-4000-8000-000000004005';
update public.profiles set on_leaderboard = true
where user_id in ('00000000-0000-4000-8000-000000004003', '00000000-0000-4000-8000-000000004004');

-- A frame the catalog no longer sells, which O bought while it did.
insert into public.cosmetics (id, kind, price, position, active) values
  ('retired-ring', 'frame', 10, 99, false);
insert into public.purchases (user_id, cosmetic_id, price) values
  ('00000000-0000-4000-8000-000000004004', 'ring-rose', 30),
  ('00000000-0000-4000-8000-000000004004', 'retired-ring', 10);

-- Before any purchase by R: XP earned, the public list and R's standing.
create temp table totals_before as select user_id, xp, reached_at from private.xp_totals;
create temp table board_before as
  select place, user_id, display_name, xp, picture_path from public.leaderboard();
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004003","role":"authenticated","aal":"aal1"}', true);
create temp table standing_before as select * from public.leaderboard_standing();

-- The schema.
select is(
  (select relrowsecurity from pg_class where oid = 'public.cosmetics'::regclass),
  true, '[T-08] row level security is on for cosmetics');
select is(
  (select relrowsecurity from pg_class where oid = 'public.purchases'::regclass),
  true, '[T-08] row level security is on for purchases');
select is(
  (select relrowsecurity from pg_class where oid = 'private.frame_changes'::regclass),
  true, '[T-08] row level security is on for the frame counter');
select results_eq(
  $$ select id, kind, price, position from public.cosmetics where active order by position $$,
  $$ values ('ring-sky', 'frame', 30, 1), ('ring-mint', 'frame', 30, 2),
       ('ring-rose', 'frame', 30, 3), ('ring-violet', 'frame', 30, 4),
       ('double-silver', 'frame', 60, 5), ('dash-lime', 'frame', 60, 6),
       ('split-sky-rose', 'frame', 120, 7), ('split-mint-violet', 'frame', 120, 8) $$,
  '[FR-FRM-01] the catalog holds the plan''s eight frames, in order, at its prices');
select is(
  (select bool_or(has_table_privilege(r, t, p))
   from unnest(array['anon', 'authenticated']) r,
        unnest(array['public.cosmetics', 'public.purchases']) t,
        unnest(array['insert', 'update', 'delete', 'truncate']) p),
  false, '[T-30] no client role may write the catalog or a purchase');
select is(
  (select bool_or(has_table_privilege(r, 'private.frame_changes', p))
   from unnest(array['anon', 'authenticated', 'service_role']) r,
        unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p),
  false, '[T-08] no API role has any right on the frame counter');
select is(
  has_table_privilege('anon', 'public.purchases', 'select'), false,
  '[T-08] anonymous has no right to read purchases');
select is(
  (select bool_or(has_column_privilege(r, 'public.profiles', 'frame', p))
   from unnest(array['anon', 'authenticated']) r, unnest(array['insert', 'update']) p),
  false, '[T-30] no client role may write the worn frame');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('Bad ID', 'frame', 10, 50) $$,
  '23514', null, '[FR-FRM-01] an ID is lower-case letters, digits and hyphens');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('x', 'frame', 10, 50) $$,
  '23514', null, '[FR-FRM-01] an ID has at least two characters');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('name-colour', 'banner', 10, 50) $$,
  '23514', null, '[FR-FRM-01] frames are the only kind');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('free-ring', 'frame', 0, 50) $$,
  '23514', null, '[FR-FRM-01] a price is at least 1');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('dear-ring', 'frame', 100001, 50) $$,
  '23514', null, '[FR-FRM-01] a price is at most 100000');
select throws_ok(
  $$ insert into public.cosmetics (id, kind, price, position) values ('twin-ring', 'frame', 10, 1) $$,
  '23505', null, '[FR-FRM-01] two items cannot share a position');
select throws_ok(
  $$ delete from public.cosmetics where id = 'ring-rose' $$,
  '23503', null, '[FR-FRM-01] an item someone bought cannot be deleted');
select throws_ok(
  $$ update public.profiles set frame = 'no-such-frame' where user_id = '00000000-0000-4000-8000-000000004001' $$,
  '23503', null, '[FR-FRM-03] the worn frame names an item of the catalog');

-- Anonymous.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq(
  $$ select count(*)::int from public.cosmetics $$, $$ values (8) $$,
  '[FR-FRM-01] anonymous reads the active catalog, not an item it no longer sells');
select throws_ok($$ select * from public.purchases $$, '42501', null,
  '[T-08] anonymous cannot read purchases');
select throws_ok($$ select public.buy_cosmetic('ring-sky') $$, '42501', null,
  '[T-30] anonymous cannot buy');
select throws_ok($$ select public.wear_frame('ring-sky') $$, '42501', null,
  '[T-30] anonymous cannot wear a frame');
select throws_ok($$ select private.count_frame_change() $$, '42501', null,
  '[T-14] anonymous cannot call the frame counter');
select throws_ok($$ insert into public.cosmetics (id, kind, price, position) values ('mine', 'frame', 1, 60) $$,
  '42501', null, '[T-30] anonymous cannot add to the catalog');
reset role;

-- Learner S: 25 XP, short of every frame.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(public.buy_cosmetic('ring-sky'), 'not_enough_xp',
  '[FR-FRM-02] [T-30] a learner short of the price is refused');
select is(public.buy_cosmetic('retired-ring'), 'not_found',
  '[FR-FRM-02] an item the catalog no longer sells is not found');
select is(public.buy_cosmetic('no-such-frame'), 'not_found',
  '[FR-FRM-02] an unknown ID is not found');
select is(public.buy_cosmetic(null), 'not_found',
  '[FR-FRM-02] no ID is not found');
select is(public.wear_frame('ring-rose'), 'not_owned',
  '[FR-FRM-03] [T-30] a learner cannot wear a frame another learner bought');
select is(public.wear_frame('ring-sky'), 'not_owned',
  '[FR-FRM-03] [T-30] a learner cannot wear a frame they have not bought');
select throws_ok(
  $$ insert into public.purchases (user_id, cosmetic_id, price)
     values ('00000000-0000-4000-8000-000000004001', 'ring-sky', 1) $$,
  '42501', null, '[T-30] a learner cannot insert a purchase directly');
select throws_ok(
  $$ update public.purchases set price = 1 $$,
  '42501', null, '[T-30] a learner cannot change a purchase');
select throws_ok(
  $$ delete from public.purchases $$,
  '42501', null, '[T-30] a learner cannot delete a purchase, to buy it again');
select throws_ok(
  $$ update public.profiles set frame = 'ring-sky'
     where user_id = '00000000-0000-4000-8000-000000004001' $$,
  '42501', null, '[T-30] a learner cannot set the worn frame directly');
select throws_ok(
  $$ update public.cosmetics set price = 1 $$,
  '42501', null, '[T-30] a learner cannot change a price');
select is_empty(
  $$ select 1 from public.purchases where user_id = '00000000-0000-4000-8000-000000004004' $$,
  '[T-08] a learner cannot read another learner''s purchases');
reset role;
select is_empty(
  $$ select 1 from public.purchases where user_id = '00000000-0000-4000-8000-000000004001' $$,
  '[FR-FRM-02] [T-30] a refused purchase writes nothing');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004001'),
  null, '[FR-FRM-03] a refused purchase wears nothing');

-- The counter: thirty changes an hour, counted by the functions themselves,
-- so these calls straight to them are counted. S has made six above.
select is(
  (select hits from private.frame_changes where user_id = '00000000-0000-4000-8000-000000004001'),
  6, '[T-14] each buy and wear called straight to the database is counted, refused or not');
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(
  (select bool_and(public.wear_frame(null) = 'taken_off') from generate_series(1, 24)),
  true, '[T-14] up to thirty frame changes in an hour go through');
select is(public.wear_frame(null), 'rate_limited',
  '[T-14] the thirty-first frame change in an hour is refused: wearing');
select is(public.buy_cosmetic('ring-sky'), 'rate_limited',
  '[T-14] the thirty-first frame change in an hour is refused: buying');
select throws_ok($$ select private.count_frame_change() $$, '42501', null,
  '[T-14] a learner cannot call the frame counter to spend another learner''s changes or their own');
select results_eq(
  $$ select count(*)::int from public.cosmetics $$, $$ values (8) $$,
  '[FR-FRM-01] a learner reads the active catalog, not an item it no longer sells');
reset role;

-- Learner N has XP but no profile row: nothing is bought or worn.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004005","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select public.buy_cosmetic('ring-sky') $$, 'P0002', null,
  '[T-30] a learner with no profile row cannot buy: nothing to wear it on');
select throws_ok($$ select public.wear_frame(null) $$, 'P0002', null,
  '[T-30] a learner with no profile row is told nothing changed, not taken off');
reset role;
select is_empty(
  $$ select 1 from public.purchases where user_id = '00000000-0000-4000-8000-000000004005' $$,
  '[T-30] a refused purchase with no profile row is undone');

-- Learner R: 95 XP, listed.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(public.buy_cosmetic('ring-sky'), 'bought',
  '[FR-FRM-02] a learner with enough XP to spend buys a frame');
select results_eq(
  $$ select cosmetic_id, price from public.purchases $$,
  $$ values ('ring-sky'::text, 30) $$,
  '[FR-FRM-02] the learner reads their one purchase, at the catalog''s price');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004003'),
  'ring-sky', '[FR-FRM-02] buying wears the frame');
select is(public.buy_cosmetic('ring-sky'), 'already_owned',
  '[FR-FRM-02] buying a frame twice answers already owned');
select results_eq(
  $$ select count(*)::int, sum(price)::int from public.purchases $$,
  $$ values (1, 30) $$,
  '[FR-FRM-02] [T-30] a frame bought twice is charged once');
select is(public.buy_cosmetic('split-sky-rose'), 'not_enough_xp',
  '[FR-FRM-04] [T-30] XP to spend is XP earned less what was spent: 65 does not buy 120');
select is(public.buy_cosmetic('double-silver'), 'bought',
  '[FR-FRM-04] 65 XP to spend buys a frame of 60');
select is(public.buy_cosmetic('ring-mint'), 'not_enough_xp',
  '[FR-FRM-04] [T-30] 5 XP to spend does not buy a frame of 30');
select is(
  (select 95 - sum(price)::int from public.purchases), 5,
  '[FR-FRM-04] [T-30] XP to spend never goes below 0: 95 earned, 90 spent');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004003'),
  'double-silver', '[FR-FRM-02] the latest frame bought is the one worn');
select is(public.wear_frame('ring-sky'), 'wearing',
  '[FR-FRM-03] a learner wears a frame they own');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004003'),
  'ring-sky', '[FR-FRM-03] the frame worn is the one chosen');
select is(public.wear_frame('ring-mint'), 'not_owned',
  '[FR-FRM-03] [T-30] a frame not owned is refused');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004003'),
  'ring-sky', '[FR-FRM-03] a refused frame leaves the worn one as it was');
select is(public.wear_frame(null), 'taken_off',
  '[FR-FRM-03] a learner takes their frame off');
select is(
  (select frame from public.profiles where user_id = '00000000-0000-4000-8000-000000004003'),
  null, '[FR-FRM-03] with the frame off, none is worn');
select is(public.wear_frame(), 'taken_off',
  '[FR-FRM-03] naming no frame takes the frame off too');
select is(public.wear_frame('ring-sky'), 'wearing',
  '[FR-FRM-03] a learner puts an owned frame back on');
select is(public.wear_frame('ring-sky'), 'wearing',
  '[FR-FRM-03] wearing the frame already worn changes nothing and says so');
reset role;

-- The brief's rule (docs/spec/15-leaderboard-and-frames-plan.md section 0).
select is_empty(
  $$ (select user_id, xp, reached_at from private.xp_totals
      except select user_id, xp, reached_at from totals_before)
     union all
     (select user_id, xp, reached_at from totals_before
      except select user_id, xp, reached_at from private.xp_totals) $$,
  '[FR-PRG-04] [FR-FRM-04] purchases leave every stored XP total exactly as it was');
select results_eq(
  $$ select place, user_id, display_name, xp, picture_path from public.leaderboard() order by place $$,
  $$ select place, user_id, display_name, xp, picture_path from board_before order by place $$,
  '[FR-FRM-04] [FR-LDB-03] purchases leave the public list exactly as it was');
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004003","role":"authenticated","aal":"aal1"}', true);
select results_eq(
  $$ select * from public.leaderboard_standing() $$,
  $$ select * from standing_before $$,
  '[FR-FRM-04] purchases leave the buyer''s standing exactly as it was: XP earned and place');

-- A later price change leaves a past purchase as it was.
update public.cosmetics set price = 45 where id = 'ring-sky';
select is(
  (select price from public.purchases
   where user_id = '00000000-0000-4000-8000-000000004003' and cosmetic_id = 'ring-sky'),
  30, '[FR-FRM-02] a later price change does not touch a past purchase');

-- The worn frame on the public list.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select results_eq(
  $$ select frame from public.leaderboard() where display_name = 'frames-r' $$,
  $$ values ('ring-sky'::text) $$,
  '[FR-FRM-03] the public list carries a listed learner''s worn frame');
select results_eq(
  $$ select frame from public.leaderboard() where display_name = 'frames-o' $$,
  $$ values (null::text) $$,
  '[FR-FRM-03] a listed learner who wears no frame has none on the list');
reset role;

-- Learner O wears a frame the catalog no longer sells.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004004","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(public.wear_frame('retired-ring'), 'wearing',
  '[FR-FRM-03] a frame bought while it was sold stays wearable');
select results_eq(
  $$ select count(*)::int from public.purchases $$, $$ values (2) $$,
  '[T-08] a learner reads their own purchases, both of them');
reset role;

-- An admin at aal1.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004009","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok($$ select * from public.admin_leaderboard() $$, '42501', null,
  '[T-19] an admin at aal1 cannot read the owner''s list');
select results_eq(
  $$ select count(*)::int from public.cosmetics $$, $$ values (8) $$,
  '[FR-FRM-01] an admin at aal1 reads the active catalog');
select is_empty($$ select 1 from public.purchases $$,
  '[T-08] an admin at aal1 reads no learner''s purchases');
select throws_ok(
  $$ insert into public.purchases (user_id, cosmetic_id, price)
     values ('00000000-0000-4000-8000-000000004009', 'ring-sky', 1) $$,
  '42501', null, '[T-30] an admin at aal1 cannot insert a purchase');
reset role;

-- An admin at aal2.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000004009","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq(
  $$ select frame from public.admin_leaderboard() where display_name = 'frames-r' $$,
  $$ values ('ring-sky'::text) $$,
  '[FR-LDB-04] [FR-FRM-03] the owner''s list carries the worn frame');
select is_empty($$ select 1 from public.purchases $$,
  '[T-08] an admin at aal2 reads no learner''s purchases either');
select results_eq(
  $$ select count(*)::int from public.cosmetics $$, $$ values (8) $$,
  '[FR-FRM-01] an admin at aal2 reads the active catalog, not an item it no longer sells');
select is(public.buy_cosmetic('ring-sky'), 'not_enough_xp',
  '[T-30] an admin at aal2 buys with their own XP, like anyone: none');
select throws_ok(
  $$ insert into public.purchases (user_id, cosmetic_id, price)
     values ('00000000-0000-4000-8000-000000004009', 'ring-sky', 1) $$,
  '42501', null, '[T-30] an admin at aal2 cannot insert a purchase');
select throws_ok(
  $$ update public.profiles set frame = 'ring-sky'
     where user_id = '00000000-0000-4000-8000-000000004009' $$,
  '42501', null, '[T-30] an admin at aal2 cannot set a worn frame directly');
select throws_ok(
  $$ update public.cosmetics set active = false $$,
  '42501', null, '[T-30] an admin at aal2 cannot change the catalog: it changes by migration');
reset role;

select * from finish();
rollback;
