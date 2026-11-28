# Meat Shop App

Client project by [DynoBASH](https://dynobash.com): a daily-operations app for a mutton/meat shop in Rawalpindi, Pakistan.

> Practical AI software and automation for businesses.

## What the shop needs to track
- **Buying:** animals bought, live weight, cost, transport, labor and admin, with landed cost per kg
- **Slaughter:** weights of meat, skin and each part, and dressing % per animal
- **Sales:** cash and credit bills by item (meat, mince, liver, lungs, kidneys, heart, tripe and more), including mincing charges
- **Rates:** daily rates per item
- **Credit (udhaar):** customer balances and payments received
- **Staff:** attendance and shop expenses
- **Reports:** daily and monthly summaries and a simple margin

The app is bilingual (English and Urdu), phone-first, and built for large touch targets.

## Status
Stage 1 of 3 ("Understand the process"): an interactive prototype is in `prototype/` for the client to try. Open `prototype/mutton-shop-prototype.html` in a browser. Data stays in the browser only.

## Next steps
1. Requirements form with the shop owner (items, units, rates, credit rules, staff)
2. Approved screenshots before any build
3. Build, deploy and onboard

## Open questions
- Stock on hand: the prototype's margin does not adjust for unsold stock
- Receipts: printed, WhatsApp or none?
- Multi-device or multi-user access needed?
- Currency is Pakistani rupees (Rs)

## End-user guide
Every screen with its buttons and fields explained in Urdu, with screenshots:
[docs/USER-GUIDE.md](docs/USER-GUIDE.md) (images in `docs/screens/`, refreshed for v1.2.6).

The client's 23 observations and what was done for each:
[docs/CLIENT-RESPONSE-v1.2.6.md](docs/CLIENT-RESPONSE-v1.2.6.md).

## Android app (v1.2.6)
Built APK: `dist/Gulzar-Mutton-Shop-1.2.6.apk` (versionCode 11, signed with `android/keystore`, Supabase cloud baked in).

Changes from the client's November review:

- **Menus:** the owner keeps all 10 menus; staff see only Customers, Slaughter,
  Sale and Credit and land on Sale. The Slaughter button moves next to them.
- **Login & password:** “مجھے یاد رکھیں” keeps the shop signed in for 30 days
  (survives an incoming call or app restart), and a password button in the header
  changes the passcode on the device and in the cloud account.
- **Sale:** a new bill starts empty and uses today's Rates; weight and rate are
  editable per line; the bill record button now sits right after cash/credit;
  customer picking by 2 letters, recent-customer chips and the phone book;
  pending credit shows as soon as the customer is picked.
- **Home:** animals handed over today (goats/sheep + live kg) and the dressed-meat
  balance (prepared minus sold).
- **Staff:** the add-employee form moved to the top, every employee's name, phone,
  appointment, shift, timing and salary is editable in place, and an expense can
  no longer be entered twice in the same month (each row has a delete).
- **Slaughter:** one daily entry — goat count, sheep count, total dressed weight
  and total purchase cost. Cost per kg is real (cost ÷ dressed kg) and the dressing
  percentage is gone.
- **Credit:** every balance is rebuilt from the full bill and recovery history,
  wrong recoveries can be cancelled, “کل کھاتہ صاف” clears in one tap, and popups
  use a back arrow that the phone's back button also triggers.
- **Reports:** a separate dressed-meat profit line and the exact formula under the
  estimate, using the real cost per kg.
- **WhatsApp:** ready messages in a dropdown; the owner can edit and save any text
  or add new messages.
- **Dates:** entries between midnight and 5 am now use Pakistan time.

Previous release (v1.2.5): Noto Nastaliq Urdu bundled offline, single top menu,
login/header cleanup, native Urdu speech.

- Typography: **Noto Nastaliq Urdu** across the whole app, bundled offline in
  `app/vendor/fonts` (variable font, 400–700) so the APK needs no network for it
- Navigation: a single top menu only — the duplicate bottom dock was removed
- Login screen: the small “گلزار” badge is gone, the shop name stays as the one
  pink heading, and the heading/form gap is tightened
- Header after login: no repeated shop name, just sync state, role and logout
- Native Urdu speech (Android `SpeechRecognizer`) connected to bill fields
- Staff screen: admin can add / remove staff, set role and shift, and shifts are
  reflected immediately in the roster, the home screen duty strip and attendance
- Attendance (حاضری) is admin-only: a staff login can open the staff screen but
  only sees the day's attendance, it cannot mark حاضر / ناغہ / نصف
- Orders: every new bill appears in “آج کے آرڈرز” with a نیا → تیار → مکمل status
- Reports open on the real current month instead of fixed demo dates

## Supabase (cloud database)
1. Open the project’s **SQL Editor**, paste all of `supabase/setup.sql` and run it
   (nothing to edit first). It creates `shops`, `shop_members`, `app_collections`,
   `audit_log`, the shop row, both accounts and their membership, all protected by
   row-level security. The last row of the output must read
   `accounts=2, members=2, shops=1, collections=0`.
   Default passwords: `admin@gulzar.shop` / `admin123` and `staff@gulzar.shop` /
   `staff123` — change them in the `DO` block (`v_admin_pw`, `v_staff_pw`) before
   running, or reset them later with
   `update auth.users set encrypted_password = crypt('NEW-PASSWORD', gen_salt('bf')) where email = 'admin@gulzar.shop';`.
   If the admin e-mail already existed with another password, running setup.sql again
   will not overwrite it — run `supabase/reset-admin-password.sql` once instead
   (it sets `admin@gulzar.shop` back to `admin123`).
2. There is no cloud/DB setup screen in the app any more. The project **URL** and
   the **publishable (anon) key** (Project Settings → API) are baked into the APK
   at build time, because they are public values:
   `cd android && SUPABASE_URL=https://<ref>.supabase.co SUPABASE_PUBLISHABLE_KEY=<anon key> VERSION_CODE=11 VERSION_NAME=1.2.6 ./build.sh`.
   The secret / service_role key is never shipped or needed. Without those two
   variables the build stays fully offline (config.js is left as `null`).
3. The first sync uploads the local database into `app_collections`; later edits
   sync automatically (2.5 s debounce) and are pulled back on other devices.

Staff accounts can only write the counter collections (sales, customers,
creditRecoveries, slaughter); purchases, reports, rates, the staff list and
attendance (حاضری) stay admin-only. An older database still carrying the old
policy: run `supabase/staff-attendance-admin-only.sql` once — it closes
attendance for staff and allows staff slaughter entries to reach the cloud.
