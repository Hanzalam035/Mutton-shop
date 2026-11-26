# Rawalpindi Mutton & Meat Shop App — Client Specification & React Native Architecture

**Client Project:** Al-Madina / Rawalpindi Mutton Shop Operations Platform  
**Target Delivery:** Android APK (React Native / Expo SDK 52)  
**Interactive Design Showcase:** [Open Design Showcase Artifact](file:///C:/Users/Security/.gemini/antigravity/brain/843585f8-8fa6-4a26-97d6-542e1a94a582/meat_shop_design_system_and_screens.html)  

---

## 1. Domain Understanding & Prototype Audit

After examining the prototype in [`prototype/mutton-shop-prototype.html`](file:///d:/hanzala/meat-shop-app/prototype/mutton-shop-prototype.html) and [`README.md`](file:///d:/hanzala/meat-shop-app/README.md), here is the business operational logic:

### A. Procurement & Landed Cost (`Buy / خریداری`)
* **Animals Tracked:** Goat (*بکرا*), Sheep (*بھیڑ*), Lamb (*میمنہ*).
* **The Mandi Reality:** Butchers purchase live animals from livestock mandis (e.g., Rawalpindi / Islamabad / Taxila). The purchase price alone is misleading. The true cost of meat must factor in:
  $$\text{Landed Cost} = \text{Mandi Purchase Price} + \text{Transportation (Kiraya)} + \text{Unloading Labor (Mazdoori)} + \text{Municipal/Admin Fees}$$
  $$\text{True Cost per Live kg} = \frac{\text{Landed Cost}}{\text{Total Live Weight (kg)}}$$
* **Voice / Dictation Support:** Mandi transactions happen on the go. The prototype provides text/voice parsing for Roman Urdu strings like:
  `"bakra 12 wazan 318 cost 412000 transport 6000 labor 3000"`

### B. Slaughter & Yield Efficiency (`Slaughter / ذبح`)
* **Butcher Efficiency KPI:** The dressing percentage indicates how much usable meat is extracted from the live animal:
  $$\text{Dressing \%} = \left(\frac{\text{Dressed Meat Weight}}{\text{Live Animal Weight}}\right) \times 100$$
  * *Standard Benchmark:* Goat dressing yield is typically **48% – 56%**. If an animal drops below 48%, it signals either animal health loss or butcher theft/misweighing.
* **Secondary Organ & Yield Tracking:** In Pakistani mutton shops, secondary parts are critical profit drivers:
  * Skin (*کھال*), Liver (*کلیجی*), Lungs (*پھیپھڑے*), Kidneys (*گردے*), Heart (*دل*), Tripe (*اوجھڑی*), Testicles (*کپورے*), Brain (*مغز*), Fat (*چربی*), Head & Trotters (*سری پائے*).

### C. Point of Sale (POS) & Counter Billing (`Sale / فروخت`)
* **Multi-cut Cart:** Mutton, Mince, Organs, and Sets.
* **Special Processing Charges:**
  * When selling **Mince (*قیمہ*)**, a separate **Mincing Fee** (e.g., Rs 100/kg) is levied, along with cut specification (*Leg / Shoulder / Ribs*).
* **Payment Split:**
  * **Cash (*نقد*)**: Direct cash drawer entry.
  * **Credit (*ادھار / Udhaar*)**: Linked to customer Khata.

### D. Udhaar Khata & Debt Recovery (`Credit / ادھار`)
* High-volume neighborhood shops run on trust and credit accounts.
* Balances must be recalculated instantly:
  $$\text{Current Customer Balance} = \sum(\text{Credit Sales}) - \sum(\text{Payments Received})$$
* Direct payment collection entry with monthly statements.

### E. Operating Overhead & Staff Attendance (`Staff / عملہ`)
* Daily attendance: **Present (P)**, **Absent (A)**, **Half-Day (H)**.
* Monthly overhead tracking: Salaries, Rent, Electricity, Tool sharpening/maintenance, Transport, Shop supplies.

### F. Financial Reports & Margins (`Reports / رپورٹس`)
* Daily and monthly summaries of total turnover, credit exposure, and gross margin:
  $$\text{Simple Net Margin} = \text{Total Sales Revenue} - \text{Procurement Landed Cost} - \text{Operating Expenses}$$

---

## 2. Minimalist Mobile Design System

The app UI must work in a butcher shop counter environment: high ambient glare, quick customer queues, and single-hand thumb navigation.

### Color Palette

| Token | Hex Value | Purpose |
| :--- | :--- | :--- |
| **Surface (Light)** | `#FAF7F2` | Warm Alabaster, soft on eyes, avoids harsh white glare |
| **Surface (Dark)** | `#141211` | Obsidian Charcoal for low-light evening shop hours |
| **Primary Accent** | `#781423` | Deep Crimson / Oxblood (Fresh meat domain identity) |
| **Halal Emerald** | `#16A34A` | Positive margin, cash payments, high dressing yield |
| **Udhaar Amber** | `#D97706` | Outstanding customer credit, warning alerts |
| **Card Border** | `#EAE3DC` / `#2E2824` | 1px crisp outline for card separation |

### Typography & Language Hierarchy
1. **Primary Numbers & Latin Text:** *Plus Jakarta Sans* or *Inter* (semibold weights for rapid price/weight reading).
2. **Urdu Calligraphy / Labels:** *Noto Nastaliq Urdu* or high-readability *Noto Sans Arabic* for zero-latency rendering on Android APK.
3. **Bilingual Layout:** English label on top, native Urdu equivalent beneath or alongside (`Dressed Meat گوشت`).

### Touch & Keypad Ergonomics
* Minimum tap height: **52px – 56px** for all action buttons.
* Quick Weight Selector chips: **0.5 kg**, **1.0 kg**, **2.0 kg**, **2.5 kg**, **5.0 kg**.
* Immediate numeric feedback: Total price updates dynamically on weight keystrokes.

---

## 3. Database Schema for Offline-First Android APK (SQLite)

Because network connectivity in Pakistani Mandis and basements can drop, the app will store data locally on SQLite via `expo-sqlite` and synchronize when online.

```sql
-- 1. Purchases (Mandi Batches)
CREATE TABLE purchases (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  animal_type TEXT NOT NULL, -- Goat, Sheep, Lamb
  animal_count INTEGER NOT NULL,
  live_weight_kg REAL NOT NULL,
  mandi_cost REAL NOT NULL,
  transport_cost REAL DEFAULT 0,
  labor_cost REAL DEFAULT 0,
  admin_tax_cost REAL DEFAULT 0,
  total_landed_cost REAL NOT NULL,
  mandi_location TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. Slaughter Records & Dressing
CREATE TABLE slaughter_records (
  id TEXT PRIMARY KEY,
  tag_number TEXT NOT NULL,
  date TEXT NOT NULL,
  butcher_name TEXT NOT NULL,
  live_weight_kg REAL NOT NULL,
  dressed_meat_kg REAL NOT NULL,
  skin_kg REAL,
  liver_kg REAL,
  tripe_kg REAL,
  dressing_percentage REAL GENERATED ALWAYS AS ((dressed_meat_kg / live_weight_kg) * 100) VIRTUAL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. Customer Ledger (Khata)
CREATE TABLE customers (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  phone_number TEXT,
  address TEXT,
  credit_limit REAL DEFAULT 50000,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. Sales Orders & Invoices
CREATE TABLE sales (
  id TEXT PRIMARY KEY,
  invoice_number TEXT UNIQUE NOT NULL,
  date TEXT NOT NULL,
  customer_id TEXT,
  customer_name TEXT,
  payment_method TEXT NOT NULL CHECK(payment_method IN ('cash', 'credit')),
  subtotal REAL NOT NULL,
  discount REAL DEFAULT 0,
  total_amount REAL NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- 5. Sale Line Items
CREATE TABLE sale_items (
  id TEXT PRIMARY KEY,
  sale_id TEXT NOT NULL,
  item_code TEXT NOT NULL,
  item_name TEXT NOT NULL,
  weight_or_qty REAL NOT NULL,
  unit TEXT NOT NULL,
  rate_per_unit REAL NOT NULL,
  mincing_fee REAL DEFAULT 0,
  total_price REAL NOT NULL,
  note TEXT,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
);

-- 6. Credit Payments (Recoveries)
CREATE TABLE credit_payments (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  date TEXT NOT NULL,
  amount_paid REAL NOT NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id)
);

-- 7. Shop Expenses & Staff Attendance
CREATE TABLE shop_expenses (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  category TEXT NOT NULL, -- Rent, Salaries, Electricity, Tools, Transport
  amount REAL NOT NULL,
  note TEXT
);

CREATE TABLE staff_attendance (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  staff_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('P', 'A', 'H'))
);
```

---

## 4. Hardware & Client Features (APK Delivery)

1. **WhatsApp Invoicing & Reminders:**
   * Generates a clean Urdu/English formatted text bill or PDF receipt.
   * Directly triggers `Linking.openURL("whatsapp://send?phone=+92...&text=...")` without needing third-party API keys.
2. **Thermal Receipt Printing:**
   * ESC/POS Bluetooth thermal printer integration (58mm or 80mm portable printers common in Pakistani markets).
3. **Voice Input Integration:**
   * Roman Urdu / English natural dictation for Mandi buying and fast cart entries.
4. **Offline Export / Backup:**
   * One-tap export to Excel (.xlsx) / CSV or Google Drive backup for the shop owner's accountant.

---

## 5. Next Steps for Building the React Native APK

1. **Step 1 (Current):** Confirm the design, screen flows, and color scheme with the client using the interactive design artifact.
2. **Step 2:** Scaffold the production React Native Expo project (`npx create-expo-app@latest meat-shop-mobile --template blank-typescript`).
3. **Step 3:** Implement SQLite storage layer, Zustand state management, and Tailwind / NativeWind styling.
4. **Step 4:** Build the APK via EAS Build (`eas build -p android --profile preview`).
