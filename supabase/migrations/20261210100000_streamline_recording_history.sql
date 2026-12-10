-- ============================================================================
-- Streamline: a batch keeps the recording dates it had before.
--
-- Changing an approved recording date adds a new date to approve; the one it
-- replaces is kept, shown greyed out above it:
--   [{"date": "2026-12-09", "approvedAt": "...", "replacedAt": "..."}, ...]
--
-- New column only; nothing existing changes.
-- ============================================================================

alter table public.streamline_batches
  add column if not exists recording_history jsonb not null default '[]'::jsonb;
