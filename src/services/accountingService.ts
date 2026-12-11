import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  Account,
  AccountGroup,
  Company,
  Item,
  ItemUnit,
  SupplyType,
  Voucher,
  VoucherItemLine,
  VoucherLedgerEntry,
  VoucherType,
} from '../types/accounting';
import {
  DATE_REGEX,
  FY_REGEX,
  generateDocId,
  GSTIN_REGEX,
  round2,
  todayISO,
} from '../utils/indianAccounting';

function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

function clampNum(val: number | undefined, min = 0, max = 1000000000000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return round2(Math.min(max, Math.max(min, n)));
}

export async function fetchCompanies(uid: string): Promise<Company[]> {
  const path = 'companies';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Company, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface CompanyInput {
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
}

export async function createCompany(uid: string, input: CompanyInput): Promise<Company> {
  const companyId = generateDocId('comp');
  const path = `companies/${companyId}`;
  const gstin = clampStr(input.gstin.toUpperCase(), 15);
  if (!GSTIN_REGEX.test(gstin)) {
    throw new Error('Invalid GSTIN format. Leave blank or enter a valid 15-character GSTIN.');
  }
  const fy = clampStr(input.financialYear, 7);
  if (!FY_REGEX.test(fy)) {
    throw new Error('Financial Year must follow YYYY-YY format (e.g. 2026-27).');
  }
  const fyStartDate = clampStr(input.fyStartDate, 10);
  const fyEndDate = clampStr(input.fyEndDate, 10);
  if (!DATE_REGEX.test(fyStartDate) || !DATE_REGEX.test(fyEndDate)) {
    throw new Error('Financial year dates must be in YYYY-MM-DD format.');
  }
  const stateCode = clampStr(input.stateCode, 2).padStart(2, '0');
  const name = clampStr(input.name, 120);
  if (!name) throw new Error('Company name is required.');

  const payload = {
    ownerId: uid,
    name,
    financialYear: fy,
    fyStartDate,
    fyEndDate,
    gstin,
    state: clampStr(input.state || 'Delhi', 60),
    stateCode,
    address: clampStr(input.address, 300),
    phone: clampStr(input.phone, 25),
    email: clampStr(input.email, 120),
    currencySymbol: clampStr(input.currencySymbol || '₹', 5),
    seededDemo: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'companies', companyId), payload);
    // Bootstrap standard Indian double-entry ledgers for the new company
    await bootstrapCoreAccounts(uid, companyId, payload.state, payload.stateCode);
    return {
      id: companyId,
      ...payload,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateCompany(
  companyId: string,
  input: CompanyInput
): Promise<void> {
  const path = `companies/${companyId}`;
  const gstin = clampStr(input.gstin.toUpperCase(), 15);
  if (!GSTIN_REGEX.test(gstin)) {
    throw new Error('Invalid GSTIN format.');
  }
  try {
    await updateDoc(doc(db, 'companies', companyId), {
      name: clampStr(input.name, 120),
      financialYear: clampStr(input.financialYear, 7),
      fyStartDate: clampStr(input.fyStartDate, 10),
      fyEndDate: clampStr(input.fyEndDate, 10),
      gstin,
      state: clampStr(input.state, 60),
      stateCode: clampStr(input.stateCode, 2).padStart(2, '0'),
      address: clampStr(input.address, 300),
      phone: clampStr(input.phone, 25),
      email: clampStr(input.email, 120),
      currencySymbol: clampStr(input.currencySymbol || '₹', 5),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteCompany(companyId: string): Promise<void> {
  const path = `companies/${companyId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

async function bootstrapCoreAccounts(
  uid: string,
  companyId: string,
  state: string,
  stateCode: string
): Promise<void> {
  const coreLedgers: Array<{
    id: string;
    name: string;
    alias: string;
    group: AccountGroup;
    openingType: 'Dr' | 'Cr';
  }> = [
    { id: 'acc_cash', name: 'Cash', alias: 'CASH', group: 'Cash-in-Hand', openingType: 'Dr' },
    { id: 'acc_bank_main', name: 'HDFC Bank Current A/c', alias: 'BANK', group: 'Bank Accounts', openingType: 'Dr' },
    { id: 'acc_sales', name: 'Sales Account (GST)', alias: 'SALES', group: 'Sales Accounts', openingType: 'Cr' },
    { id: 'acc_purchase', name: 'Purchase Account (GST)', alias: 'PURCH', group: 'Purchase Accounts', openingType: 'Dr' },
    { id: 'acc_cgst', name: 'CGST', alias: 'CGST', group: 'Duties & Taxes', openingType: 'Cr' },
    { id: 'acc_sgst', name: 'SGST', alias: 'SGST', group: 'Duties & Taxes', openingType: 'Cr' },
    { id: 'acc_igst', name: 'IGST', alias: 'IGST', group: 'Duties & Taxes', openingType: 'Cr' },
    { id: 'acc_roundoff', name: 'Round Off', alias: 'ROFF', group: 'Indirect Expenses', openingType: 'Dr' },
    { id: 'acc_capital', name: 'Proprietor Capital A/c', alias: 'CAP', group: 'Capital Account', openingType: 'Cr' },
  ];

  const batch = writeBatch(db);
  for (const l of coreLedgers) {
    const ref = doc(db, 'companies', companyId, 'accounts', l.id);
    batch.set(ref, {
      ownerId: uid,
      companyId,
      name: l.name,
      alias: l.alias,
      group: l.group,
      openingBalance: 0,
      openingType: l.openingType,
      gstin: '',
      state,
      stateCode,
      phone: '',
      address: '',
      creditLimit: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await batch.commit();
}

export async function fetchAccounts(uid: string, companyId: string): Promise<Account[]> {
  const path = `companies/${companyId}/accounts`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Account, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface AccountInput {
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
}

export async function saveAccount(
  uid: string,
  companyId: string,
  input: AccountInput,
  existingId?: string
): Promise<Account> {
  const accountId = existingId || generateDocId('acc');
  const path = `companies/${companyId}/accounts/${accountId}`;
  const gstin = clampStr(input.gstin.toUpperCase(), 15);
  if (!GSTIN_REGEX.test(gstin)) {
    throw new Error('Invalid GSTIN format. Leave blank or enter a valid 15-character GSTIN.');
  }
  const name = clampStr(input.name, 120);
  if (!name) throw new Error('Account name is required.');

  const fields = {
    name,
    alias: clampStr(input.alias, 40),
    group: input.group,
    openingBalance: clampNum(input.openingBalance),
    openingType: input.openingType,
    gstin,
    state: clampStr(input.state, 60),
    stateCode: clampStr(input.stateCode, 2),
    phone: clampStr(input.phone, 25),
    address: clampStr(input.address, 300),
    creditLimit: clampNum(input.creditLimit),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'companies', companyId, 'accounts', accountId), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'companies', companyId, 'accounts', accountId), {
        ownerId: uid,
        companyId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id: accountId, ownerId: uid, companyId, ...fields };
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteAccount(companyId: string, accountId: string): Promise<void> {
  const path = `companies/${companyId}/accounts/${accountId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'accounts', accountId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchItems(uid: string, companyId: string): Promise<Item[]> {
  const path = `companies/${companyId}/items`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Item, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface ItemInput {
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
}

export async function saveItem(
  uid: string,
  companyId: string,
  input: ItemInput,
  existingId?: string
): Promise<Item> {
  const itemId = existingId || generateDocId('itm');
  const path = `companies/${companyId}/items/${itemId}`;
  const name = clampStr(input.name, 120);
  if (!name) throw new Error('Item name is required.');
  const hsnCode = clampStr(input.hsnCode.replace(/[^0-9]/g, ''), 12);

  const fields = {
    name,
    sku: clampStr(input.sku, 40),
    group: clampStr(input.group || 'General', 60),
    hsnCode,
    unit: input.unit,
    gstRate: [0, 5, 12, 18, 28].includes(input.gstRate) ? input.gstRate : 18,
    salePrice: clampNum(input.salePrice, 0, 100000000000),
    purchasePrice: clampNum(input.purchasePrice, 0, 100000000000),
    mrp: clampNum(input.mrp, 0, 100000000000),
    openingQty: clampNum(input.openingQty, 0, 1000000000),
    openingValue: clampNum(input.openingValue, 0, 1000000000000),
    minStockLevel: clampNum(input.minStockLevel, 0, 1000000000),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'companies', companyId, 'items', itemId), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'companies', companyId, 'items', itemId), {
        ownerId: uid,
        companyId,
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return { id: itemId, ownerId: uid, companyId, ...fields };
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteItem(companyId: string, itemId: string): Promise<void> {
  const path = `companies/${companyId}/items/${itemId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'items', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function fetchVouchers(uid: string, companyId: string): Promise<Voucher[]> {
  const path = `companies/${companyId}/vouchers`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(500)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Voucher, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.voucherNo.localeCompare(a.voucherNo));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export interface VoucherInput {
  voucherType: VoucherType;
  voucherNo: string;
  date: string;
  partyAccountId: string;
  partyName: string;
  partyGstin: string;
  partyStateCode: string;
  supplyType: SupplyType;
  narration: string;
  items: VoucherItemLine[];
  entries: VoucherLedgerEntry[];
  subTotal: number;
  discountTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
}

export async function saveVoucher(
  uid: string,
  companyId: string,
  input: VoucherInput,
  existingId?: string
): Promise<Voucher> {
  const voucherId = existingId || generateDocId('vch');
  const path = `companies/${companyId}/vouchers/${voucherId}`;

  if (!DATE_REGEX.test(input.date)) {
    throw new Error('Voucher date must be in YYYY-MM-DD format.');
  }
  if (input.entries.length < 2 || input.entries.length > 50) {
    throw new Error('A voucher requires between 2 and 50 balanced ledger entries.');
  }
  if (input.items.length > 50) {
    throw new Error('A voucher supports at most 50 line items.');
  }

  const totalDr = round2(input.entries.reduce((s, e) => s + (e.debit || 0), 0));
  const totalCr = round2(input.entries.reduce((s, e) => s + (e.credit || 0), 0));
  if (Math.abs(totalDr - totalCr) > 0.05) {
    throw new Error(`Double-entry mismatch: Debit (${totalDr}) must equal Credit (${totalCr}).`);
  }

  const fields = {
    voucherType: input.voucherType,
    voucherNo: clampStr(input.voucherNo, 40),
    date: clampStr(input.date, 10),
    partyAccountId: clampStr(input.partyAccountId, 128),
    partyName: clampStr(input.partyName, 120),
    partyGstin: clampStr(input.partyGstin.toUpperCase(), 15),
    partyStateCode: clampStr(input.partyStateCode, 2),
    supplyType: input.supplyType,
    narration: clampStr(input.narration, 400),
    items: input.items.slice(0, 50),
    entries: input.entries.slice(0, 50),
    subTotal: clampNum(input.subTotal),
    discountTotal: clampNum(input.discountTotal),
    cgstTotal: clampNum(input.cgstTotal),
    sgstTotal: clampNum(input.sgstTotal),
    igstTotal: clampNum(input.igstTotal),
    roundOff: clampNum(input.roundOff, -10, 10),
    grandTotal: clampNum(input.grandTotal),
  };

  try {
    if (existingId) {
      await updateDoc(doc(db, 'companies', companyId, 'vouchers', voucherId), {
        ...fields,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'companies', companyId, 'vouchers', voucherId), {
        ownerId: uid,
        companyId,
        ...fields,
        status: 'posted' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: voucherId,
      ownerId: uid,
      companyId,
      ...fields,
      status: 'posted',
    };
  } catch (err) {
    handleFirestoreError(
      err,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function cancelVoucher(companyId: string, voucherId: string): Promise<void> {
  const path = `companies/${companyId}/vouchers/${voucherId}`;
  try {
    await updateDoc(doc(db, 'companies', companyId, 'vouchers', voucherId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteVoucher(companyId: string, voucherId: string): Promise<void> {
  const path = `companies/${companyId}/vouchers/${voucherId}`;
  try {
    await deleteDoc(doc(db, 'companies', companyId, 'vouchers', voucherId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/**
 * Explicit, one-time demo seed guarded by company.seededDemo === false (<= 10 docs).
 */
export async function seedDemoCompanyData(uid: string, company: Company): Promise<void> {
  if (company.seededDemo) {
    throw new Error('Sample Indian GST dataset has already been loaded for this company.');
  }
  const companyId = company.id;
  const today = todayISO();
  const batch = writeBatch(db);

  // 3 Parties + 1 Expense Account (4 accounts)
  const demoAccounts: Array<Omit<Account, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'acc_demo_sharma',
      ownerId: uid,
      companyId,
      name: 'Sharma Electronics Pvt Ltd',
      alias: 'SHARMA',
      group: 'Sundry Debtors',
      openingBalance: 45000,
      openingType: 'Dr',
      gstin: '07AABCS1429B1Z5',
      state: 'Delhi',
      stateCode: '07',
      phone: '9811023456',
      address: '42 Nehru Place, New Delhi 110019',
      creditLimit: 500000,
    },
    {
      id: 'acc_demo_bharat',
      ownerId: uid,
      companyId,
      name: 'Bharat Wholesale Distributors',
      alias: 'BHARAT',
      group: 'Sundry Creditors',
      openingBalance: 32000,
      openingType: 'Cr',
      gstin: '27AADCB2230M1Z2',
      state: 'Maharashtra',
      stateCode: '27',
      phone: '9820144550',
      address: '18 Lamington Road, Mumbai 400007',
      creditLimit: 1000000,
    },
    {
      id: 'acc_demo_rent',
      ownerId: uid,
      companyId,
      name: 'Office Rent & Electricity',
      alias: 'RENT',
      group: 'Indirect Expenses',
      openingBalance: 0,
      openingType: 'Dr',
      gstin: '',
      state: company.state,
      stateCode: company.stateCode,
      phone: '',
      address: '',
      creditLimit: 0,
    },
  ];

  for (const acc of demoAccounts) {
    const { id, ...rest } = acc;
    batch.set(doc(db, 'companies', companyId, 'accounts', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // Update Cash & Capital opening balances so opening Trial Balance is balanced
  batch.update(doc(db, 'companies', companyId, 'accounts', 'acc_cash'), {
    openingBalance: 125000,
    openingType: 'Dr',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'companies', companyId, 'accounts', 'acc_bank_main'), {
    openingBalance: 350000,
    openingType: 'Dr',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'companies', companyId, 'accounts', 'acc_capital'), {
    openingBalance: 488000,
    openingType: 'Cr',
    updatedAt: serverTimestamp(),
  });

  // 3 Inventory Items
  const demoItems: Array<Omit<Item, 'createdAt' | 'updatedAt'>> = [
    {
      id: 'itm_demo_laptop',
      ownerId: uid,
      companyId,
      name: 'ThinkBook 14 Business Laptop',
      sku: 'TB14-I5',
      group: 'Computers',
      hsnCode: '84713010',
      unit: 'NOS',
      gstRate: 18,
      salePrice: 54000,
      purchasePrice: 46500,
      mrp: 62000,
      openingQty: 8,
      openingValue: 372000,
      minStockLevel: 2,
    },
    {
      id: 'itm_demo_printer',
      ownerId: uid,
      companyId,
      name: 'LaserJet Pro Duplex Printer',
      sku: 'LJ-M208',
      group: 'Peripherals',
      hsnCode: '84433210',
      unit: 'NOS',
      gstRate: 18,
      salePrice: 14500,
      purchasePrice: 11800,
      mrp: 16999,
      openingQty: 12,
      openingValue: 141600,
      minStockLevel: 3,
    },
    {
      id: 'itm_demo_router',
      ownerId: uid,
      companyId,
      name: 'Dual-Band Gigabit Wi-Fi 6 Router',
      sku: 'AX3000',
      group: 'Networking',
      hsnCode: '85176290',
      unit: 'PCS',
      gstRate: 18,
      salePrice: 3800,
      purchasePrice: 2900,
      mrp: 4500,
      openingQty: 25,
      openingValue: 72500,
      minStockLevel: 5,
    },
  ];

  for (const itm of demoItems) {
    const { id, ...rest } = itm;
    batch.set(doc(db, 'companies', companyId, 'items', id), {
      ...rest,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 3 Sample Vouchers (1 Sales, 1 Purchase, 1 Receipt)
  const isSameStateAsSharma = company.stateCode === '07';
  const salesCgst = isSameStateAsSharma ? 12330 : 0;
  const salesSgst = isSameStateAsSharma ? 12330 : 0;
  const salesIgst = isSameStateAsSharma ? 0 : 24660;
  const salesEntries: VoucherLedgerEntry[] = [
    { accountId: 'acc_demo_sharma', accountName: 'Sharma Electronics Pvt Ltd', debit: 161660, credit: 0 },
    { accountId: 'acc_sales', accountName: 'Sales Account (GST)', debit: 0, credit: 137000 },
    ...(isSameStateAsSharma
      ? [
          { accountId: 'acc_cgst', accountName: 'CGST', debit: 0, credit: 12330 },
          { accountId: 'acc_sgst', accountName: 'SGST', debit: 0, credit: 12330 },
        ]
      : [{ accountId: 'acc_igst', accountName: 'IGST', debit: 0, credit: 24660 }]),
  ];

  batch.set(doc(db, 'companies', companyId, 'vouchers', 'vch_demo_sale_1'), {
    ownerId: uid,
    companyId,
    voucherType: 'Sales',
    voucherNo: 'INV/26-27/001',
    date: today,
    partyAccountId: 'acc_demo_sharma',
    partyName: 'Sharma Electronics Pvt Ltd',
    partyGstin: '07AABCS1429B1Z5',
    partyStateCode: '07',
    supplyType: isSameStateAsSharma ? 'Local' : 'Interstate',
    narration: 'GST Tax Invoice against PO #SE-2026-88',
    status: 'posted',
    items: [
      {
        itemId: 'itm_demo_laptop',
        itemName: 'ThinkBook 14 Business Laptop',
        hsnCode: '84713010',
        qty: 2,
        unit: 'NOS',
        rate: 54000,
        discountPct: 0,
        taxableAmount: 108000,
        gstRate: 18,
        cgstAmount: isSameStateAsSharma ? 9720 : 0,
        sgstAmount: isSameStateAsSharma ? 9720 : 0,
        igstAmount: isSameStateAsSharma ? 0 : 19440,
        lineTotal: 127440,
      },
      {
        itemId: 'itm_demo_printer',
        itemName: 'LaserJet Pro Duplex Printer',
        hsnCode: '84433210',
        qty: 2,
        unit: 'NOS',
        rate: 14500,
        discountPct: 0,
        taxableAmount: 29000,
        gstRate: 18,
        cgstAmount: isSameStateAsSharma ? 2610 : 0,
        sgstAmount: isSameStateAsSharma ? 2610 : 0,
        igstAmount: isSameStateAsSharma ? 0 : 5220,
        lineTotal: 34220,
      },
    ],
    entries: salesEntries,
    subTotal: 137000,
    discountTotal: 0,
    cgstTotal: salesCgst,
    sgstTotal: salesSgst,
    igstTotal: salesIgst,
    roundOff: 0,
    grandTotal: 161660,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const isSameStateAsBharat = company.stateCode === '27';
  const purchEntries: VoucherLedgerEntry[] = [
    { accountId: 'acc_purchase', accountName: 'Purchase Account (GST)', debit: 122000, credit: 0 },
    ...(isSameStateAsBharat
      ? [
          { accountId: 'acc_cgst', accountName: 'CGST', debit: 10980, credit: 0 },
          { accountId: 'acc_sgst', accountName: 'SGST', debit: 10980, credit: 0 },
        ]
      : [{ accountId: 'acc_igst', accountName: 'IGST', debit: 21960, credit: 0 }]),
    { accountId: 'acc_demo_bharat', accountName: 'Bharat Wholesale Distributors', debit: 0, credit: 143960 },
  ];

  batch.set(doc(db, 'companies', companyId, 'vouchers', 'vch_demo_purch_1'), {
    ownerId: uid,
    companyId,
    voucherType: 'Purchase',
    voucherNo: 'PUR/26-27/001',
    date: today,
    partyAccountId: 'acc_demo_bharat',
    partyName: 'Bharat Wholesale Distributors',
    partyGstin: '27AADCB2230M1Z2',
    partyStateCode: '27',
    supplyType: isSameStateAsBharat ? 'Local' : 'Interstate',
    narration: 'Stock replenishment purchase bill #BWD-904',
    status: 'posted',
    items: [
      {
        itemId: 'itm_demo_laptop',
        itemName: 'ThinkBook 14 Business Laptop',
        hsnCode: '84713010',
        qty: 2,
        unit: 'NOS',
        rate: 46500,
        discountPct: 0,
        taxableAmount: 93000,
        gstRate: 18,
        cgstAmount: isSameStateAsBharat ? 8370 : 0,
        sgstAmount: isSameStateAsBharat ? 8370 : 0,
        igstAmount: isSameStateAsBharat ? 0 : 16740,
        lineTotal: 109740,
      },
      {
        itemId: 'itm_demo_router',
        itemName: 'Dual-Band Gigabit Wi-Fi 6 Router',
        hsnCode: '85176290',
        qty: 10,
        unit: 'PCS',
        rate: 2900,
        discountPct: 0,
        taxableAmount: 29000,
        gstRate: 18,
        cgstAmount: isSameStateAsBharat ? 2610 : 0,
        sgstAmount: isSameStateAsBharat ? 2610 : 0,
        igstAmount: isSameStateAsBharat ? 0 : 5220,
        lineTotal: 34220,
      },
    ],
    entries: purchEntries,
    subTotal: 122000,
    discountTotal: 0,
    cgstTotal: isSameStateAsBharat ? 10980 : 0,
    sgstTotal: isSameStateAsBharat ? 10980 : 0,
    igstTotal: isSameStateAsBharat ? 0 : 21960,
    roundOff: 0,
    grandTotal: 143960,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'companies', companyId, 'vouchers', 'vch_demo_rcpt_1'), {
    ownerId: uid,
    companyId,
    voucherType: 'Receipt',
    voucherNo: 'RCPT/26-27/001',
    date: today,
    partyAccountId: 'acc_demo_sharma',
    partyName: 'Sharma Electronics Pvt Ltd',
    partyGstin: '07AABCS1429B1Z5',
    partyStateCode: '07',
    supplyType: 'NA',
    narration: 'NEFT part payment received against INV/26-27/001',
    status: 'posted',
    items: [],
    entries: [
      { accountId: 'acc_bank_main', accountName: 'HDFC Bank Current A/c', debit: 100000, credit: 0 },
      { accountId: 'acc_demo_sharma', accountName: 'Sharma Electronics Pvt Ltd', debit: 0, credit: 100000 },
    ],
    subTotal: 100000,
    discountTotal: 0,
    cgstTotal: 0,
    sgstTotal: 0,
    igstTotal: 0,
    roundOff: 0,
    grandTotal: 100000,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Sentinel flag so demo seeding runs at most once
  batch.update(doc(db, 'companies', companyId), {
    seededDemo: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `companies/${companyId}`);
  }
}
