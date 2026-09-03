-- ============================================================================
-- Add created_at to stations.
-- Run once in the Supabase SQL Editor.
--
-- The map draws the newest P.I.C. Point on top when pins overlap. Until
-- this runs, the app falls back to last_updated for that ordering.
-- ============================================================================

alter table public.stations
  add column if not exists created_at timestamptz not null default now();

-- Backfill: rows that existed before this column was added got "now()";
-- the closest thing we have to their real creation time is last_updated.
update public.stations
   set created_at = last_updated
 where created_at > last_updated;
