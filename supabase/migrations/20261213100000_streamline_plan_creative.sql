-- ============================================================================
-- Streamline: every content plan has a creative after its 8 videos.
--
-- "O criativo" is one still image or carousel post, recreated for the client
-- on the recording day. It is planned exactly like a video (link, picture,
-- tags, description, AI review, title / idea / why / needs) and gets its own
-- page in the PDF after the videos, drawn at the shape of its own picture.
--
--   streamline_plan_videos.kind     'video' (default) or 'creative'
--   one creative per plan           at the number after the videos (9)
--
-- The creative is not a video: the batch's video list ("Videos & approval")
-- and the plan's summary leave it out.
-- ============================================================================

alter table public.streamline_plan_videos
  add column if not exists kind text not null default 'video';

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'streamline_plan_videos_kind_check'
  ) then
    alter table public.streamline_plan_videos
      add constraint streamline_plan_videos_kind_check check (kind in ('video', 'creative'));
  end if;
end $$;

create unique index if not exists streamline_plan_videos_one_creative
  on public.streamline_plan_videos (plan_id)
  where kind = 'creative';

-- The video list skips the creative; everything else as before.
create or replace function public.streamline_video_from_plan()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  b uuid;
begin
  if new.kind = 'creative' then
    return new;
  end if;
  select batch_id into b from public.streamline_plans where id = new.plan_id;
  if b is null then
    return new;
  end if;
  if coalesce(trim(new.title), '') = '' then
    -- No title yet: hold the number, never overwrite one already there.
    insert into public.streamline_videos (batch_id, position, title)
    values (b, new.position, 'Vídeo ' || new.position)
    on conflict (batch_id, position) do nothing;
  else
    insert into public.streamline_videos (batch_id, position, title)
    values (b, new.position, trim(new.title))
    on conflict (batch_id, position) do update
      set title = excluded.title
      where public.streamline_videos.title is distinct from excluded.title;
  end if;
  return new;
end;
$$;

-- Every plan being built now gets its creative. Imported plans are history
-- (their PDFs were made by hand) and stay as they were.
insert into public.streamline_plan_videos (plan_id, position, kind)
select p.id, 9, 'creative'
from public.streamline_plans p
where not p.imported
  and not exists (select 1 from public.streamline_plan_videos v where v.plan_id = p.id and v.kind = 'creative')
  and not exists (select 1 from public.streamline_plan_videos v where v.plan_id = p.id and v.position = 9)
on conflict do nothing;
