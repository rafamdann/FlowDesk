-- ============================================================================
-- Each person's own dictation shortcut.
--
-- It was kept in the browser, so everyone who signed in on the same computer
-- shared one shortcut. Now it belongs to the account and follows the person
-- to any computer. The dictionary stays shared (see dictation_words).
--
-- `shortcuts` holds one per kind of keyboard, { "pc": …, "mac": … }, since
-- Ctrl on a PC is Cmd on a Mac and the same person may want each their way.
--
-- New table only; nothing existing is read or changed.
-- ============================================================================

create table if not exists public.dictation_settings (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  shortcuts jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.dictation_settings enable row level security;

-- Your own row only.
drop policy if exists dictation_settings_select on public.dictation_settings;
create policy dictation_settings_select on public.dictation_settings
  for select to authenticated using (user_id = auth.uid());

drop policy if exists dictation_settings_insert on public.dictation_settings;
create policy dictation_settings_insert on public.dictation_settings
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists dictation_settings_update on public.dictation_settings;
create policy dictation_settings_update on public.dictation_settings
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
