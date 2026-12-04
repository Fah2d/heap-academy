-- An admin deletes only a draft lesson (docs/spec/10-redesign-plan.md
-- section 5.2, WP-10.4; FR-ADM-09). The dashboard offers Delete only for a
-- draft with no completion; a published or archived lesson is archived or
-- restored instead, never deleted. The foreign key from completions already
-- refuses a lesson that learners completed; this policy makes the database
-- refuse a published or archived lesson too, whatever the caller sends.
--
-- Expand only for the app: the previous version deletes a lesson only to
-- undo a failed import, and that lesson is a new draft.

drop policy "admins delete lessons" on public.lessons;

create policy "admins delete draft lessons" on public.lessons
  for delete to authenticated
  using ((select private.is_admin()) and status = 'draft');
