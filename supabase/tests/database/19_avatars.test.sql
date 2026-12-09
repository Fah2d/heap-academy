-- Profile pictures (docs/spec/12-profile-picture-plan.md section 2; FR-PRF-02,
-- T-08, T-14). The `avatars` bucket is private; its objects, the profile's
-- `avatar_path` and the change counter, as anonymous, a learner, another
-- learner's folder, an admin at aal1 and an admin at aal2.
begin;
create extension if not exists pgtap with schema extensions;
select plan(53);

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000001901', 'picture-a@example.test'),
  ('00000000-0000-4000-8000-000000001902', 'picture-b@example.test'),
  ('00000000-0000-4000-8000-000000001903', 'picture-admin@example.test');
insert into public.admins (user_id) values ('00000000-0000-4000-8000-000000001903');

-- One picture each for A and B, written as the owner (as the Storage service would).
insert into storage.objects (bucket_id, name) values
  ('avatars', '00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp'),
  ('avatars', '00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp');
update public.profiles
  set avatar_path = '00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp'
  where user_id = '00000000-0000-4000-8000-000000001902';

-- The Storage API sets this flag for its own deletes; here it lets the
-- policies, not the schema's guard against direct deletes, decide.
select set_config('storage.allow_delete_query', 'true', true);

-- The bucket.
select results_eq(
  $$ select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'avatars' $$,
  $$ values (false, 262144::bigint, '{image/webp}'::text[]) $$,
  '[T-08] the avatars bucket is private, 256 KB at most, WebP only');
select is(
  (select count(*)::int from pg_policies
   where schemaname = 'storage' and tablename = 'objects' and cmd = 'UPDATE'
     and (qual like '%avatars%' or with_check like '%avatars%')),
  0, '[T-08] no policy lets anyone update an avatar object');
-- A listed learner's current picture is public, through one select policy
-- (docs/spec/15-leaderboard-and-frames-plan.md section 1.1, tested in
-- 20_leaderboard.test.sql). Every other avatar policy is for signed-in users.
select is(
  (select array_agg(distinct r order by r) from pg_policies, unnest(roles) r
   where schemaname = 'storage' and tablename = 'objects'
     and (qual like '%avatars%' or with_check like '%avatars%')
     and policyname <> 'anyone selects a listed learner''s current picture'),
  array['authenticated']::name[], '[T-08] only signed-in users have avatar policies, but for the listed picture');

-- The counter table: closed by default.
select is(
  (select relrowsecurity from pg_class where oid = 'private.avatar_changes'::regclass),
  true, '[T-14] row level security is on for the picture change counter');
select is(
  (select count(*)::int from pg_policies where schemaname = 'private' and tablename = 'avatar_changes'),
  0, '[T-14] the picture change counter has no policy');
select is(
  (select bool_or(has_table_privilege(r, 'private.avatar_changes', p))
   from unnest(array['anon', 'authenticated', 'service_role']) r,
        unnest(array['select', 'insert', 'update', 'delete']) p),
  false, '[T-14] no API role has any right on the picture change counter');

-- Anonymous.
select set_config('request.jwt.claims', '{"role":"anon"}', true);
set local role anon;
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-08] anonymous reads no avatar object');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/cccccccccccccccccccccccccccccccc.webp') $$,
  '42501', null, '[T-08] anonymous cannot write an avatar object');
with gone as (delete from storage.objects where bucket_id = 'avatars' returning 1)
select is(count(*)::int, 0, '[T-08] anonymous deletes no avatar object') from gone;
with changed as (update storage.objects set name = name where bucket_id = 'avatars' returning 1)
select is(count(*)::int, 0, '[T-08] anonymous changes no avatar object') from changed;
select throws_ok($$ update public.profiles set avatar_path = null $$, '42501', null,
  '[T-08] anonymous cannot change a picture path');
select throws_ok('select public.count_avatar_change()', '42501', null,
  '[T-14] anonymous cannot call the picture change counter');
reset role;

-- Learner A.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000001901","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' $$,
  array['00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp'],
  '[T-08] a learner reads only the objects in their own folder');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/cccccccccccccccccccccccccccccccc.webp') $$,
  '[FR-PRF-02] a learner writes a picture into their own folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001902/cccccccccccccccccccccccccccccccc.webp') $$,
  '42501', null, '[T-08] a learner cannot write into another user''s folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001999/cccccccccccccccccccccccccccccccc.webp') $$,
  '42501', 'new row violates row-level security policy for table "objects"',
  '[T-20] a folder with no learner is refused in the same words as another learner''s, so a user ID is not confirmed');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/dddddddddddddddddddddddddddddddd.png') $$,
  '42501', null, '[T-08] a learner cannot write a name the server does not make');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/sub/dddddddddddddddddddddddddddddddd.webp') $$,
  '42501', null, '[T-08] a learner cannot write into a folder inside their own');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('other-bucket', '00000000-0000-4000-8000-000000001901/dddddddddddddddddddddddddddddddd.webp') $$,
  '42501', null, '[T-08] a learner cannot write outside the avatars bucket');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/dddddddddddddddddddddddddddddddd.webp') $$,
  '[FR-PRF-02] a third object fits in a folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp') $$,
  '42501', null, '[T-14] a fourth object in one folder is refused');
with changed as (update storage.objects set name = name where bucket_id = 'avatars' returning 1)
select is(count(*)::int, 0, '[T-08] a learner changes no object, not even their own') from changed;
with gone as (
  delete from storage.objects
  where name = '00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp'
  returning 1)
select is(count(*)::int, 0, '[T-08] a learner cannot delete another user''s picture') from gone;
with gone as (
  delete from storage.objects
  where name in ('00000000-0000-4000-8000-000000001901/cccccccccccccccccccccccccccccccc.webp',
                 '00000000-0000-4000-8000-000000001901/dddddddddddddddddddddddddddddddd.webp')
  returning 1)
select is(count(*)::int, 2, '[FR-PRF-02] a learner deletes their own pictures') from gone;
with changed as (
  update public.profiles
  set avatar_path = '00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp'
  returning 1)
select is(count(*)::int, 1, '[FR-PRF-02] a learner sets their own picture path') from changed;
select throws_ok(
  $$ update public.profiles
     set avatar_path = '00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp' $$,
  '23514', null, '[T-08] a picture path in another user''s folder is refused');
select throws_ok(
  $$ update public.profiles
     set avatar_path = '00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png' $$,
  '23514', null, '[T-08] a picture path that is not a WebP object is refused');
select throws_ok(
  $$ update public.profiles
     set avatar_path = '00000000-0000-4000-8000-000000001901/../00000000-0000-4000-8000-000000001902/b.webp' $$,
  '23514', null, '[T-08] a picture path that leaves its folder is refused');
with changed as (
  update public.profiles set avatar_path = null
  where user_id = '00000000-0000-4000-8000-000000001902'
  returning 1)
select is(count(*)::int, 0, '[T-08] a learner cannot change another user''s picture path') from changed;
select is(
  (select array_agg(public.count_avatar_change()) from generate_series(1, 11)),
  array[true, true, true, true, true, true, true, true, true, true, false],
  '[T-14] ten picture changes an hour are counted as allowed, the eleventh is refused');
reset role;

select is(
  (select hits from private.avatar_changes where user_id = '00000000-0000-4000-8000-000000001901'),
  11, '[T-14] the counter keeps one row for the learner this hour');

-- Learner B's count is their own.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000001902","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is(public.count_avatar_change(), true,
  '[T-14] another learner''s changes do not use up this learner''s allowance');
select results_eq(
  $$ select avatar_path from public.profiles $$,
  array['00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp'],
  '[T-08] another learner''s picture path is unchanged');
reset role;

-- An admin at aal1, then at aal2: their own folder only, like a learner.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000001903","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$,
  '[T-08] an admin at aal1 reads no learner''s picture');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001901/ffffffffffffffffffffffffffffffff.webp') $$,
  '42501', null, '[T-08] an admin at aal1 cannot write into a learner''s folder');
with gone as (delete from storage.objects where bucket_id = 'avatars' returning 1)
select is(count(*)::int, 0, '[T-08] an admin at aal1 deletes no learner''s picture') from gone;
with changed as (
  update public.profiles set avatar_path = null
  where user_id <> '00000000-0000-4000-8000-000000001903' returning 1)
select is(count(*)::int, 0, '[T-08] an admin at aal1 changes no learner''s picture path') from changed;
select lives_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001903/ffffffffffffffffffffffffffffffff.webp') $$,
  '[FR-PRF-02] an admin at aal1 writes a picture into their own folder');
reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-000000001903","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' $$,
  array['00000000-0000-4000-8000-000000001903/ffffffffffffffffffffffffffffffff.webp'],
  '[T-08] an admin at aal2 reads only their own picture');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name)
     values ('avatars', '00000000-0000-4000-8000-000000001902/ffffffffffffffffffffffffffffffff.webp') $$,
  '42501', null, '[T-08] an admin at aal2 cannot write into a learner''s folder');
with gone as (
  delete from storage.objects
  where bucket_id = 'avatars' and name not like '00000000-0000-4000-8000-000000001903/%'
  returning 1)
select is(count(*)::int, 0, '[T-08] an admin at aal2 deletes no learner''s picture') from gone;
with changed as (
  update public.profiles set avatar_path = null
  where user_id <> '00000000-0000-4000-8000-000000001903' returning 1)
select is(count(*)::int, 0, '[T-08] an admin at aal2 changes no learner''s picture path') from changed;
with changed as (update storage.objects set name = name where bucket_id = 'avatars' returning 1)
select is(count(*)::int, 0, '[T-08] an admin at aal2 changes no object') from changed;
reset role;

-- What is left, as the owner.
select results_eq(
  $$ select name from storage.objects where bucket_id = 'avatars' order by name $$,
  array[
    '00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp',
    '00000000-0000-4000-8000-000000001902/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.webp',
    '00000000-0000-4000-8000-000000001903/ffffffffffffffffffffffffffffffff.webp'],
  '[T-08] every refused delete left its object in place');
select throws_ok(
  $$ insert into public.profiles (user_id, display_name, avatar_path)
     values ('00000000-0000-4000-8000-000000001999', 'x',
             '00000000-0000-4000-8000-000000001901/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp') $$,
  '23514', null, '[T-08] the path check holds for every writer, the owner too');

-- The trigger holds on the row that is committed, whoever inserts it: Storage
-- checks the policies in a savepoint it rolls back, then inserts as its own
-- role, which no policy limits. The owner stands in for that role here.
select has_trigger('storage', 'objects', 'avatars_folder_guard',
  '[T-14] storage.objects has the avatars folder guard');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values
     ('avatars', '00000000-0000-4000-8000-000000001901/cccccccccccccccccccccccccccccccc.webp') $$,
  '[FR-PRF-02] the guard lets a second object into a folder');
select lives_ok(
  $$ insert into storage.objects (bucket_id, name) values
     ('avatars', '00000000-0000-4000-8000-000000001901/dddddddddddddddddddddddddddddddd.webp') $$,
  '[FR-PRF-02] the guard lets a third object into a folder');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
     ('avatars', '00000000-0000-4000-8000-000000001901/eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee.webp') $$,
  '42501', 'new row violates row-level security policy for table "objects"',
  '[T-14] [T-25] a fourth object is refused even to a role no policy limits');
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
     ('avatars', '00000000-0000-4000-8000-000000001999/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp') $$,
  '42501', 'new row violates row-level security policy for table "objects"',
  '[T-17] no object goes into the folder of a user who does not exist');
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-4000-8000-00000000dead","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select throws_ok(
  $$ insert into storage.objects (bucket_id, name) values
     ('avatars', '00000000-0000-4000-8000-00000000dead/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.webp') $$,
  '42501', 'new row violates row-level security policy for table "objects"',
  '[T-17] a deleted account''s token cannot upload into its old folder');
reset role;
select is(
  (select count(*)::int from private.avatar_changes
   where user_id = '00000000-0000-4000-8000-000000001901'),
  1, '[T-14] the learner has one counter row');
delete from auth.users where id = '00000000-0000-4000-8000-000000001901';
select is_empty(
  $$ select 1 from private.avatar_changes where user_id = '00000000-0000-4000-8000-000000001901' $$,
  '[T-17] the picture change counter goes with the user');

select * from finish();
rollback;
