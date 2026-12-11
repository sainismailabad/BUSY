export type AccountGroup =
  | 'Sundry Debtors'
  | 'Sundry Creditors'
  | 'Cash-in-Hand'
  | 'Bank Accounts'
  | 'Sales Accounts'
  | 'Purchase Accounts'
  | 'Direct Expenses'
  | 'Indirect Expenses'
  | 'Direct Incomes'
  | 'Indirect Incomes'
  | 'Duties & Taxes'
  | 'Capital Account'
  | 'Fixed Assets'
  | 'Current Assets'
  | 'Current Liabilities'
  | 'Loans (Liability)';

export const ACCOUNT_GROUPS: AccountGroup[] = [
  'Sundry Debtors',
  'Sundry Creditors',
  'Cash-in-Hand',
  'Bank Accounts',
  'Sales Accounts',
  'Purchase Accounts',
  'Direct Expenses',
  'Indirect Expenses',
  'Direct Incomes',
  'Indirect Incomes',
  'Duties & Taxes',
  'Capital Account',
  'Fixed Assets',
  'Current Assets',
  'Current Liabilities',
  'Loans (Liability)',
];

export type ItemUnit =
  | 'PCS'
  | 'NOS'
  | 'KG'
  | 'GMS'
  | 'LTR'
  | 'MTR'
  | 'BOX'
  | 'SET'
  | 'DOZ'
  | 'BAG'
  | 'PKT';

export const ITEM_UNITS: ItemUnit[] = [
  'PCS',
  'NOS',
  'KG',
  'GMS',
  'LTR',
  'MTR',
  'BOX',
  'SET',
  'DOZ',
  'BAG',
  'PKT',
];

export const GST_RATES: number[] = [0, 5, 12, 18, 28];

export type VoucherType =
  | 'Sales'
  | 'Purchase'
  | 'Payment'
  | 'Receipt'
  | 'Contra'
  | 'Journal'
  | 'SalesReturn'
  | 'PurchaseReturn';

export type SupplyType = 'Local' | 'Interstate' | 'Exempt' | 'NA';

export interface Company {
  id: string;
  ownerId: string;
  name: string;
  financialYear: string;
  fyStartDate: string;
  fyEndDate: string;
  gstin: string;
  state: string;
  stateCode: string;
  address: string;
  phone: string;
  email: string;
  currencySymbol: string;
  seededDemo: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Account {
  id: string;
  ownerId: string;
  companyId: string;
  name: string;
  alias: string;
  group: AccountGroup;
  openingBalance: number;
  openingType: 'Dr' | 'Cr';
  gstin: string;
  state: string;
  stateCode: string;
  phone: string;
  address: string;
  creditLimit: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Item {
  id: string;
  ownerId: string;
  companyId: string;
  name: string;
  sku: string;
  group: string;
  hsnCode: string;
  unit: ItemUnit;
  gstRate: number;
  salePrice: number;
  purchasePrice: number;
  mrp: number;
  openingQty: number;
  openingValue: number;
  minStockLevel: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VoucherItemLine {
  itemId: string;
  itemName: string;
  hsnCode: string;
  qty: number;
  unit: ItemUnit;
  rate: number;
  discountPct: number;
  taxableAmount: number;
  gstRate: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface VoucherLedgerEntry {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
}

export interface Voucher {
  id: string;
  ownerId: string;
  companyId: string;
  voucherType: VoucherType;
  voucherNo: string;
  date: string;
  partyAccountId: string;
  partyName: string;
  partyGstin: string;
  partyStateCode: string;
  supplyType: SupplyType;
  narration: string;
  status: 'posted' | 'cancelled';
  items: VoucherItemLine[];
  entries: VoucherLedgerEntry[];
  subTotal: number;
  discountTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ActiveScreen =
  | 'dashboard'
  | 'companies'
  | 'accounts'
  | 'items'
  | 'voucher-sales'
  | 'voucher-purchase'
  | 'voucher-payment'
  | 'voucher-receipt'
  | 'voucher-contra'
  | 'voucher-journal'
  | 'voucher-sales-return'
  | 'voucher-purchase-return'
  | 'report-daybook'
  | 'report-ledger'
  | 'report-trial-balance'
  | 'report-pl'
  | 'report-balance-sheet'
  | 'report-stock'
  | 'report-gst'
  | 'report-outstanding';
