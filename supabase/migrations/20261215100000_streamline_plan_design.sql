-- A plan's own PDF design, where it differs from its client's (2026-12-15):
-- DermeVet's plans can be exported in Prime Pet's design, from a toggle in
-- the builder. Null is the client's own design. Adds a column only.
alter table public.streamline_plans add column if not exists design text;
