import * as SQLite from 'expo-sqlite';

let db: SQLite.SQLiteDatabase | null = null;

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync('gulzar_mutton_shop_rev2.db');
    await initTables(db);
  }
  return db;
}

async function initTables(database: SQLite.SQLiteDatabase) {
  await database.execAsync(`
    PRAGMA journal_mode = WAL;

    -- 1. Purchases (Mandi Lots)
    CREATE TABLE IF NOT EXISTS purchases (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      animal_type TEXT NOT NULL,
      animal_count INTEGER NOT NULL,
      live_weight_kg REAL NOT NULL,
      cost_paid REAL NOT NULL,
      bought_from TEXT,
      transport_cost REAL DEFAULT 0,
      labor_cost REAL DEFAULT 0,
      admin_tax REAL DEFAULT 0,
      landed_cost REAL NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- 2. Slaughter Records (Boss Specs)
    CREATE TABLE IF NOT EXISTS slaughter_records (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      animal_type TEXT NOT NULL,
      live_weight_kg REAL NOT NULL,
      meat_dressed_kg REAL NOT NULL,
      skin_nos INTEGER DEFAULT 1,
      liver_kg REAL DEFAULT 0,
      lungs_nos INTEGER DEFAULT 2,
      kidneys_nos INTEGER DEFAULT 2,
      heart_nos INTEGER DEFAULT 1,
      tripe_nos INTEGER DEFAULT 1,
      testicles_nos INTEGER DEFAULT 2,
      brain_nos INTEGER DEFAULT 1,
      fat_kg REAL DEFAULT 0,
      head_nos INTEGER DEFAULT 1,
      trotters_nos INTEGER DEFAULT 4,
      dressing_percentage REAL NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- 3. Customers & Credit Ledger (Revision 2: source, member flag, consent tick)
    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_en TEXT DEFAULT '',
      phone TEXT UNIQUE NOT NULL,
      current_balance REAL DEFAULT 0,
      source TEXT NOT NULL DEFAULT 'sale' CHECK(source IN ('sale', 'credit', 'manual')),
      is_member INTEGER DEFAULT 0,
      agreed_to_messages INTEGER DEFAULT 1,
      last_bill_id TEXT DEFAULT '-',
      last_active_date TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- 4. Sales Orders (Revision 2: separate buyer name & cell, net amount received, credit added)
    CREATE TABLE IF NOT EXISTS sales (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      payment_mode TEXT NOT NULL CHECK(payment_mode IN ('cash', 'credit')),
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      token_code TEXT,
      discount_percent REAL DEFAULT 0,
      gross_total REAL NOT NULL,
      total_amount REAL NOT NULL,
      net_amount_received REAL NOT NULL,
      credit_added REAL DEFAULT 0,
      items_json TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    -- 5. Daily Rates
    CREATE TABLE IF NOT EXISTS daily_rates (
      item_key TEXT PRIMARY KEY,
      rate REAL NOT NULL,
      updated_date TEXT NOT NULL
    );

    -- 6. Shop Expenses
    CREATE TABLE IF NOT EXISTS expenses (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      category TEXT NOT NULL,
      amount REAL NOT NULL
    );
  `);
}
