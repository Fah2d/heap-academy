-- The leaderboard's data (docs/spec/15-leaderboard-and-frames-plan.md
-- sections 0 and 1.1; ADR-0036, ADR-0037, ADR-0038; T-08, T-10, T-14).
--
-- 1. `private.xp_totals`: XP earned per learner, kept by a trigger on
--    completions, which are insert only, so the total cannot drift through
--    an update. Backfilled here from the completions already stored.
-- 2. Two profile columns: `on_leaderboard`, which the learner sets on their
--    own row, and `leaderboard_blocked`, which only the owner's function sets.
-- 3. "Listed", written once (`private.listed_learners`), and the ranking over
--    it (`private.leaderboard_ranking`). Everything below reads these two.
-- 4. Four functions the app calls: the public list, the caller's standing,
--    and the owner's list and removal.
-- 5. A select policy on the `avatars` bucket for a listed learner's current
--    picture, the one public read of that bucket.
-- 6. A counter of joins per learner and hour (10 an hour). Leaving is never
--    limited per hour: taking one's own name off the list must always work.

-- 1. XP earned.

create table private.xp_totals (
  user_id uuid primary key references auth.users (id) on delete cascade,
  xp integer not null constraint xp_totals_xp_positive check (xp > 0),
  -- When the database last raised the total: the tie-break between two
  -- learners on the same XP. Never the client's `completed_at`.
  reached_at timestamptz not null
);

create index xp_totals_ranking on private.xp_totals (xp desc, reached_at, user_id);

-- Denied by default: row level security on, no policy, no grant. Only the
-- trigger and the functions below, which run as the table's owner, read or
-- write it.
alter table private.xp_totals enable row level security;
revoke all on table private.xp_totals from public, anon, authenticated, service_role;

-- Adds each new completion's XP to its learner's total. It runs after the
-- completion trigger has copied the XP from the lesson, and only for rows
-- actually inserted, so a merge that sends a lesson the account already has
-- (insert ... on conflict do nothing) adds nothing. `now()` is the start of
-- the inserting transaction: the database's clock.
create function private.completions_after_insert()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  insert into private.xp_totals as total (user_id, xp, reached_at)
  values (new.user_id, new.xp, now())
  on conflict (user_id)
  do update set xp = total.xp + excluded.xp, reached_at = excluded.reached_at;
  return null;
end;
$$;

revoke all on function private.completions_after_insert() from public, anon, authenticated, service_role;

-- Created before the backfill: creating it locks completions against inserts
-- until this migration commits, so no completion is counted twice or missed.
create trigger completions_after_insert
  after insert on public.completions
  for each row execute function private.completions_after_insert();

-- The completions already stored. They carry no time the database set for
-- the total, so the latest completion's time stands in for it.
insert into private.xp_totals (user_id, xp, reached_at)
select user_id, sum(xp)::integer, max(completed_at)
from public.completions
group by user_id;

-- 2. Joining, and the owner's removal.

alter table public.profiles
  add column on_leaderboard boolean not null default false,
  add column leaderboard_blocked boolean not null default false;

-- The existing policy "users update own profile" limits it to the caller's
-- own row. `leaderboard_blocked` gets no grant: only
-- `public.set_leaderboard_block()` writes it.
grant update (on_leaderboard) on table public.profiles to authenticated;

-- 3. Listed, and the order.

-- Whether a display name is safe to show to everyone: no control character,
-- line break or character that reorders text, and something left once every
-- character that draws nothing on its own is taken out: spaces, zero-width
-- and format characters, blank fillers, variation selectors, tags (Unicode's
-- default-ignorable code points), and the common combining marks (a mark on
-- a letter leaves the letter). Every character is written as an escape, and
-- the rule does not depend on the database's locale.
--
-- The app's rule (src/domain/display-name.ts) reads Unicode categories and
-- refuses more: lone marks outside these ranges, private-use and unassigned
-- characters. This one refuses a subset of what the app refuses, enough that
-- a name it lets through draws something. The app applies its rule on every
-- change; a direct write through the Data API skips the app, so the list
-- applies this one. It is not a check on the column: a name the sign-in
-- provider gives at sign-up must never stop an account from being created.
create function private.is_public_name(name text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select name !~ '[\x01-\x1f\x7f-\x9f\u2028\u2029\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]'
    and pg_catalog.regexp_replace(
      name,
      '[\u0020\u00a0\u00ad\u034f\u115f\u1160\u1680\u17b4\u17b5\u180b-\u180f\u2000-\u200f\u202f\u205f-\u206f\u2800\u3000\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff0-\ufffb\u0600-\u0605\u06dd\u070f\u0890\u0891\u08e2\U000110bd\U000110cd\U00013430-\U0001343f\U00016fe4\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0000-\U000e0fff\u0300-\u036f\u0483-\u0489\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06dc\u06df-\u06e4\u06e7\u06e8\u06ea-\u06ed\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]',
      '', 'g'
    ) <> '';
$$;

revoke all on function private.is_public_name(text) from public, anon, authenticated, service_role;

-- A learner is listed when they joined, the owner has not removed them, and
-- they have XP: a row in xp_totals, whose XP is above 0 by its check. A name
-- that is not safe to show keeps a learner off the list, as if not joined.
create view private.listed_learners as
  select profile.user_id, profile.display_name, profile.avatar_path, total.xp, total.reached_at
  from public.profiles as profile
  join private.xp_totals as total on total.user_id = profile.user_id
  where profile.on_leaderboard and not profile.leaderboard_blocked
    and private.is_public_name(profile.display_name);

-- Every listed learner with their place: XP earned, most first; with the same
-- XP, whoever reached it first; then the user ID. No shared places.
create view private.leaderboard_ranking as
  select
    listed.user_id,
    listed.display_name,
    listed.avatar_path,
    listed.xp,
    (row_number() over (order by listed.xp desc, listed.reached_at, listed.user_id))::integer
      as place
  from private.listed_learners as listed;

revoke all on table private.listed_learners from public, anon, authenticated, service_role;
revoke all on table private.leaderboard_ranking from public, anon, authenticated, service_role;

-- 4. The functions the app calls.

-- The first 50 listed learners, in order. Anyone may call it. The server
-- reads `user_id` to find the viewer's own row and `picture_path` to serve
-- pictures; neither is sent to a browser (accepted exposure,
-- docs/spec/06-security-privacy.md section 6).
create function public.leaderboard()
returns table (place integer, user_id uuid, display_name text, xp integer, picture_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.place, ranked.user_id, ranked.display_name, ranked.xp, ranked.avatar_path
  from private.leaderboard_ranking as ranked
  where ranked.place <= 50
  order by ranked.place;
$$;

revoke all on function public.leaderboard() from public, anon, authenticated, service_role;
grant execute on function public.leaderboard() to anon, authenticated;

-- The caller's own standing, fresh: whether they joined, whether the owner
-- removed them, their XP earned, their place among every listed learner
-- (null unless listed), and whether their display name can be shown, so a
-- learner kept off the list by their name can be told why. One row, or none
-- for a caller with no profile.
create function public.leaderboard_standing()
returns table (
  on_leaderboard boolean,
  blocked boolean,
  xp integer,
  place integer,
  name_shown boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    profile.on_leaderboard,
    profile.leaderboard_blocked,
    coalesce(total.xp, 0),
    ranked.place,
    private.is_public_name(profile.display_name)
  from public.profiles as profile
  left join private.xp_totals as total on total.user_id = profile.user_id
  left join private.leaderboard_ranking as ranked on ranked.user_id = profile.user_id
  where profile.user_id = (select auth.uid());
$$;

revoke all on function public.leaderboard_standing() from public, anon, authenticated, service_role;
grant execute on function public.leaderboard_standing() to authenticated;

-- The owner's view: the first 50 listed learners in order, then every
-- removed learner by name. Admin only, at aal2, checked here.
create function public.admin_leaderboard()
returns table (
  user_id uuid,
  display_name text,
  picture_path text,
  xp integer,
  place integer,
  blocked boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  return query
    select ranked.user_id, ranked.display_name, ranked.avatar_path, ranked.xp, ranked.place, false
    from private.leaderboard_ranking as ranked
    where ranked.place <= 50
    union all
    select profile.user_id, profile.display_name, profile.avatar_path, coalesce(total.xp, 0),
      null::integer, true
    from public.profiles as profile
    left join private.xp_totals as total on total.user_id = profile.user_id
    where profile.leaderboard_blocked
    order by 6, 5, 2, 1;
end;
$$;

revoke all on function public.admin_leaderboard() from public, anon, authenticated, service_role;
grant execute on function public.admin_leaderboard() to authenticated;

-- Removes a learner from the leaderboard, or allows them again. Admin only,
-- at aal2, checked here. Their own choice, `on_leaderboard`, is left as it
-- is. True when the learner exists.
create function public.set_leaderboard_block(target uuid, blocked boolean)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if target is null or blocked is null then
    raise exception 'invalid_input' using errcode = '22023';
  end if;
  update public.profiles
  set leaderboard_blocked = set_leaderboard_block.blocked
  where profiles.user_id = target;
  return found;
end;
$$;

revoke all on function public.set_leaderboard_block(uuid, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.set_leaderboard_block(uuid, boolean) to authenticated;

-- 5. A listed learner's current picture is public.

-- Whether an object in `avatars` is the current picture of a listed learner.
-- The policy below runs it for anonymous callers, who cannot read profiles,
-- so it runs as its owner. It reads profiles and xp_totals, never
-- storage.objects, so it cannot recurse into the bucket's own policies.
--
-- Its own schema: anonymous has no access to `private` (NFR-SEC-06), and
-- Supabase's guidance is never to put a security definer helper in a schema
-- the Data API exposes (`public`). `listing` is not exposed
-- (supabase/config.toml) and holds this one function.
create schema listing;
revoke all on schema listing from public;
grant usage on schema listing to anon, authenticated;

-- The object's folder is matched against the primary key first, so the check
-- costs one index lookup whatever the size of `profiles`; a name that is not
-- `<user id>/<32 hex digits>.webp` matches nothing.
create function listing.is_listed_picture(object_name text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.listed_learners as listed
    where listed.user_id = case
        when object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{32}\.webp$'
        then left(object_name, 36)::uuid
      end
      and listed.avatar_path = object_name
  );
$$;

revoke all on function listing.is_listed_picture(text) from public, anon, authenticated, service_role;
grant execute on function listing.is_listed_picture(text) to anon, authenticated;

-- Only a download through Storage's authenticated object route, which checks
-- this policy on every request. Storage sets `storage.operation` for each
-- request. Signing is refused: a signed URL is served later without any
-- policy check, so one minted while the learner is listed would outlive their
-- leaving or the owner's removal. Listing is refused: it would name every
-- listed learner's folder, which is their user ID. A query through the Data
-- API or SQL sets no operation and is refused too. A Storage version that
-- names the operation differently refuses as well, and the pictures then do
-- not show: it fails closed.
create policy "anyone selects a listed learner's current picture" on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'avatars'
    and (select storage.operation()) = 'storage.object.get_authenticated'
    and (select listing.is_listed_picture(name))
  );

-- 6. Joins, ten an hour per learner.

create table private.leaderboard_changes (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  hits integer not null constraint leaderboard_changes_hits_positive check (hits > 0),
  primary key (user_id, window_start)
);

create index leaderboard_changes_window_start on private.leaderboard_changes (window_start);

alter table private.leaderboard_changes enable row level security;
revoke all on table private.leaderboard_changes from public, anon, authenticated, service_role;

-- Counts one join for the caller and says whether it is within ten this
-- hour, as count_avatar_change does for pictures.
create function private.count_leaderboard_change()
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  window_begins timestamptz := date_trunc('hour', now());
  total integer;
begin
  if caller is null then
    raise exception 'leaderboard change counter refused' using errcode = '42501';
  end if;

  delete from private.leaderboard_changes
  where ctid = any (array(
    select ctid from private.leaderboard_changes
    where window_start < window_begins
    limit 100
    for update skip locked
  ));

  insert into private.leaderboard_changes as counter (user_id, window_start, hits)
  values (caller, window_begins, 1)
  on conflict (user_id, window_start)
  do update set hits = least(counter.hits, 2147483646) + 1
  returning counter.hits into total;

  return total <= 10;
end;
$$;

revoke all on function private.count_leaderboard_change() from public, anon, authenticated, service_role;

create function public.count_leaderboard_change()
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select private.count_leaderboard_change();
$$;

revoke all on function public.count_leaderboard_change() from public, anon, authenticated, service_role;
grant execute on function public.count_leaderboard_change() to authenticated;
