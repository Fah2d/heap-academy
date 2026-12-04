-- save_lesson writes a lesson's Arabic texts and, when asked, its status, in
-- the same transaction as everything else (docs/spec/10-redesign-plan.md
-- section 5, WP-10.4; FR-ADM-04, FR-ADM-07, FR-ADM-10, NFR-I18N-04).
--
-- The lesson editor's Arabic tab saves with the English, and "Save and
-- publish" saves and publishes in one call, so a validated save never lands
-- without its status, and the status never moves on content that was not
-- saved.
--
-- Expand only. The two new parameters have defaults that keep what is
-- stored, so the previous app version, which calls with the fourteen named
-- parameters of 20261123010000_save_lesson_keeps_place.sql, reaches this
-- function and behaves as before. The function is dropped and created
-- rather than replaced because its parameter list changes; its grants are
-- given again below.
--
-- p_translation: null keeps the Arabic as stored. An object sets all three
-- Arabic columns from its keys title_ar, instructions_md_ar and hints_ar; a
-- key that is missing or JSON null clears its column. Any other key, or a
-- value of the wrong type, is refused. The columns' own checks
-- (20261204010000_arabic_content.sql) refuse sizes out of range.
--
-- p_status: null keeps the status. 'published' publishes in the same
-- statement as the save; the lesson trigger refuses it unless the save is
-- validated or the lesson already was (T-22). Which moves are allowed
-- (docs/spec/04-content-system.md section 4.3) is decided by the action
-- before the call, as for setLessonStatus.

drop function public.save_lesson(
  uuid, timestamptz, uuid, text, text, integer, integer, text, jsonb, text, jsonb, text, jsonb, boolean
);

create function public.save_lesson(
  p_lesson_id uuid,
  p_loaded_updated_at timestamptz,
  p_chapter_id uuid,
  p_slug text,
  p_title text,
  p_position integer,
  p_xp integer,
  p_instructions_md text,
  p_hints jsonb,
  p_starter_code text,
  p_tests jsonb,
  p_solution_code text,
  p_wrong_answers jsonb,
  p_validated boolean,
  p_translation jsonb default null,
  p_status text default null
)
returns timestamptz
language plpgsql
security invoker
set search_path = ''
as $$
declare
  saved_at timestamptz;
  set_translation boolean := p_translation is not null;
begin
  if set_translation and (
    jsonb_typeof(p_translation) <> 'object'
    or exists (
      select 1 from jsonb_object_keys(p_translation) as key
      where key not in ('title_ar', 'instructions_md_ar', 'hints_ar')
    )
    or coalesce(jsonb_typeof(p_translation -> 'title_ar'), 'null') not in ('string', 'null')
    or coalesce(jsonb_typeof(p_translation -> 'instructions_md_ar'), 'null')
      not in ('string', 'null')
    or coalesce(jsonb_typeof(p_translation -> 'hints_ar'), 'null') not in ('array', 'null')
  ) then
    raise exception 'translation_invalid' using errcode = '22023';
  end if;

  if p_validated then
    perform set_config('heap.validated_lesson', p_lesson_id::text, true);
  end if;

  update public.lessons
  set chapter_id = p_chapter_id,
      slug = p_slug,
      title = p_title,
      position = case when chapter_id = p_chapter_id then position else p_position end,
      xp = p_xp,
      instructions_md = p_instructions_md,
      hints = p_hints,
      starter_code = p_starter_code,
      tests = p_tests,
      validated_at = case when p_validated then now() else validated_at end,
      title_ar = case when set_translation then p_translation ->> 'title_ar' else title_ar end,
      instructions_md_ar = case
        when set_translation then p_translation ->> 'instructions_md_ar'
        else instructions_md_ar
      end,
      hints_ar = case
        when set_translation then nullif(p_translation -> 'hints_ar', 'null'::jsonb)
        else hints_ar
      end,
      status = coalesce(p_status, status)
  where id = p_lesson_id and updated_at = p_loaded_updated_at
  returning updated_at into saved_at;

  if saved_at is null then
    perform set_config('heap.validated_lesson', '', true);
    if private.is_admin() and exists (select 1 from public.lessons where id = p_lesson_id) then
      raise exception 'lesson_changed_since_loaded' using errcode = 'P0001';
    end if;
    raise exception 'lesson_not_found' using errcode = 'P0001';
  end if;

  insert into public.lesson_solutions (lesson_id, solution_code, wrong_answers)
  values (p_lesson_id, p_solution_code, p_wrong_answers)
  on conflict (lesson_id) do update
  set solution_code = excluded.solution_code,
      wrong_answers = excluded.wrong_answers;

  perform set_config('heap.validated_lesson', '', true);
  return (select updated_at from public.lessons where id = p_lesson_id);
end;
$$;

revoke all on function public.save_lesson(
  uuid, timestamptz, uuid, text, text, integer, integer, text, jsonb, text, jsonb, text, jsonb,
  boolean, jsonb, text
) from public, anon;
grant execute on function public.save_lesson(
  uuid, timestamptz, uuid, text, text, integer, integer, text, jsonb, text, jsonb, text, jsonb,
  boolean, jsonb, text
) to authenticated;
