-- ============================================================================
-- Push subscriptions — one row per device the admin has opted in for alerts.
-- Run in the Supabase SQL Editor (owner's project). Part of Phase 2.
-- ============================================================================

create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  label       text,                       -- e.g. "Steve's iPhone"
  created_at  timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- Only a signed-in admin can register/read/remove their own devices.
drop policy if exists "push_admin_all" on public.push_subscriptions;
create policy "push_admin_all"
  on public.push_subscriptions for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- The Edge Function reads these with the service_role key (bypasses RLS).
