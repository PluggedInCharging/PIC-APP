-- ============================================================================
-- Admin allowlist
-- Run AFTER the other files. Replaces "any signed-in user is an admin" with
-- "only users listed in public.pic_admins are admins".
--
-- Why: the stations project also holds other apps' tables, and Supabase
-- lets anyone sign up with the public key unless sign-ups are turned off.
-- With this file, a random sign-up can't edit stations or read requests.
--
-- To make someone an admin: create the user in Supabase
-- (Authentication > Users > Add user), then run:
--   insert into public.pic_admins (user_id)
--   select id from auth.users where email = 'their@email';
-- ============================================================================

create table if not exists public.pic_admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.pic_admins enable row level security;
-- No client policies: managed only from the dashboard / SQL editor.

create or replace function public.is_pic_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.pic_admins where user_id = auth.uid());
$$;

revoke all on function public.is_pic_admin() from public;
grant execute on function public.is_pic_admin() to anon, authenticated;

-- Stations
drop policy if exists "stations_admin_write" on public.stations;
create policy "stations_admin_write"
  on public.stations for all
  using (public.is_pic_admin())
  with check (public.is_pic_admin());

-- Station requests
drop policy if exists "requests_admin_read" on public.station_requests;
create policy "requests_admin_read"
  on public.station_requests for select
  using (public.is_pic_admin());
drop policy if exists "requests_admin_update" on public.station_requests;
create policy "requests_admin_update"
  on public.station_requests for update
  using (public.is_pic_admin())
  with check (public.is_pic_admin());
drop policy if exists "requests_admin_delete" on public.station_requests;
create policy "requests_admin_delete"
  on public.station_requests for delete
  using (public.is_pic_admin());

-- Push subscriptions
drop policy if exists "push_admin_all" on public.push_subscriptions;
create policy "push_admin_all"
  on public.push_subscriptions for all
  using (public.is_pic_admin())
  with check (public.is_pic_admin());

-- Location history
drop policy if exists "location_history_admin_read" on public.station_location_history;
create policy "location_history_admin_read"
  on public.station_location_history for select
  using (public.is_pic_admin());
