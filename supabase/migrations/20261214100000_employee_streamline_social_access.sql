-- Employees' access to the Streamline process and the Social tab
-- (2026-12-14, the user's request): one toggle each, set by the owner.
--
-- Only the owner can set them: users_write_scoped lets only is_owner() write
-- public.users, so an employee cannot switch their own on. The owner always
-- has both.
--
--   Streamline: every streamline_* table and the 'streamline' bucket.
--   Social:     the clients (to read and link their brand), the videos (their
--               post state) and the social event log. Not the plans.

alter table public.users
  add column if not exists can_streamline boolean not null default false,
  add column if not exists can_social boolean not null default false;

create or replace function public.can_use_streamline() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner()
    or exists (select 1 from public.users where id = auth.uid() and can_streamline and coalesce(is_active, true));
$$;

create or replace function public.can_use_social() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_owner()
    or exists (select 1 from public.users where id = auth.uid() and can_social and coalesce(is_active, true));
$$;

-- Streamline only: batches, notes, plans and their videos.
do $$
declare
  t text;
begin
  foreach t in array array['streamline_batches', 'streamline_feedback', 'streamline_plans', 'streamline_plan_videos'] loop
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format('drop policy if exists %I on public.%I', t || '_access', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.can_use_streamline()) with check (public.can_use_streamline())',
      t || '_access', t
    );
  end loop;
end $$;

-- Clients: read and changed (a brand link) from either tab; added or removed by the owner only.
drop policy if exists streamline_clients_owner on public.streamline_clients;
drop policy if exists streamline_clients_read on public.streamline_clients;
drop policy if exists streamline_clients_change on public.streamline_clients;
drop policy if exists streamline_clients_add on public.streamline_clients;
drop policy if exists streamline_clients_remove on public.streamline_clients;
create policy streamline_clients_read on public.streamline_clients for select to authenticated
  using (public.can_use_streamline() or public.can_use_social());
create policy streamline_clients_change on public.streamline_clients for update to authenticated
  using (public.can_use_streamline() or public.can_use_social())
  with check (public.can_use_streamline() or public.can_use_social());
create policy streamline_clients_add on public.streamline_clients for insert to authenticated
  with check (public.is_owner());
create policy streamline_clients_remove on public.streamline_clients for delete to authenticated
  using (public.is_owner());

-- Videos: read and changed (approvals, links, post state) from either tab;
-- added or removed only through the Streamline process.
drop policy if exists streamline_videos_owner on public.streamline_videos;
drop policy if exists streamline_videos_read on public.streamline_videos;
drop policy if exists streamline_videos_change on public.streamline_videos;
drop policy if exists streamline_videos_add on public.streamline_videos;
drop policy if exists streamline_videos_remove on public.streamline_videos;
create policy streamline_videos_read on public.streamline_videos for select to authenticated
  using (public.can_use_streamline() or public.can_use_social());
create policy streamline_videos_change on public.streamline_videos for update to authenticated
  using (public.can_use_streamline() or public.can_use_social())
  with check (public.can_use_streamline() or public.can_use_social());
create policy streamline_videos_add on public.streamline_videos for insert to authenticated
  with check (public.can_use_streamline());
create policy streamline_videos_remove on public.streamline_videos for delete to authenticated
  using (public.can_use_streamline());

-- The social event log: read from either tab (written by the webhook).
drop policy if exists streamline_social_events_owner on public.streamline_social_events;
drop policy if exists streamline_social_events_read on public.streamline_social_events;
create policy streamline_social_events_read on public.streamline_social_events for select to authenticated
  using (public.can_use_streamline() or public.can_use_social());

-- The pictures and PDFs: Streamline only.
drop policy if exists "streamline_select" on storage.objects;
drop policy if exists "streamline_insert" on storage.objects;
drop policy if exists "streamline_update" on storage.objects;
drop policy if exists "streamline_delete" on storage.objects;
create policy "streamline_select" on storage.objects for select to authenticated
  using (bucket_id = 'streamline' and public.can_use_streamline());
create policy "streamline_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'streamline' and public.can_use_streamline());
create policy "streamline_update" on storage.objects for update to authenticated
  using (bucket_id = 'streamline' and public.can_use_streamline())
  with check (bucket_id = 'streamline' and public.can_use_streamline());
create policy "streamline_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'streamline' and public.can_use_streamline());
