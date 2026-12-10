-- ============================================================================
-- Each person's own sidebar: which tabs sit in the main bar. Everything not
-- picked goes into the Extras folder.
--
-- `main_items` holds the keys of the tabs in the main bar (todos, calendar,
-- employees, projects, tasks, workLog, resources, notes, toolbox, whatsapp,
-- claude). No row means the app's default.
--
-- Like the dictation shortcut: your own row, and the owner previewing
-- someone sees and sets theirs, as with everything else in the preview.
--
-- New table only; nothing existing is read or changed.
-- ============================================================================

create table if not exists public.sidebar_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  main_items text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table public.sidebar_settings enable row level security;

drop policy if exists sidebar_settings_select on public.sidebar_settings;
create policy sidebar_settings_select on public.sidebar_settings
  for select to authenticated using (user_id = auth.uid() or public.is_owner());

drop policy if exists sidebar_settings_insert on public.sidebar_settings;
create policy sidebar_settings_insert on public.sidebar_settings
  for insert to authenticated with check (user_id = auth.uid() or public.is_owner());

drop policy if exists sidebar_settings_update on public.sidebar_settings;
create policy sidebar_settings_update on public.sidebar_settings
  for update to authenticated
  using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());
