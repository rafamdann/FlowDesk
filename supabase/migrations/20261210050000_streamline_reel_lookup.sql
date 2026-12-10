-- ============================================================================
-- Streamline content plans: reels looked up from their link.
--
-- Pasting a reel link now fetches its cover, account and like count through
-- Apify (apify/instagram-reel-scraper), run by the content-plan edge function
-- with the APIFY_TOKEN secret. The cover is copied into the "streamline"
-- bucket straight away, since Instagram's image links expire.
--
--   cover_source  where the picture came from:
--                   cover       the reel's own cover image
--                   frame       a frame taken from the video, when no 9:16
--                               cover was returned (a custom cover can differ)
--                   screenshot  uploaded by hand
--   lookup        the last lookup: status, Apify run id and cost, the image
--                 candidates that were measured, likes hidden or not.
--
-- New columns only; nothing existing changes.
-- ============================================================================

alter table public.streamline_plan_videos
  add column if not exists cover_source text,
  add column if not exists lookup jsonb;

alter table public.streamline_plan_videos
  drop constraint if exists streamline_plan_videos_cover_source_check;
alter table public.streamline_plan_videos
  add constraint streamline_plan_videos_cover_source_check
  check (cover_source is null or cover_source in ('cover', 'frame', 'screenshot'));

-- Pictures added before this were all uploaded by hand.
update public.streamline_plan_videos
set cover_source = 'screenshot'
where screenshot_path is not null and cover_source is null;
