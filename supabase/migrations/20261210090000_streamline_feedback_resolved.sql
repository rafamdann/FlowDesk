-- ============================================================================
-- Streamline: editing notes can be resolved.
--
-- A video's editing notes (streamline_feedback) are marked resolved once
-- they have been dealt with: they stay in the thread, faded, and can be
-- reopened. Only open notes are counted on the video's row.
--
-- New columns only; nothing existing changes.
-- ============================================================================

alter table public.streamline_feedback
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by uuid references public.users(id) on delete set null;
