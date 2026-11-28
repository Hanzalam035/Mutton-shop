-- =====================================================================
-- Gulzar Mutton Shop — Supabase schema (multi-device, RLS protected)
--
-- Run once in the Supabase SQL editor (or with psql) on the project's
-- database. It is idempotent, so re-running it is safe.
--
-- Model
--   shops            one row per physical shop
--   shop_members     which auth user belongs to which shop, and as what
--   app_collections  the app's data, one JSONB snapshot per collection
--   audit_log        write trail for admin actions
--
-- Every table is protected with RLS: a signed-in user can only touch rows
-- of a shop they are a member of, and staff can only write the operational
-- collections (sales, customers, creditRecoveries). Attendance, staff list,
-- rates and purchases are admin-only.
-- The APK only ever uses the publishable key; the secret key stays server-side.
-- =====================================================================

create extension if not exists pgcrypto;

-- ------------------------------------------------------------------ tables
create table if not exists public.shops (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'گلزار مٹن شاپ راولپنڈی',
  created_at  timestamptz not null default now()
);

create table if not exists public.shop_members (
  shop_id     uuid not null references public.shops(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  role        text not null check (role in ('admin', 'staff')),
  created_at  timestamptz not null default now(),
  primary key (shop_id, user_id)
);

create table if not exists public.app_collections (
  shop_id      uuid not null references public.shops(id) on delete cascade,
  collection   text not null check (collection in (
                 'sales', 'customers', 'purchases', 'slaughter', 'expenses',
                 'creditRecoveries', 'staff', 'attendance', 'rates',
                 'reportFilter', 'broadcastConfig')),
  data         jsonb not null default '{}'::jsonb,
  revision     bigint not null default 1,
  updated_at   timestamptz not null default now(),
  updated_by   uuid default auth.uid(),
  primary key (shop_id, collection)
);

create table if not exists public.audit_log (
  id          bigint generated always as identity primary key,
  shop_id     uuid references public.shops(id) on delete cascade,
  user_id     uuid default auth.uid(),
  action      text not null,
  detail      jsonb,
  created_at  timestamptz not null default now()
);

create index if not exists app_collections_shop_idx on public.app_collections (shop_id);
create index if not exists shop_members_user_idx on public.shop_members (user_id);
create index if not exists audit_log_shop_idx on public.audit_log (shop_id, created_at desc);

-- ------------------------------------------------------- membership helper
-- security definer so policies can read membership without recursive RLS.
create or replace function public.shop_role(p_shop uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.shop_members m
  where m.shop_id = p_shop and m.user_id = auth.uid()
  limit 1;
$$;

revoke all on function public.shop_role(uuid) from public, anon;
grant execute on function public.shop_role(uuid) to authenticated;

-- --------------------------------------------------------------- timestamps
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists app_collections_touch on public.app_collections;
create trigger app_collections_touch
  before update on public.app_collections
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------- row security
alter table public.shops           enable row level security;
alter table public.shop_members    enable row level security;
alter table public.app_collections enable row level security;
alter table public.audit_log       enable row level security;

-- shops: members may read their own shop
drop policy if exists shops_read on public.shops;
create policy shops_read on public.shops
  for select to authenticated
  using (public.shop_role(id) is not null);

-- shop_members: own membership row, admins see the whole roster
drop policy if exists members_read on public.shop_members;
create policy members_read on public.shop_members
  for select to authenticated
  using (user_id = auth.uid() or public.shop_role(shop_id) = 'admin');

-- app_collections: read for any member of the shop
drop policy if exists collections_read on public.app_collections;
create policy collections_read on public.app_collections
  for select to authenticated
  using (public.shop_role(shop_id) is not null);

-- admin: full write access
drop policy if exists collections_insert_admin on public.app_collections;
create policy collections_insert_admin on public.app_collections
  for insert to authenticated
  with check (public.shop_role(shop_id) = 'admin');

drop policy if exists collections_update_admin on public.app_collections;
create policy collections_update_admin on public.app_collections
  for update to authenticated
  using (public.shop_role(shop_id) = 'admin')
  with check (public.shop_role(shop_id) = 'admin');

drop policy if exists collections_delete_admin on public.app_collections;
create policy collections_delete_admin on public.app_collections
  for delete to authenticated
  using (public.shop_role(shop_id) = 'admin');

-- staff: operational collections only (counter work; no purchases, profit,
-- staff list, rates or attendance — attendance drives salary, admin only)
drop policy if exists collections_insert_staff on public.app_collections;
create policy collections_insert_staff on public.app_collections
  for insert to authenticated
  with check (
    public.shop_role(shop_id) = 'staff'
    and collection in ('sales', 'customers', 'creditRecoveries', 'slaughter')
  );

drop policy if exists collections_update_staff on public.app_collections;
create policy collections_update_staff on public.app_collections
  for update to authenticated
  using (
    public.shop_role(shop_id) = 'staff'
    and collection in ('sales', 'customers', 'creditRecoveries', 'slaughter')
  )
  with check (
    public.shop_role(shop_id) = 'staff'
    and collection in ('sales', 'customers', 'creditRecoveries', 'slaughter')
  );

-- audit_log: members append; only admins read
drop policy if exists audit_insert on public.audit_log;
create policy audit_insert on public.audit_log
  for insert to authenticated
  with check (public.shop_role(shop_id) is not null);

drop policy if exists audit_read_admin on public.audit_log;
create policy audit_read_admin on public.audit_log
  for select to authenticated
  using (public.shop_role(shop_id) = 'admin');

-- ------------------------------------------------------------------- grants
grant usage on schema public to authenticated;
grant select on public.shops to authenticated;
grant select on public.shop_members to authenticated;
grant select, insert, update, delete on public.app_collections to authenticated;
grant select, insert on public.audit_log to authenticated;

revoke all on public.shops, public.shop_members, public.app_collections, public.audit_log from anon;

-- =====================================================================
-- BOOTSTRAP (run by the project owner / service role, once)
--
--   1. Create the shop:
--        insert into public.shops (name) values ('گلزار مٹن شاپ راولپنڈی');
--
--   2. Create the two login accounts (Dashboard -> Authentication -> Users,
--      or the Admin API) with app_metadata.role = 'admin' / 'staff':
--        admin@gulzar.shop  (app_metadata: {"role":"admin"})
--        staff@gulzar.shop  (app_metadata: {"role":"staff"})
--
--   3. Link them to the shop:
--        insert into public.shop_members (shop_id, user_id, role)
--        select s.id, u.id, 'admin'
--        from public.shops s, auth.users u
--        where u.email = 'admin@gulzar.shop'
--        on conflict do nothing;
--
--        insert into public.shop_members (shop_id, user_id, role)
--        select s.id, u.id, 'staff'
--        from public.shops s, auth.users u
--        where u.email = 'staff@gulzar.shop'
--        on conflict do nothing;
-- =====================================================================
