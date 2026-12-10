-- ============================================================================
-- Each person's own order for the Extras folder, as dragged in the sidebar.
-- (The main bar's order is already main_items, in order.)
--
-- Run after 20261210010000_sidebar_settings.sql.
-- Adds one column with a default; nothing existing is read or changed.
-- ============================================================================

alter table public.sidebar_settings
  add column if not exists extra_items text[] not null default '{}';
