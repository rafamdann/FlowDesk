-- ============================================================================
-- The content calendar is gone from FlowDesk, and with it everything the
-- database kept for it: its clients, recordings, edits, posting rules, posts,
-- moves and one-offs, the switch on each project, and the triggers that kept
-- its steps and people's tasks in step.
--
-- THIS DELETES THE CONTENT CALENDAR'S DATA FOR GOOD. Nothing in the app reads
-- it any more, but once this has run it cannot be brought back.
--
-- Tasks that were made from content steps are kept: they lose only their link
-- to the calendar and stay on people's lists as ordinary one-off tasks, ticks
-- and all.
--
-- The plan files in the 'content-plans' storage bucket are not touched here
-- (Supabase does not allow deleting storage from SQL). With its policies
-- dropped nobody can reach them; empty and delete the bucket from the
-- dashboard's Storage page to get rid of them.
--
-- Running it twice is the same as running it once.
-- ============================================================================

begin;

-- ─── The sync between content steps and tasks ──────────────────────────────
-- First, so nothing below fires them on the way out.

drop trigger if exists completion_logs_content on public.completion_logs;
drop trigger if exists tasks_content_day on public.tasks;
drop trigger if exists task_assignments_content on public.task_assignments;
drop trigger if exists tasks_content_deleted on public.tasks;

do $$
begin
  if to_regclass('public.content_recordings') is not null then
    drop trigger if exists content_recording_tasks on public.content_recordings;
    drop trigger if exists content_recording_drop_tasks on public.content_recordings;
  end if;
  if to_regclass('public.content_edits') is not null then
    drop trigger if exists content_edit_tasks on public.content_edits;
    drop trigger if exists content_edit_drop_tasks on public.content_edits;
  end if;
  if to_regclass('public.content_one_off_tasks') is not null then
    drop trigger if exists content_one_off_task on public.content_one_off_tasks;
    drop trigger if exists content_one_off_drop_task on public.content_one_off_tasks;
  end if;
end $$;

drop function if exists public.content_done_from_task();
drop function if exists public.content_day_from_task();
drop function if exists public.content_person_from_task();
drop function if exists public.content_task_deleted();
drop function if exists public.content_recording_tasks();
drop function if exists public.content_edit_tasks();
drop function if exists public.content_one_off_task();
drop function if exists public.content_row_drop_tasks();
drop function if exists public.content_step_task;
drop function if exists public.content_step_columns;


-- ─── Tasks keep everything but the link ─────────────────────────────────────

drop index if exists public.tasks_content_step_idx;
alter table public.tasks drop constraint if exists tasks_content_kind_known;
alter table public.tasks
  drop column if exists content_kind,
  drop column if exists content_id,
  drop column if exists content_client_id;


-- ─── The calendar itself ────────────────────────────────────────────────────

drop table if exists public.content_one_off_tasks;
drop table if exists public.content_post_moves;
drop table if exists public.content_posts;
drop table if exists public.content_post_rules;
drop table if exists public.content_edits;
drop table if exists public.content_recordings;
drop table if exists public.content_clients;

alter table public.projects drop column if exists has_content_calendar;


-- ─── Its plan files ─────────────────────────────────────────────────────────

drop policy if exists content_plans_select on storage.objects;
drop policy if exists content_plans_insert on storage.objects;
drop policy if exists content_plans_update on storage.objects;
drop policy if exists content_plans_delete on storage.objects;

commit;
