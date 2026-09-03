-- ============================================================================
-- Station coordinate guard + location history
-- Run this ONCE in the Supabase SQL Editor (owner's project).
--
-- Background: on 2026-08-30 "The Monkey Bar" was saved with longitude
-- +81.3792 (the minus sign was dropped), which plotted the pin in western
-- China. The app now validates coordinates before saving; this file
--   1. repairs that row,
--   2. adds a database-level check so a bad sign or swapped lat/lng can
--      never be stored again, no matter which client writes it, and
--   3. records every location change so the next "who moved this?"
--      question has an answer (Table Editor > station_location_history).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Repair: any positive longitude is a dropped minus sign (all P.I.C.
--    Points are in the western hemisphere).
-- ---------------------------------------------------------------------------
update public.stations
   set longitude = -longitude
 where longitude > 0;

-- ---------------------------------------------------------------------------
-- 2. Guard: northern + western hemispheres only. Catches a missing sign on
--    either field and swapped lat/lng, while still allowing expansion
--    anywhere in the US.
-- ---------------------------------------------------------------------------
alter table public.stations drop constraint if exists stations_coords_sane;
alter table public.stations add constraint stations_coords_sane
  check (
    latitude  >  0 and latitude  <=  90 and
    longitude <  0 and longitude >= -180
  );

-- ---------------------------------------------------------------------------
-- 3. Location history (append-only audit of coordinate changes)
-- ---------------------------------------------------------------------------
create table if not exists public.station_location_history (
  id            bigint generated always as identity primary key,
  station_id    uuid not null,
  station_name  text,
  old_latitude  double precision,
  old_longitude double precision,
  new_latitude  double precision,
  new_longitude double precision,
  changed_by    uuid,          -- auth.uid() of the admin, null for SQL-editor edits
  changed_at    timestamptz not null default now()
);

alter table public.station_location_history enable row level security;

-- Signed-in admin may read the history; nobody writes to it directly
-- (only the trigger below, which runs as the table owner).
drop policy if exists "location_history_admin_read" on public.station_location_history;
create policy "location_history_admin_read"
  on public.station_location_history for select
  using (auth.role() = 'authenticated');

create or replace function public.log_station_location_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.latitude  is distinct from old.latitude
  or new.longitude is distinct from old.longitude then
    insert into public.station_location_history
      (station_id, station_name, old_latitude, old_longitude,
       new_latitude, new_longitude, changed_by)
    values
      (old.id, new.name, old.latitude, old.longitude,
       new.latitude, new.longitude, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists trg_stations_location_history on public.stations;
create trigger trg_stations_location_history
  after update on public.stations
  for each row execute function public.log_station_location_change();
