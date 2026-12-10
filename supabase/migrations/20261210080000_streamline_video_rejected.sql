-- ============================================================================
-- Streamline: a finished video can be marked as rejected.
--
-- In a batch's Videos step a video is approved (internally, then by the
-- client) or rejected: it needs another edit. Rejecting clears both
-- approvals; what has to change goes in the video's editing notes (the
-- streamline_feedback thread). Approving it again lifts the rejection.
--
-- New columns only; nothing existing changes.
-- ============================================================================

alter table public.streamline_videos
  add column if not exists rejected_at timestamptz,
  add column if not exists rejected_by uuid references public.users(id) on delete set null;
