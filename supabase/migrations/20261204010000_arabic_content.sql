-- Content in two languages (docs/spec/10-redesign-plan.md section 4.2,
-- WP-10.3; ADR-0035). Expand only: every new column is optional or has a
-- default, so the previous app version reads and writes as before.
--
-- 1. Arabic columns beside the English ones, with the English size checks.
--    Null means "not written"; an empty text is refused, so there is one way
--    to say it. A lesson has Arabic content when title_ar and
--    instructions_md_ar are both present (src/content decides that).
-- 2. A course's track and level, for the catalog's cards and filters.
-- 3. A test case may carry name_ar and hint_ar, with the English limits.
-- 4. Those two are not graded: changing them alone does not move
--    gradable_changed_at, so a validated lesson stays validated (and
--    published) when only its Arabic test texts change.

-- An Arabic list sits beside an English one, place by place: an empty item
-- means "show the English item at this place". So it is valid_text_list with
-- empty items allowed.
create function private.valid_translated_list(list jsonb, max_items integer, max_length integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(list) = 'array' then coalesce(
    jsonb_array_length(list) <= max_items
      and not exists (
        select 1
        from jsonb_array_elements(list) as item
        where not coalesce(
          case when jsonb_typeof(item) = 'string'
            then char_length(item #>> '{}') <= max_length
            else false end,
          false
        )
      ),
    false
  ) else false end;
$$;

revoke all on function private.valid_translated_list(jsonb, integer, integer) from public;
grant execute on function private.valid_translated_list(jsonb, integer, integer) to authenticated;

alter table public.courses
  add column title_ar text
    constraint courses_title_ar_length check (char_length(title_ar) between 1 and 60),
  add column summary_ar text
    constraint courses_summary_ar_length check (char_length(summary_ar) between 1 and 140),
  add column outcomes_ar jsonb
    constraint courses_outcomes_ar_shape check (outcomes_ar is null or private.valid_translated_list(outcomes_ar, 5, 140)),
  add column track text not null default 'python'
    constraint courses_track_known check (track in ('python')),
  add column level text not null default 'beginner'
    constraint courses_level_known check (level in ('beginner', 'intermediate', 'advanced'));

alter table public.chapters
  add column title_ar text
    constraint chapters_title_ar_length check (char_length(title_ar) between 1 and 60),
  add column summary_ar text
    constraint chapters_summary_ar_length check (char_length(summary_ar) between 1 and 140);

alter table public.lessons
  add column title_ar text
    constraint lessons_title_ar_length check (char_length(title_ar) between 1 and 60),
  add column instructions_md_ar text
    constraint lessons_instructions_md_ar_length
      check (char_length(instructions_md_ar) between 1 and 20000),
  add column hints_ar jsonb
    constraint lessons_hints_ar_shape check (hints_ar is null or private.valid_translated_list(hints_ar, 5, 300));

-- The test case check of 20261120120100_content_checks.sql, with name_ar and
-- hint_ar allowed. Widening only: every row that passed before passes now.
create or replace function private.valid_test_case(test_case jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(test_case) = 'object' then coalesce(
    not exists (
        select 1
        from jsonb_object_keys(test_case) as key
        where key not in
          ('id', 'name', 'stdin', 'afterCode', 'expected', 'match', 'hint', 'name_ar', 'hint_ar')
      )
      and jsonb_typeof(test_case -> 'id') = 'string'
      and (test_case ->> 'id') ~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$'
      and jsonb_typeof(test_case -> 'name') = 'string'
      and char_length(test_case ->> 'name') <= 80
      -- Not blank: one character that is not whitespace as JavaScript's
      -- trim() counts it, which is what src/grader's parser applies.
      and (test_case ->> 'name')
        ~ '[^ \t\n\u000b\f\r\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000\ufeff]'
      and jsonb_typeof(test_case -> 'expected') = 'string'
      and char_length(test_case ->> 'expected') <= 5000
      and (not test_case ? 'stdin'
        or (jsonb_typeof(test_case -> 'stdin') = 'string'
          and char_length(test_case ->> 'stdin') <= 2000))
      and (not test_case ? 'afterCode'
        or (jsonb_typeof(test_case -> 'afterCode') = 'string'
          and char_length(test_case ->> 'afterCode') <= 2000))
      and (not test_case ? 'hint'
        or (jsonb_typeof(test_case -> 'hint') = 'string'
          and char_length(test_case ->> 'hint') <= 200))
      and (not test_case ? 'match'
        or (jsonb_typeof(test_case -> 'match') = 'string'
          and (test_case ->> 'match') in ('normalized', 'exact', 'contains')))
      and (not test_case ? 'name_ar'
        or (jsonb_typeof(test_case -> 'name_ar') = 'string'
          and char_length(test_case ->> 'name_ar') <= 80))
      and (not test_case ? 'hint_ar'
        or (jsonb_typeof(test_case -> 'hint_ar') = 'string'
          and char_length(test_case ->> 'hint_ar') <= 200)),
    false
  ) else false end;
$$;

-- The graded part of a lesson's test cases: each one without its Arabic
-- name and hint, in the same order. The same fields src/grader's
-- gradableText leaves out.
create function private.gradable_tests(tests jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when jsonb_typeof(tests) = 'array' then coalesce(
    (select jsonb_agg(
        case when jsonb_typeof(item) = 'object' then item - 'name_ar' - 'hint_ar' else item end
        order by place)
     from jsonb_array_elements(tests) with ordinality as list (item, place)),
    '[]'::jsonb
  ) else tests end;
$$;

revoke all on function private.gradable_tests(jsonb) from public;
-- The lesson trigger calls it as the writing role.
grant execute on function private.gradable_tests(jsonb) to authenticated;

-- The lesson trigger of 20261122010000_lesson_order.sql, unchanged except
-- that the test cases are compared without their Arabic texts.
create or replace function private.lessons_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  validating boolean :=
    coalesce(current_setting('heap.validated_lesson', true), '') = new.id::text;
  gradable_change boolean;
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.gradable_changed_at := now();
    if new.validated_at is not null and not (validating and new.validated_at = now()) then
      raise exception 'validated_at_set_outside_save_lesson' using errcode = 'P0001';
    end if;
    new.published_at := case when new.status = 'published' then now() end;
  else
    new.created_at := old.created_at;
    gradable_change :=
      new.starter_code is distinct from old.starter_code
      or private.gradable_tests(new.tests) is distinct from private.gradable_tests(old.tests)
      or coalesce(current_setting('heap.solution_changed', true), '') = new.id::text
      or (new.gradable_changed_at is distinct from old.gradable_changed_at
        and new.gradable_changed_at = now());
    if new.validated_at is distinct from old.validated_at
      and new.validated_at is not null
      and not (validating and new.validated_at = now())
    then
      raise exception 'validated_at_set_outside_save_lesson' using errcode = 'P0001';
    end if;
    if gradable_change then
      new.gradable_changed_at := now();
      if not validating then
        new.validated_at := null;
      end if;
    else
      new.gradable_changed_at := old.gradable_changed_at;
    end if;
    new.published_at := case
      when new.status = 'published' and old.status is distinct from 'published' then now()
      else old.published_at
    end;
  end if;
  -- A move (Move up, Move down) changes only the position, which no editor
  -- holds as typed text, so it keeps the version an open editor saves with.
  if tg_op = 'UPDATE'
    and (to_jsonb(new) - 'position' - 'updated_at') = (to_jsonb(old) - 'position' - 'updated_at')
  then
    new.updated_at := old.updated_at;
  else
    new.updated_at := now();
  end if;

  if new.status = 'published'
    and (new.validated_at is null or new.validated_at < new.gradable_changed_at)
  then
    raise exception 'lesson_not_validated' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.lessons_before_write() from public;
