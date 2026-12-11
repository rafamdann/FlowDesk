-- ============================================================================
-- Streamline × Innoweb Social: approved videos become posts.
--
-- When the client approves a video, FlowDesk makes a draft post in Innoweb Social
-- (the social-post edge function, with its API key) and opens Innoweb Social's own
-- post editor in a pop-up; a person presses Schedule there. Innoweb Social then
-- tells FlowDesk, through signed webhooks (the social-webhook edge function), when
-- the post is scheduled, published (with its link) or failed (with the reason).
--
--   streamline_clients.social_brand_id      the client's brand in Innoweb Social
--   streamline_clients.social_account_ids   the accounts to post to (null: every
--                                           connected account that takes video)
--   streamline_videos.social_*               the post and where it stands
--   streamline_social_events                 webhook deliveries already applied
--
-- New columns and one new table only; nothing existing changes.
-- ============================================================================

alter table public.streamline_clients
  add column if not exists social_brand_id text,
  add column if not exists social_account_ids text[];

alter table public.streamline_videos
  add column if not exists social_post_id text,
  add column if not exists social_status text,
  add column if not exists social_scheduled_at timestamptz,
  add column if not exists social_url text,
  add column if not exists social_error text,
  add column if not exists social_updated_at timestamptz;

alter table public.streamline_videos
  drop constraint if exists streamline_videos_social_status_check;
alter table public.streamline_videos
  add constraint streamline_videos_social_status_check
  check (social_status is null or social_status in ('draft', 'scheduled', 'published', 'partial', 'failed', 'cancelled'));

-- Each delivery once: Innoweb Social retries until it gets a 2xx, with the same id.
create table if not exists public.streamline_social_events (
  delivery_id text primary key,
  video_id uuid references public.streamline_videos(id) on delete set null,
  event text not null,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

alter table public.streamline_social_events enable row level security;
drop policy if exists streamline_social_events_owner on public.streamline_social_events;
create policy streamline_social_events_owner on public.streamline_social_events
  for select to authenticated using (public.is_owner());

-- The video cards update by themselves when a webhook lands.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'streamline_videos'
  ) then
    alter publication supabase_realtime add table public.streamline_videos;
  end if;
end $$;
