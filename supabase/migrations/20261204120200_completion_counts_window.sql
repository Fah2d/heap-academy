-- Completion counts with a recent window (docs/spec/10-redesign-plan.md
-- section 5.3, WP-10.4; FR-ADM-13). The Learners page shows, per lesson, how
-- many learners completed it in all and in the last p_days days, and adds
-- them up per course.
--
-- The function of 20261120120400_completions.sql gains a parameter and a
-- column, so it is dropped and created again. The parameter has a default,
-- so the previous app version's call with no argument still reaches it, and
-- its parser ignores the new column. Same pattern as before: security
-- definer so it can count every learner's rows, admin only inside the
-- function, search path pinned.

drop function public.lesson_completion_counts();

create function public.lesson_completion_counts(p_days integer default 7)
returns table (lesson_id uuid, completions bigint, recent_completions bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'not_admin' using errcode = '42501';
  end if;
  if p_days is null or p_days < 1 or p_days > 365 then
    raise exception 'window_out_of_range' using errcode = '22023';
  end if;
  return query
    select
      c.lesson_id,
      count(*)::bigint,
      count(*) filter (where c.completed_at >= now() - make_interval(days => p_days))::bigint
    from public.completions as c
    group by c.lesson_id;
end;
$$;

revoke all on function public.lesson_completion_counts(integer) from public, anon;
grant execute on function public.lesson_completion_counts(integer) to authenticated;
