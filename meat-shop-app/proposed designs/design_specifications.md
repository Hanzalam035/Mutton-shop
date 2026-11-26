# Gulzar Mutton Shop — Revision 2 Production Specifications & Change Log

**Shop Name:** گلزار مٹن شاپ راولپنڈی (`GULZAR MUTTON SHOP`)  
**Location:** Rawalpindi, Pakistan  
**Client Review Authority:** Screen Review by M Bilal Hussain (24 Nov 2026)  
**Primary Language & Direction:** Urdu-First, Right-to-Left (`lang="ur" dir="rtl"`)  
**Typography:** `Noto Sans Arabic` ($\ge 14\text{px}$ everywhere: $14\text{px}\text{–}17\text{px}$ for labels/buttons/tabs, $18\text{px}\text{–}22\text{px}$ for headings), standard `0–9` digits (`DIGIT_STYLE = '0-9'`).  
**Figma Canvas:** [Meat Shop App on Figma](https://www.figma.com/design/ydIKEYaNECPDPelOcpNOz1)

---

## 1. Revision 2 Screen Review Fixes Implemented

### A. Section 3.1 — Client Point 3: Sell Screen, Buyer Name & Cell, Credit-Default Popup
1. **Two Separate Buyer Fields:** Split the single customer input into two separate fields:
   * `گاہک کا نام (Buyer Name)` (`#saleCustNameInput`)
   * `موبائل نمبر (Cell Number)` (`#saleCustCellInput`)
2. **Exact Client Field Order on Final Payment Bill:**
   1. **Cash / Credit** (`نقد / ادھار`)
   2. **Name** (`گاہک کا نام / Buyer Name`)
   3. **Cell** (`موبائل نمبر / Cell Number`)
   4. **Token** (`ٹوکن / کوڈ نمبر / Token / Code No`)
   5. **Discount** (`ممبرشپ رعایت % / Membership Discount %`)
   6. **Total** (`کل بل رقم / Total Amount`)
   7. **Net Bill Amount received** (`وصول شدہ خالص رقم / Net Bill Amount received`)
3. **Credit Sheet Link Fixed:** Saving a credit bill saves both `custName` and `custPhone`, updates (or creates) the customer record in `appState.customers`, adds the unpaid amount to `customer.balance`, and lists the credit bill in the **ادھار (Credit)** sheet and **گاہک (Customers)** directory.
4. **Urdu Name & Normalized Cell Matching:** `normalizeName()` preserves the Urdu Unicode block (`\u0600-\u06FF`) alongside Latin characters so Urdu customer names (e.g. `ملک سہیل`, `حاجی اسلم`) match accurately. `normalizePhone()` strips dashes, spaces, and formatting (`0333-888 9911` matches `03338889911`).
5. **Popup Timing:** The red `ادھار ڈیفالٹ انتباہ / CREDIT DEFAULT ALERT` modal fires **once** upon field completion (`onchange` / `onblur`) rather than on every keystroke, and fires **again at Save Bill** (`finalizeAndSaveBill`) if the customer has an unpaid credit balance. Includes both buttons: **تصدیق کریں اور جاری رکھیں (Acknowledge and Continue)** and **واٹس ایپ یاد دہانی بھیجیں (WhatsApp Reminder)**.
6. **Demo Scaffolding Removed:** Removed `Type Tariq to verify credit default popup alert` and all hardcoded demo scaffolding.

### B. Section 3.2 — Client Point 4: Reports
1. **Added `Cost Sold` Line:** Added `فروخت شدہ گوشت کی لاگت (Cost Sold)` in Urdu and English directly after `تیار شدہ صافی گوشت (Meat dressed Kg)` and `فروخت شدہ گوشت (Meat Sold Kg)`.
2. **Period Dropdown Linked to From / To Dates:** Selecting `روزانہ (Daily)`, `ہفتہ وار (Weekly)`, `پندرہ روزہ (Fortnightly)`, or `ماہانہ (Monthly)` automatically fills `#reportFromDate` and `#reportToDate` (e.g. `Weekly` sets the last 7 days) and recalculates report figures dynamically from saved records.
3. **Profit Marked as Estimate:** Kept the net profit line and clearly marked it as an estimate (`تخمینی خالص منافع — بقایا اسٹاک کی گنتی تک یہ رقم تخمینہ (Estimate) ہے`).
4. **Hidden from Shop Staff:** Controlled by `SHOW_REPORTS_TO_STAFF = false`; the Reports tab is hidden from Shop Staff.

### C. Section 3.3 — Client Point 7: Customers Screen & WhatsApp Messaging (No Scraping)
1. **Customers Screen (`گاہکوں کی فہرست`):** Lists every customer with **Name**, **Cell Number**, **Source** (`فروخت / Sale`, `ادھار / Credit`, `دستی / Manual`), and an interactive tick box for **"پیغامات کی اجازت (Agreed to receive messages)"**, plus manual customer addition with consent.
2. **Direct Recipient Bill Share:** Sharing a bill on WhatsApp (`shareWhatsAppReceipt`) opens `https://wa.me/92<customerCell>?text=...` directly for the bill's customer.
3. **Group & Message Broadcast Flow:** Owner selects a recipient group (`تمام گاہک / All Customers`, `ادھار والے گاہک / Credit Customers`, `ممبر گاہک / Registered Members`) and a message template (`آج کے تازہ ریٹ / Today's Rates`, `ادھار یاد دہانی / Credit Reminder`, `خصوصی رعایت / Special Offer`), sees the exact consented recipient count before sending, and sends via the renamed button (`منتخب گروپ (X گاہکوں) کو واٹس ایپ پیغام بھیجیں`).
4. **Hidden from Shop Staff & Scraping Excluded:** Controlled by `SHOW_WHATSAPP_TO_STAFF = false` and `ENABLE_SCRAPING = false`.

### D. Section 3.4 — Urdu-First RTL, Tab Order, Passwords & Thumb Voice Button
1. **RTL & Urdu-First:** `<html lang="ur" dir="rtl">` across the entire application, with `Noto Sans Arabic` $\ge 14\text{px}$ everywhere and `0–9` digits consistently.
2. **Client's Tab Bar Order (RTL):**
   **ادھار، رپورٹس، گھر، عملہ، ریٹ، خریداری، ذبح، فروخت** (`Credit, Reports, Home, Staff, Rate, Buy, Slaughter, Sell`) with large bold Urdu on the top line and small English below.
3. **No Pre-Filled Passwords:** Removed pre-filled `admin123` / `staff123` values and deleted the on-screen default password hint.
4. **Thumb-Reach Voice Entry Button:** Replaced the top single-line voice placeholder box on the Sell screen with a large thumb-zone microphone button (`#thumbVoiceEntryBtn`) wired to the speech recognition handler/stub.
