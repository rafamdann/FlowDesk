-- ============================================================================
-- Streamline process: the agency's process per client, as a flow chart.
--
-- Each client has two batches a month. A batch runs, one step after another:
--   recording date set → recording date approved → content plan (link) →
--   recording/editing plan (link) → Drive folder and the numbered videos →
--   feedback and internal approval per video → client approval per video.
--
-- Admins only (the owner): every policy is is_owner().
--
-- A batch row is made the first time anything in it is filled in, so empty
-- months cost nothing. The four current clients are added here.
--
-- New tables only; nothing existing is read or changed.
-- ============================================================================

create table if not exists public.streamline_clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.streamline_batches (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.streamline_clients(id) on delete cascade,
  -- The first day of the batch's month, and which of its two batches.
  month date not null check (extract(day from month) = 1),
  half smallint not null check (half in (1, 2)),
  recording_date date,
  recording_approved_at timestamptz,
  recording_approved_by uuid references public.users(id) on delete set null,
  content_plan_url text,
  edit_plan_url text,
  drive_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, month, half)
);

create table if not exists public.streamline_videos (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.streamline_batches(id) on delete cascade,
  position int not null default 0,
  title text not null,
  internal_approved_at timestamptz,
  internal_approved_by uuid references public.users(id) on delete set null,
  external_approved_at timestamptz,
  external_approved_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists streamline_videos_batch_idx on public.streamline_videos(batch_id);

create table if not exists public.streamline_feedback (
  id uuid primary key default gen_random_uuid(),
  video_id uuid not null references public.streamline_videos(id) on delete cascade,
  author_id uuid references public.users(id) on delete set null default auth.uid(),
  body text not null,
  created_at timestamptz not null default now()
);
create index if not exists streamline_feedback_video_idx on public.streamline_feedback(video_id);

-- Owner only, every table, every action. Switched on in plain statements
-- (as well as in the loop) so the SQL editor's check can see it.
alter table public.streamline_clients enable row level security;
alter table public.streamline_batches enable row level security;
alter table public.streamline_videos enable row level security;
alter table public.streamline_feedback enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['streamline_clients', 'streamline_batches', 'streamline_videos', 'streamline_feedback'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())',
      t || '_owner', t
    );
  end loop;
end $$;

-- The clients there are today, once.
insert into public.streamline_clients (name, position)
select v.name, v.position
from (values
  ('Espaço Luanda', 1),
  ('Okulya Café', 2),
  ('Restaurante Bessangana', 3),
  ('Sra. Tasca', 4)
) as v(name, position)
where not exists (select 1 from public.streamline_clients);
