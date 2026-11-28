-- =====================================================================
-- گلزار مٹن شاپ — ایڈمن پاس ورڈ ری سیٹ (ایک بار چلائیں)
--
-- کب چلائیں: جب ایپ میں admin@gulzar.shop / admin123 سے
-- "Invalid login credentials" آئے۔ یہ تب ہوتا ہے جب یہ ای میل پہلے سے
-- موجود ہو اور اس کا پرانا پاس ورڈ کچھ اور ہو (setup.sql پرانا پاس ورڈ
-- جان بوجھ کر نہیں بدالتا)۔
--
-- SQL Editor میں یہ پوری فائل پیسٹ کر کے RUN کریں۔ آخر میں true آنا چاہیے۔
-- =====================================================================
do $$
declare
  v_email text := 'admin@gulzar.shop';
  v_pw    text := 'admin123';
  v_uid   uuid;
begin
  select id into v_uid from auth.users where lower(email) = lower(v_email) limit 1;

  if v_uid is null then
    raise exception 'اکاؤنٹ موجود نہیں: % — پہلے setup.sql چلائیں۔', v_email;
  end if;

  update auth.users
     set encrypted_password = crypt(v_pw, gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         raw_app_meta_data  = coalesce(raw_app_meta_data, '{}'::jsonb)
                              || jsonb_build_object('provider', 'email',
                                                    'providers', jsonb_build_array('email'),
                                                    'role', 'admin'),
         updated_at         = now()
   where id = v_uid;

  raise notice 'ایڈمن پاس ورڈ ری سیٹ ہو گیا: %', v_email;
end $$;

-- تصدیق: true آنا چاہیے
select exists (
  select 1 from auth.users
   where lower(email) = 'admin@gulzar.shop'
     and encrypted_password is not null
) as admin_ready;
