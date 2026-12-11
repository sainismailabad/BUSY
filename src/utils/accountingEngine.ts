import { Account, AccountGroup, Item, Voucher } from '../types/accounting';
import { round2 } from './indianAccounting';

export interface LedgerBalanceRow {
  account: Account;
  openingDr: number;
  openingCr: number;
  periodDr: number;
  periodCr: number;
  closingDr: number;
  closingCr: number;
  netBalance: number; // positive = Dr, negative = Cr
  closingAmount: number;
  closingType: 'Dr' | 'Cr';
}

export function computeLedgerBalances(
  accounts: Account[],
  vouchers: Voucher[],
  upToDate?: string
): LedgerBalanceRow[] {
  const map = new Map<
    string,
    { openingDr: number; openingCr: number; periodDr: number; periodCr: number }
  >();

  for (const acc of accounts) {
    map.set(acc.id, {
      openingDr: acc.openingType === 'Dr' ? acc.openingBalance : 0,
      openingCr: acc.openingType === 'Cr' ? acc.openingBalance : 0,
      periodDr: 0,
      periodCr: 0,
    });
  }

  for (const v of vouchers) {
    if (v.status !== 'posted') continue;
    if (upToDate && v.date > upToDate) continue;
    for (const e of v.entries) {
      const bucket = map.get(e.accountId);
      if (bucket) {
        bucket.periodDr = round2(bucket.periodDr + (e.debit || 0));
        bucket.periodCr = round2(bucket.periodCr + (e.credit || 0));
      }
    }
  }

  return accounts.map((account) => {
    const b = map.get(account.id)!;
    const net = round2(b.openingDr - b.openingCr + b.periodDr - b.periodCr);
    return {
      account,
      openingDr: b.openingDr,
      openingCr: b.openingCr,
      periodDr: b.periodDr,
      periodCr: b.periodCr,
      closingDr: net > 0 ? net : 0,
      closingCr: net < 0 ? Math.abs(net) : 0,
      netBalance: net,
      closingAmount: Math.abs(net),
      closingType: net >= 0 ? 'Dr' : 'Cr',
    };
  });
}

export interface LedgerStatementRow {
  voucherId: string;
  date: string;
  voucherNo: string;
  voucherType: string;
  particulars: string;
  narration: string;
  debit: number;
  credit: number;
  runningBalance: number;
  runningType: 'Dr' | 'Cr';
}

export interface LedgerStatementResult {
  openingBalance: number;
  openingType: 'Dr' | 'Cr';
  rows: LedgerStatementRow[];
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  closingType: 'Dr' | 'Cr';
}

export function computeLedgerStatement(
  account: Account,
  vouchers: Voucher[],
  fromDate: string,
  toDate: string
): LedgerStatementResult {
  let runningNet =
    account.openingType === 'Dr' ? account.openingBalance : -account.openingBalance;

  const posted = vouchers
    .filter((v) => v.status === 'posted')
    .sort((a, b) => a.date.localeCompare(b.date) || a.voucherNo.localeCompare(b.voucherNo));

  for (const v of posted) {
    if (fromDate && v.date < fromDate) {
      for (const e of v.entries) {
        if (e.accountId === account.id) {
          runningNet = round2(runningNet + (e.debit || 0) - (e.credit || 0));
        }
      }
    }
  }

  const openingBalance = Math.abs(runningNet);
  const openingType: 'Dr' | 'Cr' = runningNet >= 0 ? 'Dr' : 'Cr';

  const rows: LedgerStatementRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;

  for (const v of posted) {
    if (fromDate && v.date < fromDate) continue;
    if (toDate && v.date > toDate) continue;

    const matching = v.entries.filter((e) => e.accountId === account.id);
    if (matching.length === 0) continue;

    const oppositeNames = v.entries
      .filter((e) => e.accountId !== account.id)
      .map((e) => e.accountName);
    const particulars =
      oppositeNames.length > 0
        ? Array.from(new Set(oppositeNames)).slice(0, 2).join(', ')
        : v.partyName || v.voucherType;

    for (const m of matching) {
      const dr = round2(m.debit || 0);
      const cr = round2(m.credit || 0);
      totalDebit = round2(totalDebit + dr);
      totalCredit = round2(totalCredit + cr);
      runningNet = round2(runningNet + dr - cr);
      rows.push({
        voucherId: v.id,
        date: v.date,
        voucherNo: v.voucherNo,
        voucherType: v.voucherType,
        particulars,
        narration: v.narration,
        debit: dr,
        credit: cr,
        runningBalance: Math.abs(runningNet),
        runningType: runningNet >= 0 ? 'Dr' : 'Cr',
      });
    }
  }

  return {
    openingBalance,
    openingType,
    rows,
    totalDebit,
    totalCredit,
    closingBalance: Math.abs(runningNet),
    closingType: runningNet >= 0 ? 'Dr' : 'Cr',
  };
}

export interface StockSummaryRow {
  item: Item;
  openingQty: number;
  openingValue: number;
  inwardQty: number;
  inwardValue: number;
  outwardQty: number;
  outwardValue: number;
  closingQty: number;
  avgRate: number;
  closingValue: number;
  isLowStock: boolean;
}

export function computeStockSummary(items: Item[], vouchers: Voucher[]): StockSummaryRow[] {
  const map = new Map<
    string,
    { inQty: number; inVal: number; outQty: number; outVal: number }
  >();

  for (const item of items) {
    map.set(item.id, { inQty: 0, inVal: 0, outQty: 0, outVal: 0 });
  }

  for (const v of vouchers) {
    if (v.status !== 'posted') continue;
    const isInward = v.voucherType === 'Purchase' || v.voucherType === 'SalesReturn';
    const isOutward = v.voucherType === 'Sales' || v.voucherType === 'PurchaseReturn';
    if (!isInward && !isOutward) continue;

    for (const line of v.items) {
      const bucket = map.get(line.itemId);
      if (!bucket) continue;
      if (isInward) {
        bucket.inQty = round2(bucket.inQty + line.qty);
        bucket.inVal = round2(bucket.inVal + line.taxableAmount);
      } else if (isOutward) {
        bucket.outQty = round2(bucket.outQty + line.qty);
        bucket.outVal = round2(bucket.outVal + line.taxableAmount);
      }
    }
  }

  return items.map((item) => {
    const b = map.get(item.id)!;
    const totalAvailQty = round2(item.openingQty + b.inQty);
    const totalAvailVal = round2(item.openingValue + b.inVal);
    const avgRate =
      totalAvailQty > 0 ? round2(totalAvailVal / totalAvailQty) : item.purchasePrice;
    const closingQty = round2(item.openingQty + b.inQty - b.outQty);
    const closingValue = round2(Math.max(0, closingQty) * avgRate);

    return {
      item,
      openingQty: item.openingQty,
      openingValue: item.openingValue,
      inwardQty: b.inQty,
      inwardValue: b.inVal,
      outwardQty: b.outQty,
      outwardValue: b.outVal,
      closingQty,
      avgRate,
      closingValue,
      isLowStock: closingQty <= item.minStockLevel,
    };
  });
}

export interface PLSummary {
  openingStock: number;
  purchases: number;
  directExpenses: number;
  sales: number;
  directIncomes: number;
  closingStock: number;
  grossProfit: number;
  grossLoss: number;
  tradingTotal: number;
  indirectExpenses: number;
  indirectIncomes: number;
  netProfit: number;
  netLoss: number;
  plTotal: number;
  directExpenseRows: { name: string; amount: number }[];
  indirectExpenseRows: { name: string; amount: number }[];
  indirectIncomeRows: { name: string; amount: number }[];
}

export function computeTradingAndPL(
  accounts: Account[],
  items: Item[],
  vouchers: Voucher[]
): PLSummary {
  const balances = computeLedgerBalances(accounts, vouchers);
  const stock = computeStockSummary(items, vouchers);

  const openingStock = round2(items.reduce((s, i) => s + i.openingValue, 0));
  const closingStock = round2(stock.reduce((s, i) => s + i.closingValue, 0));

  const sumGroupNet = (group: AccountGroup) =>
    round2(
      balances
        .filter((b) => b.account.group === group)
        .reduce((s, b) => s + b.netBalance, 0)
    );

  // Sales & Incomes are Credit balances (negative netBalance -> positive revenue)
  const sales = round2(Math.max(0, -sumGroupNet('Sales Accounts')));
  const directIncomes = round2(Math.max(0, -sumGroupNet('Direct Incomes')));
  const indirectIncomes = round2(Math.max(0, -sumGroupNet('Indirect Incomes')));

  // Purchases & Expenses are Debit balances (positive netBalance)
  const purchases = round2(Math.max(0, sumGroupNet('Purchase Accounts')));
  const directExpenses = round2(Math.max(0, sumGroupNet('Direct Expenses')));
  const indirectExpenses = round2(Math.max(0, sumGroupNet('Indirect Expenses')));

  const directExpenseRows = balances
    .filter((b) => b.account.group === 'Direct Expenses' && b.netBalance > 0)
    .map((b) => ({ name: b.account.name, amount: b.netBalance }));

  const indirectExpenseRows = balances
    .filter((b) => b.account.group === 'Indirect Expenses' && b.netBalance > 0)
    .map((b) => ({ name: b.account.name, amount: b.netBalance }));

  const indirectIncomeRows = balances
    .filter((b) => b.account.group === 'Indirect Incomes' && b.netBalance < 0)
    .map((b) => ({ name: b.account.name, amount: Math.abs(b.netBalance) }));

  const tradingCredit = round2(sales + directIncomes + closingStock);
  const tradingDebit = round2(openingStock + purchases + directExpenses);
  const grossDiff = round2(tradingCredit - tradingDebit);
  const grossProfit = grossDiff >= 0 ? grossDiff : 0;
  const grossLoss = grossDiff < 0 ? Math.abs(grossDiff) : 0;
  const tradingTotal = Math.max(tradingCredit, tradingDebit);

  const plCredit = round2(grossProfit + indirectIncomes);
  const plDebit = round2(grossLoss + indirectExpenses);
  const netDiff = round2(plCredit - plDebit);
  const netProfit = netDiff >= 0 ? netDiff : 0;
  const netLoss = netDiff < 0 ? Math.abs(netDiff) : 0;
  const plTotal = Math.max(plCredit, plDebit);

  return {
    openingStock,
    purchases,
    directExpenses,
    sales,
    directIncomes,
    closingStock,
    grossProfit,
    grossLoss,
    tradingTotal,
    indirectExpenses,
    indirectIncomes,
    netProfit,
    netLoss,
    plTotal,
    directExpenseRows,
    indirectExpenseRows,
    indirectIncomeRows,
  };
}

export interface BalanceSheetLine {
  label: string;
  amount: number;
  details: { name: string; amount: number }[];
}

export interface BalanceSheetSummary {
  liabilities: BalanceSheetLine[];
  assets: BalanceSheetLine[];
  totalLiabilities: number;
  totalAssets: number;
  openingDiff: number;
}

export function computeBalanceSheet(
  accounts: Account[],
  items: Item[],
  vouchers: Voucher[]
): BalanceSheetSummary {
  const balances = computeLedgerBalances(accounts, vouchers);
  const stock = computeStockSummary(items, vouchers);
  const pl = computeTradingAndPL(accounts, items, vouchers);

  const groupRows = (group: AccountGroup, side: 'asset' | 'liability') => {
    const matching = balances.filter((b) => b.account.group === group && b.netBalance !== 0);
    const details = matching.map((b) => ({
      name: b.account.name,
      amount: side === 'asset' ? b.netBalance : -b.netBalance,
    }));
    const amount = round2(details.reduce((s, d) => s + d.amount, 0));
    return { amount, details };
  };

  const capital = groupRows('Capital Account', 'liability');
  const loans = groupRows('Loans (Liability)', 'liability');
  const currLiab = groupRows('Current Liabilities', 'liability');
  const creditors = groupRows('Sundry Creditors', 'liability');
  const duties = groupRows('Duties & Taxes', 'liability');

  const fixedAssets = groupRows('Fixed Assets', 'asset');
  const currAssets = groupRows('Current Assets', 'asset');
  const debtors = groupRows('Sundry Debtors', 'asset');
  const cash = groupRows('Cash-in-Hand', 'asset');
  const bank = groupRows('Bank Accounts', 'asset');
  const closingStockVal = round2(stock.reduce((s, i) => s + i.closingValue, 0));

  const liabilities: BalanceSheetLine[] = [
    {
      label: 'Capital Account',
      amount: round2(capital.amount + pl.netProfit - pl.netLoss),
      details: [
        ...capital.details,
        ...(pl.netProfit > 0 ? [{ name: 'Add: Net Profit (P&L)', amount: pl.netProfit }] : []),
        ...(pl.netLoss > 0 ? [{ name: 'Less: Net Loss (P&L)', amount: -pl.netLoss }] : []),
      ],
    },
    { label: 'Loans (Liability)', amount: loans.amount, details: loans.details },
    { label: 'Sundry Creditors', amount: creditors.amount, details: creditors.details },
    { label: 'Current Liabilities', amount: currLiab.amount, details: currLiab.details },
  ];

  const assets: BalanceSheetLine[] = [
    { label: 'Fixed Assets', amount: fixedAssets.amount, details: fixedAssets.details },
    {
      label: 'Closing Stock',
      amount: closingStockVal,
      details: stock
        .filter((s) => s.closingValue > 0)
        .map((s) => ({ name: `${s.item.name} (${s.closingQty} ${s.item.unit})`, amount: s.closingValue })),
    },
    { label: 'Sundry Debtors', amount: debtors.amount, details: debtors.details },
    { label: 'Cash-in-Hand', amount: cash.amount, details: cash.details },
    { label: 'Bank Accounts', amount: bank.amount, details: bank.details },
    { label: 'Current Assets', amount: currAssets.amount, details: currAssets.details },
  ];

  if (duties.amount >= 0) {
    liabilities.push({
      label: 'Duties & Taxes (Payable)',
      amount: duties.amount,
      details: duties.details,
    });
  } else {
    assets.push({
      label: 'Duties & Taxes (ITC Receivable)',
      amount: Math.abs(duties.amount),
      details: duties.details.map((d) => ({ name: d.name, amount: -d.amount })),
    });
  }

  const totalLiabilities = round2(liabilities.reduce((s, l) => s + l.amount, 0));
  const totalAssets = round2(assets.reduce((s, a) => s + a.amount, 0));
  const openingDiff = round2(totalAssets - totalLiabilities);

  return {
    liabilities: liabilities.filter((l) => l.amount !== 0 || l.details.length > 0),
    assets: assets.filter((a) => a.amount !== 0 || a.details.length > 0),
    totalLiabilities,
    totalAssets,
    openingDiff,
  };
}

export interface HSNRow {
  hsnCode: string;
  qty: number;
  taxableValue: number;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
}

export interface GSTSummary {
  b2bInvoices: Voucher[];
  b2cInvoices: Voucher[];
  creditNotes: Voucher[];
  hsnSummary: HSNRow[];
  outwardTaxable: number;
  outwardCgst: number;
  outwardSgst: number;
  outwardIgst: number;
  itcTaxable: number;
  itcCgst: number;
  itcSgst: number;
  itcIgst: number;
  netCgstPayable: number;
  netSgstPayable: number;
  netIgstPayable: number;
  totalNetPayable: number;
}

export function computeGSTSummary(vouchers: Voucher[]): GSTSummary {
  const posted = vouchers.filter((v) => v.status === 'posted');
  const sales = posted.filter((v) => v.voucherType === 'Sales');
  const salesReturns = posted.filter((v) => v.voucherType === 'SalesReturn');
  const purchases = posted.filter((v) => v.voucherType === 'Purchase');
  const purchaseReturns = posted.filter((v) => v.voucherType === 'PurchaseReturn');

  const b2bInvoices = sales.filter((v) => v.partyGstin.trim().length === 15);
  const b2cInvoices = sales.filter((v) => v.partyGstin.trim().length !== 15);

  const hsnMap = new Map<string, HSNRow>();
  for (const v of sales) {
    for (const item of v.items) {
      const code = item.hsnCode || 'UNSPECIFIED';
      const cur = hsnMap.get(code) || {
        hsnCode: code,
        qty: 0,
        taxableValue: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
        totalTax: 0,
      };
      cur.qty = round2(cur.qty + item.qty);
      cur.taxableValue = round2(cur.taxableValue + item.taxableAmount);
      cur.cgst = round2(cur.cgst + item.cgstAmount);
      cur.sgst = round2(cur.sgst + item.sgstAmount);
      cur.igst = round2(cur.igst + item.igstAmount);
      cur.totalTax = round2(cur.cgst + cur.sgst + cur.igst);
      hsnMap.set(code, cur);
    }
  }

  const sumField = (list: Voucher[], key: 'subTotal' | 'cgstTotal' | 'sgstTotal' | 'igstTotal') =>
    round2(list.reduce((s, v) => s + (v[key] || 0), 0));

  const outwardTaxable = round2(sumField(sales, 'subTotal') - sumField(salesReturns, 'subTotal'));
  const outwardCgst = round2(sumField(sales, 'cgstTotal') - sumField(salesReturns, 'cgstTotal'));
  const outwardSgst = round2(sumField(sales, 'sgstTotal') - sumField(salesReturns, 'sgstTotal'));
  const outwardIgst = round2(sumField(sales, 'igstTotal') - sumField(salesReturns, 'igstTotal'));

  const itcTaxable = round2(sumField(purchases, 'subTotal') - sumField(purchaseReturns, 'subTotal'));
  const itcCgst = round2(sumField(purchases, 'cgstTotal') - sumField(purchaseReturns, 'cgstTotal'));
  const itcSgst = round2(sumField(purchases, 'sgstTotal') - sumField(purchaseReturns, 'sgstTotal'));
  const itcIgst = round2(sumField(purchases, 'igstTotal') - sumField(purchaseReturns, 'igstTotal'));

  const netCgstPayable = round2(outwardCgst - itcCgst);
  const netSgstPayable = round2(outwardSgst - itcSgst);
  const netIgstPayable = round2(outwardIgst - itcIgst);
  const totalNetPayable = round2(netCgstPayable + netSgstPayable + netIgstPayable);

  return {
    b2bInvoices,
    b2cInvoices,
    creditNotes: salesReturns,
    hsnSummary: Array.from(hsnMap.values()).sort((a, b) => a.hsnCode.localeCompare(b.hsnCode)),
    outwardTaxable,
    outwardCgst,
    outwardSgst,
    outwardIgst,
    itcTaxable,
    itcCgst,
    itcSgst,
    itcIgst,
    netCgstPayable,
    netSgstPayable,
    netIgstPayable,
    totalNetPayable,
  };
}
