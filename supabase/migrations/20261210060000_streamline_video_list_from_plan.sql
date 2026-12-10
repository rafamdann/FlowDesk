-- ============================================================================
-- Streamline: a batch's video list comes from its content plan.
--
-- The last step of a batch ("Videos & approval") listed videos typed in by
-- hand. Now every video of the batch's content plan is in the list by
-- itself, at the same number, with the plan's title: "Vídeo n" until the AI
-- has written one, then that title, kept in step whenever it changes. What is
-- left to fill in there is a link to each video and the two approvals.
--
--   streamline_videos.url            the link to the video itself
--   (batch_id, position) unique      one row per number in a batch
--   trigger on streamline_plan_videos keeps the list in step
--
-- Existing plans, December's included, fill their batches' lists here.
-- Approvals and feedback already given stay with their row.
-- ============================================================================

alter table public.streamline_videos
  add column if not exists url text;

create unique index if not exists streamline_videos_batch_position
  on public.streamline_videos (batch_id, position);

create or replace function public.streamline_video_from_plan()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  b uuid;
begin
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

drop trigger if exists streamline_video_from_plan on public.streamline_plan_videos;
create trigger streamline_video_from_plan
  after insert or update of title, position on public.streamline_plan_videos
  for each row execute function public.streamline_video_from_plan();

-- Every plan there is now, once: the same rule as the trigger.
insert into public.streamline_videos (batch_id, position, title)
select p.batch_id, v.position,
       case when coalesce(trim(v.title), '') = '' then 'Vídeo ' || v.position else trim(v.title) end
from public.streamline_plan_videos v
join public.streamline_plans p on p.id = v.plan_id
on conflict (batch_id, position) do update
  set title = excluded.title
  where excluded.title not like 'Vídeo %'
    and public.streamline_videos.title is distinct from excluded.title;
