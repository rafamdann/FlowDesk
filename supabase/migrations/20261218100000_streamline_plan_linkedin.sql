-- Four LinkedIn posts per content plan (2026-12-18, the user's request): each a
-- title and a description of its image and topic, typed in the builder and
-- shown on the PDF's last page, under the creative. Adds a column only.
alter table public.streamline_plans add column if not exists linkedin jsonb;
