-- Courses the owner announces as "soon" on the catalog
-- (docs/spec/11-arabic-and-catalog-plan.md section 5.2, WP-11.4).
--
-- 1. courses.announced: a draft the owner chose to show on the catalog as a
--    card with its title, summary and a "Soon" badge. Only a draft can be
--    announced (check). Publishing or archiving a course clears it (the
--    course trigger), so the status panel never trips the check.
-- 2. Two more tracks, machine-learning and java.
-- 3. Visitors may read the row of an announced course. Chapters, lessons and
--    solutions keep their policies, which require a published course, so
--    nothing inside an announced course is readable.
-- 4. The two announced courses of section 5.2, inserted where their address
--    is free, after every existing course.
--
-- Expand only: the previous app version reads the new rows as courses with
-- no published lesson and leaves them off the catalog (FR-CAT-04). Its
-- dashboard cannot open the two new courses, whose tracks it does not know,
-- until the new version is deployed.

alter table public.courses
  add column announced boolean not null default false,
  add constraint courses_announced_draft_only check (not announced or status = 'draft');

alter table public.courses drop constraint courses_track_known;
alter table public.courses
  add constraint courses_track_known check (track in ('python', 'machine-learning', 'java'));

-- The course trigger of 20261121070000_structure_versions.sql, unchanged
-- except that a course leaving draft stops being announced.
create or replace function private.courses_before_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Only a change of status: announcing a course that is not a draft is
  -- refused by the check, not quietly undone.
  if tg_op = 'UPDATE' and old.status = 'draft' and new.status <> 'draft' then
    new.announced := false;
  end if;

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
  else
    new.created_at := old.created_at;
    if (to_jsonb(new) - 'position' - 'updated_at' - 'created_at')
      = (to_jsonb(old) - 'position' - 'updated_at' - 'created_at')
    then
      new.updated_at := old.updated_at;
    else
      new.updated_at := now();
    end if;
  end if;

  if new.status = 'published'
    and (tg_op = 'INSERT' or old.status is distinct from 'published')
    and not exists (
      select 1 from public.lessons
      where lessons.course_id = new.id and lessons.status = 'published'
    )
  then
    raise exception 'course_has_no_published_lesson' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

revoke all on function private.courses_before_write() from public;

drop policy "everyone selects published courses" on public.courses;
create policy "everyone selects published or announced courses" on public.courses
  for select to anon, authenticated
  using (status = 'published' or (status = 'draft' and announced));

-- The two announced courses. Their summaries follow section 2 of the plan.
do $announce$
declare
  next_position integer;
  inserted integer := 0;
  added integer;
begin
  select coalesce(max(position), -1) + 1 into next_position from public.courses;

  insert into public.courses
    (slug, title, title_ar, summary, summary_ar, track, level, position, status, announced)
  values (
    'machine-learning',
    'Machine Learning',
    $text$تعلّم الآلة$text$,
    'Use Python to teach a program to find patterns in data and make predictions.',
    $text$استخدم Python لتعلّم البرنامج أن يكتشف الأنماط في البيانات ويتوقع النتائج.$text$,
    'machine-learning',
    'beginner',
    next_position,
    'draft',
    true
  )
  on conflict (slug) do nothing;
  get diagnostics added = row_count;
  inserted := inserted + added;

  insert into public.courses
    (slug, title, title_ar, summary, summary_ar, track, level, position, status, announced)
  values (
    'java',
    'Java',
    'Java',
    'Write your first Java programs: variables, choices, loops, and methods.',
    $text$اكتب أول برامجك في Java: متغيّرات، وقرارات، وحلقات، ودوال.$text$,
    'java',
    'beginner',
    next_position + 1,
    'draft',
    true
  )
  on conflict (slug) do nothing;
  get diagnostics added = row_count;
  inserted := inserted + added;

  raise notice 'announced_courses: % courses inserted', inserted;
end;
$announce$;
