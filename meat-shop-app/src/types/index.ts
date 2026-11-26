export type Role = 'admin' | 'staff';

// =========================================================
// SECTION 4: OPEN DECISIONS — DEFAULTS IMPLEMENTED & FLAGGED
// =========================================================
export const COST_SOLD_MODE: 'COST_OF_MEAT_SOLD' | 'TOTAL_PURCHASES' = 'COST_OF_MEAT_SOLD';
export const SHOW_REPORTS_TO_STAFF = false;
export const SHOW_WHATSAPP_TO_STAFF = false;
export const DIGIT_STYLE: '0-9' | 'urdu' = '0-9';
export const ENABLE_SCRAPING = false;

export interface PurchaseLot {
  id: string;
  date: string;
  animalType: 'Goat' | 'Sheep' | 'Lamb';
  count: number;
  weightKg: number;
  costPaid: number;
  boughtFrom: string;
  transport: number;
  labor: number;
  adminTax: number;
  landedCost: number;
}

export interface SlaughterRecord {
  id: string;
  date: string;
  animalType: 'SHEEP' | 'GOAT' | 'LAMB';
  liveWeightKg: number;
  meatDressedKg: number;
  skinNos: number;
  liverKg: number;
  lungsNos: number;
  kidneysNos: number;
  heartNos: number;
  tripeNos: number;
  testiclesNos: number;
  brainNos: number;
  fatKg: number;
  headNos: number;
  trottersNos: number;
  dressingPercentage: number;
}

export interface SaleItem {
  key?: string;
  name: string;
  qty: number;
  rate: number;
  mincingFee?: number;
  total: number;
}

export interface SaleBill {
  id: string;
  date: string;
  paymentMode: 'cash' | 'credit';
  customerName: string;
  customerPhone: string;
  tokenNo?: string;
  discountPercent: number;
  grossTotal: number;
  totalAmount: number;
  netAmountReceived: number;
  creditAdded: number;
  items: SaleItem[];
}

export type CustomerSource = 'sale' | 'credit' | 'manual';

export interface CustomerCredit {
  id: string;
  name: string;
  nameEn?: string;
  phone: string;
  balance: number;
  lastDate: string;
  source: CustomerSource;
  isMember: boolean;
  agreedToMessages: boolean;
  lastBillId?: string;
}

export interface ReportSummary {
  period: 'daily' | 'weekly' | 'fortnightly' | 'monthly';
  fromDate: string;
  toDate: string;
  meatDressedKg: number;
  meatSoldKg: number;
  costSoldRs: number;
  totalSalesTurnoverRs: number;
  totalPurchasesLandedRs: number;
  operatingExpensesRs: number;
  estimatedNetProfitRs: number;
}

export interface ShopExpense {
  id: string;
  date: string;
  category: string;
  amount: number;
}
