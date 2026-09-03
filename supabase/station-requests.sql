-- ============================================================================
-- Station requests — people asking for a P.I.C. Point at their location.
-- Run this in the Supabase SQL Editor (owner's project).
-- ============================================================================

create table if not exists public.station_requests (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  email       text not null,
  phone       text not null,
  description text,
  latitude    double precision,
  longitude   double precision,
  status      text not null default 'new',   -- 'new' | 'read'
  saved       boolean not null default false,
  user_agent  text,
  created_at  timestamptz not null default now()
);

alter table public.station_requests enable row level security;

-- Anyone may SUBMIT a request (public form), but NOBODY can read them from the
-- client — they contain personal contact info. Only the signed-in admin reads.
drop policy if exists "requests_public_insert" on public.station_requests;
create policy "requests_public_insert"
  on public.station_requests for insert
  with check (true);

-- Signed-in admin can read, update (mark read / save), and delete.
drop policy if exists "requests_admin_read" on public.station_requests;
create policy "requests_admin_read"
  on public.station_requests for select
  using (auth.role() = 'authenticated');

drop policy if exists "requests_admin_update" on public.station_requests;
create policy "requests_admin_update"
  on public.station_requests for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

drop policy if exists "requests_admin_delete" on public.station_requests;
create policy "requests_admin_delete"
  on public.station_requests for delete
  using (auth.role() = 'authenticated');

-- Live updates in the admin inbox.
alter publication supabase_realtime add table public.station_requests;
