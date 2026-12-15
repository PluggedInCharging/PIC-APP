-- Adds a venue website link to each station (shown on the station card in
-- place of hours, so hours never need updating here). Safe to run twice.
alter table public.stations add column if not exists website text;
