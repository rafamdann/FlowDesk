-- Which clients are on the Social tab. Every client is, except those the
-- user keeps to the Streamline process only (CFMOTO Angola, 2026-12-13).
-- Adds a column; changes nothing else.
alter table public.streamline_clients
  add column if not exists social boolean not null default true;

update public.streamline_clients set social = false where theme = 'cfmoto';
