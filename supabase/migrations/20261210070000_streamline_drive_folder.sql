-- ============================================================================
-- Streamline: one Google Drive folder per batch fills every video's link.
--
-- The admin pastes the folder the videographer shares ("Anyone with the
-- link can view") at the top of the batch's Videos step. The content-plan
-- edge function lists it with Google's Drive API (GOOGLE_API_KEY secret,
-- server-side only), matches each file to a video, by the number its name
-- starts with or else by how close it is to the video's title, and fills in
-- that video's link.
--
--   streamline_batches.drive_url   the folder (the column already existed)
--   streamline_batches.drive_sync  the last listing: when, the files, which
--                                  video each went to, what did not match
--
-- New column only; nothing existing changes.
-- ============================================================================

alter table public.streamline_batches
  add column if not exists drive_sync jsonb;
