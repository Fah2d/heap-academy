-- Profile pictures (docs/spec/12-profile-picture-plan.md sections 2 and 3;
-- FR-PRF-02, T-08, T-14, T-17). A learner's picture is seen only by its owner.
--
-- 1. A private Storage bucket, `avatars`: WebP only, 256 KB at most.
-- 2. Policies on `storage.objects` for that bucket: a signed-in user selects,
--    inserts and deletes only under a first folder named for their own
--    `auth.uid()`. There is no update policy: a new picture is a new object,
--    and the old one is then deleted. Nobody else, anonymous included, gets
--    anything, because no other policy names this bucket.
-- 3. `profiles.avatar_path`, the object the profile shows, which can only name
--    an object in the row's own folder.
-- 4. A counter of picture changes per user and hour, so one account cannot
--    upload without end (section 3: 10 changes an hour).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 262144, '{image/webp}')
on conflict (id) do nothing;

-- The object names the server writes: `<user id>/<32 hex digits>.webp`.
create policy "users select own avatars" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- The number of objects in the caller's own folder. A policy on
-- storage.objects cannot read storage.objects through its own policies (the
-- database calls that infinite recursion), so this runs as its owner and
-- counts only the caller's folder.
create function private.own_avatar_count()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select count(*) from storage.objects
  where bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text);
$$;

revoke all on function private.own_avatar_count() from public, anon, authenticated, service_role;
grant execute on function private.own_avatar_count() to authenticated;

-- At most three objects in a folder: the current picture, the new one while
-- it replaces it, and one left by a delete that failed, which the next change
-- removes. The trigger below holds that bound and runs first; this count is
-- the same rule written as a policy, so the policy alone still says what an
-- upload may do.
create policy "users insert own avatars" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and name ~ ('^' || (select auth.uid()::text) || '/[0-9a-f]{32}\.webp$')
    and (select private.own_avatar_count()) < 3
  );

create policy "users delete own avatars" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
  );

-- On the row that is committed, whoever inserts it. Storage checks the
-- insert policy inside a savepoint it rolls back, then inserts the row with
-- its own role, which no policy limits, so only a trigger holds on that row.
-- The folder must belong to a learner who still exists (a deleted account's
-- token cannot leave a picture behind, T-17), and must hold fewer than three
-- objects (T-14, T-25).
--
-- Inserts into one folder wait for each other on the folder's lock, held
-- until the transaction ends; the count after it, a new statement in a
-- volatile function, sees every insert that committed meanwhile. The profile
-- row is locked too, so an account deletion waits for an upload already past
-- this check, and the deletion's second sweep then sees its file.
--
-- Both refusals read as Storage's row level security refusal, which Storage
-- passes to the client as the same generic text, so a learner cannot learn
-- whether another user ID exists or how full its folder is.
create function private.avatars_folder_guard()
returns trigger
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  folder text := coalesce((storage.foldername(new.name))[1], '');
  refusal constant text := 'new row violates row-level security policy for table "objects"';
begin
  if folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception using errcode = '42501', message = refusal;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('avatars:' || folder, 0));
  perform 1 from public.profiles where user_id = folder::uuid for key share;
  if not found then
    raise exception using errcode = '42501', message = refusal;
  end if;
  if (select count(*) from storage.objects
      where bucket_id = 'avatars' and (storage.foldername(name))[1] = folder) >= 3 then
    raise exception using errcode = '42501', message = refusal;
  end if;
  return new;
end;
$$;

revoke all on function private.avatars_folder_guard() from public, anon, authenticated, service_role;

-- storage.objects belongs to Storage's own role, which grants the migration's
-- role TRIGGER on it. If a project ever refuses, this migration fails, and the
-- deploy stops at staging, before production.
create trigger avatars_folder_guard
  before insert on storage.objects
  for each row
  when (new.bucket_id = 'avatars')
  execute function private.avatars_folder_guard();

alter table public.profiles
  add column avatar_path text null
    constraint profiles_avatar_path_own_folder
    check (avatar_path ~ ('^' || user_id::text || '/[0-9a-f]{32}\.webp$'));

-- The existing policy "users update own profile" limits the row to the caller's own.
grant update (avatar_path) on table public.profiles to authenticated;

-- One row per user and hour. Rows of earlier hours are removed by later calls,
-- and every row goes with its user.
create table private.avatar_changes (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  hits integer not null constraint avatar_changes_hits_positive check (hits > 0),
  primary key (user_id, window_start)
);

create index avatar_changes_window_start on private.avatar_changes (window_start);

-- Denied by default: row level security on, no policy, no grant. Only the
-- function below, which runs as the table's owner, reads or writes it.
alter table private.avatar_changes enable row level security;
revoke all on table private.avatar_changes from public, anon, authenticated, service_role;

-- Counts one picture change for the caller and says whether it is within ten
-- this hour. The user comes from the verified token, so a direct call can only
-- spend the caller's own allowance; no key is needed, unlike count_action.
create function private.count_avatar_change()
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
    raise exception 'avatar change counter refused' using errcode = '42501';
  end if;

  -- Rows of earlier hours, a few at a time, skipping any another call holds.
  delete from private.avatar_changes
  where ctid = any (array(
    select ctid from private.avatar_changes
    where window_start < window_begins
    limit 100
    for update skip locked
  ));

  insert into private.avatar_changes as counter (user_id, window_start, hits)
  values (caller, window_begins, 1)
  on conflict (user_id, window_start)
  do update set hits = least(counter.hits, 2147483646) + 1
  returning counter.hits into total;

  return total <= 10;
end;
$$;

revoke all on function private.count_avatar_change() from public, anon, authenticated, service_role;

-- The Data API reaches only `public`.
create function public.count_avatar_change()
returns boolean
language sql
volatile
security definer
set search_path = ''
as $$
  select private.count_avatar_change();
$$;

revoke all on function public.count_avatar_change() from public, anon, authenticated, service_role;
grant execute on function public.count_avatar_change() to authenticated;
