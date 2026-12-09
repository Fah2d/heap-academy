-- Frames, bought with XP (docs/spec/15-leaderboard-and-frames-plan.md
-- sections 0, 3.1 and 3.2; ADR-0039; T-08, T-14, T-30).
--
-- 1. `public.cosmetics`: the catalog, eight frames. Anyone reads the active
--    rows; no client role writes. The look lives in code (src/ui/frame.css).
-- 2. `public.purchases`: what each learner bought, at the price they paid. A
--    learner reads their own rows; no client role writes.
-- 3. `profiles.frame`: the frame the learner wears. No client role writes it.
-- 4. Two functions, the only writers of purchases and of the worn frame:
--    `buy_cosmetic` and `wear_frame`, for the caller only. Each counts the
--    change against thirty an hour per learner itself, so a call straight to
--    the Data API is counted as one through the app is.
-- 5. The public list and the owner's list return the worn frame too.
-- 6. The counter of frame changes per learner and hour.
--
-- XP earned (`private.xp_totals`) is never written here: buying lowers XP to
-- spend only, which is XP earned minus the prices of the caller's purchases.

-- 1. The catalog.

create table public.cosmetics (
  id text primary key constraint cosmetics_id_format check (id ~ '^[a-z0-9-]{2,40}$'),
  kind text not null constraint cosmetics_kind_known check (kind = 'frame'),
  price integer not null constraint cosmetics_price_range check (price between 1 and 100000),
  position integer not null constraint cosmetics_position_unique unique,
  active boolean not null default true
);

alter table public.cosmetics enable row level security;

create policy "anyone selects active cosmetics" on public.cosmetics
  for select to anon, authenticated
  using (active);

revoke all on table public.cosmetics from public, anon, authenticated, service_role;
grant select on table public.cosmetics to anon, authenticated;

-- The plan's catalog (section 3.2). Names, colours and prices are the
-- owner's to change (O-2); a change after the deploy is a new migration.
insert into public.cosmetics (id, kind, price, position) values
  ('ring-sky', 'frame', 30, 1),
  ('ring-mint', 'frame', 30, 2),
  ('ring-rose', 'frame', 30, 3),
  ('ring-violet', 'frame', 30, 4),
  ('double-silver', 'frame', 60, 5),
  ('dash-lime', 'frame', 60, 6),
  ('split-sky-rose', 'frame', 120, 7),
  ('split-mint-violet', 'frame', 120, 8);

-- 2. Purchases.

create table public.purchases (
  user_id uuid not null references auth.users (id) on delete cascade,
  cosmetic_id text not null references public.cosmetics (id) on delete restrict,
  -- The catalog's price when it was bought: a later price change leaves it.
  price integer not null constraint purchases_price_positive check (price > 0),
  purchased_at timestamptz not null default now(),
  primary key (user_id, cosmetic_id)
);

create index purchases_cosmetic_id on public.purchases (cosmetic_id);

alter table public.purchases enable row level security;

create policy "learners select own purchases" on public.purchases
  for select to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.purchases from public, anon, authenticated, service_role;
grant select on table public.purchases to authenticated;

-- 3. The worn frame. No update grant: only the two functions below write it.
-- The learner reads it on their own row through the existing select grant.
alter table public.profiles
  add column frame text null references public.cosmetics (id);

-- 4. Buying and wearing.

-- Buys one active cosmetic for the caller and wears it. In one transaction:
-- the caller's XP earned row is locked, so two purchases sent together run
-- one after the other and the second sees the first; XP to spend is XP
-- earned minus the sum of the caller's purchase prices; the purchase stores
-- the catalog's price. Answers 'rate_limited' (past thirty changes this
-- hour), 'not_found', 'already_owned', 'not_enough_xp' or 'bought'.
--
-- The lock serializes purchases only under Read Committed, where the waiting
-- call's next statement sees the first purchase. Under a stricter level it
-- would sum purchases from an older snapshot, so it refuses to run there. No
-- client can choose the level today (WP-15.3 security review 1).
create function public.buy_cosmetic(cosmetic text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
  item_price integer;
  item_kind text;
  earned integer;
  spent integer;
begin
  if caller is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;
  if pg_catalog.current_setting('transaction_isolation') <> 'read committed' then
    raise exception 'buy_cosmetic needs read committed' using errcode = '25000';
  end if;

  -- The lock that serializes a learner's purchases, taken first, before the
  -- counter's row, so it is what a second purchase waits on (WP-15.3 code
  -- review 2). A learner with no row has no XP, and every price is at least
  -- 1, so nothing is bought without it.
  select total.xp into earned
  from private.xp_totals as total
  where total.user_id = caller
  for update;
  earned := coalesce(earned, 0);

  if not private.count_frame_change() then
    return 'rate_limited';
  end if;

  select item.price, item.kind into item_price, item_kind
  from public.cosmetics as item
  where item.id = cosmetic and item.active;
  if not found then
    return 'not_found';
  end if;

  if exists (
    select 1 from public.purchases as owned
    where owned.user_id = caller and owned.cosmetic_id = cosmetic
  ) then
    return 'already_owned';
  end if;

  select coalesce(sum(owned.price), 0)::integer into spent
  from public.purchases as owned
  where owned.user_id = caller;

  if earned - spent < item_price then
    return 'not_enough_xp';
  end if;

  insert into public.purchases (user_id, cosmetic_id, price)
  values (caller, cosmetic, item_price);
  -- Only a frame is worn on buying; another kind will need its own place.
  if item_kind = 'frame' then
    update public.profiles set frame = cosmetic where user_id = caller;
    -- No profile row: undo the purchase with the rest of the call.
    if not found then
      raise exception 'no_profile' using errcode = 'P0002';
    end if;
  end if;
  return 'bought';
end;
$$;

revoke all on function public.buy_cosmetic(text) from public, anon, authenticated, service_role;
grant execute on function public.buy_cosmetic(text) to authenticated;

-- Wears a frame the caller owns, or takes the frame off when given null or
-- nothing.
-- Answers 'rate_limited' (past thirty changes this hour), 'wearing',
-- 'taken_off' or 'not_owned'. An owned frame stays wearable after the
-- catalog stops selling it.
create function public.wear_frame(cosmetic text default null)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if caller is null then
    raise exception 'not_signed_in' using errcode = '42501';
  end if;

  if not private.count_frame_change() then
    return 'rate_limited';
  end if;

  if cosmetic is null then
    update public.profiles set frame = null where user_id = caller;
    if not found then
      raise exception 'no_profile' using errcode = 'P0002';
    end if;
    return 'taken_off';
  end if;

  if not exists (
    select 1
    from public.purchases as owned
    join public.cosmetics as item on item.id = owned.cosmetic_id
    where owned.user_id = caller and owned.cosmetic_id = cosmetic and item.kind = 'frame'
  ) then
    return 'not_owned';
  end if;

  update public.profiles set frame = cosmetic where user_id = caller;
  if not found then
    raise exception 'no_profile' using errcode = 'P0002';
  end if;
  return 'wearing';
end;
$$;

revoke all on function public.wear_frame(text) from public, anon, authenticated, service_role;
grant execute on function public.wear_frame(text) to authenticated;

-- 5. The lists return the worn frame.

-- New columns go at the end of each view, so `create or replace` keeps the
-- existing ones and every reader of them.
create or replace view private.listed_learners as
  select profile.user_id, profile.display_name, profile.avatar_path, total.xp, total.reached_at,
    profile.frame
  from public.profiles as profile
  join private.xp_totals as total on total.user_id = profile.user_id
  where profile.on_leaderboard and not profile.leaderboard_blocked
    and private.is_public_name(profile.display_name);

create or replace view private.leaderboard_ranking as
  select
    listed.user_id,
    listed.display_name,
    listed.avatar_path,
    listed.xp,
    (row_number() over (order by listed.xp desc, listed.reached_at, listed.user_id))::integer
      as place,
    listed.frame
  from private.listed_learners as listed;

revoke all on table private.listed_learners from public, anon, authenticated, service_role;
revoke all on table private.leaderboard_ranking from public, anon, authenticated, service_role;

-- A function's result type cannot change in place: each is dropped and made
-- again in this one transaction, with the same body, the frame added, and the
-- same grants.
drop function public.leaderboard();

create function public.leaderboard()
returns table (
  place integer,
  user_id uuid,
  display_name text,
  xp integer,
  picture_path text,
  frame text
)
language sql
stable
security definer
set search_path = ''
as $$
  select ranked.place, ranked.user_id, ranked.display_name, ranked.xp, ranked.avatar_path,
    ranked.frame
  from private.leaderboard_ranking as ranked
  where ranked.place <= 50
  order by ranked.place;
$$;

revoke all on function public.leaderboard() from public, anon, authenticated, service_role;
grant execute on function public.leaderboard() to anon, authenticated;

drop function public.admin_leaderboard();

create function public.admin_leaderboard()
returns table (
  user_id uuid,
  display_name text,
  picture_path text,
  xp integer,
  place integer,
  blocked boolean,
  frame text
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
    select ranked.user_id, ranked.display_name, ranked.avatar_path, ranked.xp, ranked.place, false,
      ranked.frame
    from private.leaderboard_ranking as ranked
    where ranked.place <= 50
    union all
    select profile.user_id, profile.display_name, profile.avatar_path, coalesce(total.xp, 0),
      null::integer, true, profile.frame
    from public.profiles as profile
    left join private.xp_totals as total on total.user_id = profile.user_id
    where profile.leaderboard_blocked
    order by 6, 5, 2, 1;
end;
$$;

revoke all on function public.admin_leaderboard() from public, anon, authenticated, service_role;
grant execute on function public.admin_leaderboard() to authenticated;

-- 6. Frame changes, thirty an hour per learner, counted by the two
-- functions above. Not callable by any client role.

create table private.frame_changes (
  user_id uuid not null references auth.users (id) on delete cascade,
  window_start timestamptz not null,
  hits integer not null constraint frame_changes_hits_positive check (hits > 0),
  primary key (user_id, window_start)
);

create index frame_changes_window_start on private.frame_changes (window_start);

alter table private.frame_changes enable row level security;
revoke all on table private.frame_changes from public, anon, authenticated, service_role;

-- Counts one buy or wear for the caller and says whether it is within thirty
-- this hour, as count_leaderboard_change does for joins. A refused change
-- still counts, as a refused join does.
create function private.count_frame_change()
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
    raise exception 'frame change counter refused' using errcode = '42501';
  end if;

  delete from private.frame_changes
  where ctid = any (array(
    select ctid from private.frame_changes
    where window_start < window_begins
    limit 100
    for update skip locked
  ));

  insert into private.frame_changes as counter (user_id, window_start, hits)
  values (caller, window_begins, 1)
  on conflict (user_id, window_start)
  do update set hits = least(counter.hits, 2147483646) + 1
  returning counter.hits into total;

  return total <= 30;
end;
$$;

revoke all on function private.count_frame_change() from public, anon, authenticated, service_role;
