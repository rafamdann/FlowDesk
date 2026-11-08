-- The owner previewing someone sees and sets that person's dictation
-- shortcut, as with everything else in the preview. Everyone else still
-- reaches only their own row.

drop policy if exists dictation_settings_select on public.dictation_settings;
create policy dictation_settings_select on public.dictation_settings
  for select to authenticated using (user_id = auth.uid() or public.is_owner());

drop policy if exists dictation_settings_insert on public.dictation_settings;
create policy dictation_settings_insert on public.dictation_settings
  for insert to authenticated with check (user_id = auth.uid() or public.is_owner());

drop policy if exists dictation_settings_update on public.dictation_settings;
create policy dictation_settings_update on public.dictation_settings
  for update to authenticated
  using (user_id = auth.uid() or public.is_owner())
  with check (user_id = auth.uid() or public.is_owner());
