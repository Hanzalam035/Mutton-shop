-- =====================================================================
-- حاضری (attendance) اب صرف ایڈمن لکھ سکتا ہے
--
-- کیوں: حاضری سے تنخواہ/حاضری رپورٹ بنتی ہے، اس لیے staff اسے تبدیل
-- نہیں کر سکتا۔ staff صرف sales, customers, creditRecoveries لکھ سکتا ہے۔
--
-- طریقہ: Supabase Dashboard → SQL Editor → New query → یہ پوری فائل
-- پیسٹ کر کے RUN دبائیں۔ (دوبارہ چلانا بھی محفوظ ہے۔)
--
-- نوٹ: اس سے ڈیٹا نہیں بدلتا — صرف staff کی تحریری اجازت ختم ہوتی ہے۔
-- پرانی حاضری کی قطاریں ویسی ہی رہتی ہیں اور سب کو نظر آتی ہیں۔
-- =====================================================================

-- staff: صرف کاؤنٹر کے کام (حاضری، staff لسٹ، rates اور purchases نہیں)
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

-- جانچ: یہاں صرف دو policies نظر آنی چاہئیں، دونوں میں attendance نہ ہو
select policyname, cmd, qual, with_check
  from pg_policies
 where schemaname = 'public' and tablename = 'app_collections'
 order by policyname;
