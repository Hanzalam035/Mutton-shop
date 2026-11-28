-- =====================================================================
-- گلزار مٹن شاپ — Supabase مکمل سیٹ اپ (ایک ہی بار پیسٹ کریں)
--
-- طریقہ:
--   1) Supabase Dashboard → SQL Editor → New query
--   2) یہ پوری فائل پیسٹ کر کے RUN دبائیں
--   3) آخر میں ایک قطار آئے گی:
--        accounts=2  members=2  shops=1  collections=0
--      اگر یہی نظر آئے تو سب کچھ بن گیا۔
--
-- یہ فائل بناتی ہے:
--   shops, shop_members, app_collections, audit_log  (RLS محفوظ)
--   دکان کی قطار
--   admin@gulzar.shop  / پاس ورڈ: admin123
--   staff@gulzar.shop  / پاس ورڈ: staff123
--   دونوں کی ممبرشپ
--
-- پاس ورڈ بدلنا ہو تو نیچے DO بلاک میں v_admin_pw / v_staff_pw بدل دیں۔
-- (پاس ورڈ بدلنے پر ایپ میں بھی وہی پاس ورڈ استعمال کریں۔)
--
-- محفوظ (idempotent): دوبارہ RUN کرنے سے ڈیٹا خراب نہیں ہوتا۔
-- یہاں کوئی secret/service key نہیں ہے — صرف عوامی publishable key ایپ میں جاتی ہے۔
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
-- staff list, rates or attendance — attendance salary par asar daalti hai,
-- is liye wo sirf admin likh sakta hai)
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
-- دکان + اکاؤنٹس + ممبرشپ  (اسی رن میں)
-- =====================================================================
do $$
declare
  v_shop_name   text := 'گلزار مٹن شاپ راولپنڈی';
  v_admin_email text := 'admin@gulzar.shop';
  v_staff_email text := 'staff@gulzar.shop';
  -- 👇 پاس ورڈ یہیں بدلیں (کم از کم 6 حروف) 👇
  v_admin_pw    text := 'admin123';
  v_staff_pw    text := 'staff123';
  v_shop_id     uuid;
  v_uid         uuid;
  v_email       text;
  v_pw          text;
  v_role        text;
  i             int;
begin
  -- 1) دکان
  select id into v_shop_id from public.shops order by created_at limit 1;
  if v_shop_id is null then
    insert into public.shops (name) values (v_shop_name) returning id into v_shop_id;
  end if;

  -- 2) دونوں اکاؤنٹس
  for i in 1..2 loop
    if i = 1 then
      v_email := v_admin_email; v_pw := v_admin_pw; v_role := 'admin';
    else
      v_email := v_staff_email; v_pw := v_staff_pw; v_role := 'staff';
    end if;

    select id into v_uid from auth.users where lower(email) = lower(v_email) limit 1;

    if v_uid is null then
      v_uid := gen_random_uuid();
      begin
        insert into auth.users (
          instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
          confirmation_token, recovery_token, email_change_token_new, email_change
        ) values (
          '00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated',
          v_email, crypt(v_pw, gen_salt('bf')), now(),
          jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email'), 'role', v_role),
          jsonb_build_object('role', v_role), now(), now(), '', '', '', ''
        );
      exception when others then
        raise notice 'اکاؤنٹ نہیں بنا (%). ڈیش بورڈ → Authentication → Add user سے یہی ای میل بنا کر دوبارہ RUN کریں۔ تفصیل: %', v_email, sqlerrm;
        v_uid := null;
      end;
    else
      -- پاس ورڈ نہیں بدلتا (دوبارہ RUN کرنے پر پرانا پاس ورڈ محفوظ رہتا ہے)
      update auth.users
         set email_confirmed_at = coalesce(email_confirmed_at, now()),
             raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('role', v_role),
             updated_at = now()
       where id = v_uid;
    end if;

    -- 3) سائن اِن کے لیے identity (Supabase کے پرانے/نئے schema دونوں پر چلتی ہے)
    if v_uid is not null then
      if not exists (
        select 1 from auth.identities where user_id = v_uid and provider = 'email'
      ) then
        begin
          if exists (
            select 1 from information_schema.columns
             where table_schema = 'auth' and table_name = 'identities'
               and column_name = 'provider_id' and is_generated = 'NEVER'
          ) then
            execute 'insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values ($1,$2,$3,$4,$5,now(),now(),now())'
              using gen_random_uuid(), v_uid, v_uid::text,
                jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), 'email';
          else
            execute 'insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values ($1,$2,$3,$4,now(),now(),now())'
              using gen_random_uuid(), v_uid,
                jsonb_build_object('sub', v_uid::text, 'email', v_email, 'email_verified', true), 'email';
          end if;
        exception when others then
          raise notice 'identity نہیں بنی (%): %', v_email, sqlerrm;
        end;
      end if;

      -- 4) ممبرشپ
      insert into public.shop_members (shop_id, user_id, role)
      values (v_shop_id, v_uid, v_role)
      on conflict (shop_id, user_id) do update set role = excluded.role;
    end if;
  end loop;

  raise notice 'SETUP مکمل — دکان ID: %', v_shop_id;
end $$;

-- --------------------------------------------------------------------- check
-- RUN کے بعد یہی قطار دکھنی چاہیے: accounts=2, members=2, shops=1, collections=0
select
  (select count(*) from auth.users
    where lower(email) in ('admin@gulzar.shop', 'staff@gulzar.shop')) as accounts,
  (select count(*) from public.shop_members)    as members,
  (select count(*) from public.shops)           as shops,
  (select count(*) from public.app_collections) as collections;
