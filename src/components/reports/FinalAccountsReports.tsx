import React, { useMemo, useState } from 'react';
import { Download, Printer, Scale } from 'lucide-react';
import { Account, Company, Item, Voucher } from '../../types/accounting';
import {
  computeBalanceSheet,
  computeLedgerBalances,
  computeTradingAndPL,
} from '../../utils/accountingEngine';
import { exportToCsv, formatINR, round2 } from '../../utils/indianAccounting';

/* ============================================================================
 * 1. TRIAL BALANCE
 * ========================================================================== */
interface TrialBalanceProps {
  company: Company;
  accounts: Account[];
  vouchers: Voucher[];
  onOpenLedger: (accountId: string) => void;
}

export const TrialBalanceReport: React.FC<TrialBalanceProps> = ({
  company,
  accounts,
  vouchers,
  onOpenLedger,
}) => {
  const [hideZero, setHideZero] = useState(true);

  const { rows, totalOpDr, totalOpCr, totalDr, totalCr, totalClDr, totalClCr } = useMemo(() => {
    const all = computeLedgerBalances(accounts, vouchers);
    const list = hideZero
      ? all.filter(
          (r) => r.openingDr > 0 || r.openingCr > 0 || r.periodDr > 0 || r.periodCr > 0
        )
      : all;
    return {
      rows: list,
      totalOpDr: round2(list.reduce((s, r) => s + r.openingDr, 0)),
      totalOpCr: round2(list.reduce((s, r) => s + r.openingCr, 0)),
      totalDr: round2(list.reduce((s, r) => s + r.periodDr, 0)),
      totalCr: round2(list.reduce((s, r) => s + r.periodCr, 0)),
      totalClDr: round2(list.reduce((s, r) => s + r.closingDr, 0)),
      totalClCr: round2(list.reduce((s, r) => s + r.closingCr, 0)),
    };
  }, [accounts, vouchers, hideZero]);

  const diff = round2(totalClDr - totalClCr);

  const handleExport = () => {
    exportToCsv(
      `trial_balance_${company.financialYear}.csv`,
      ['Account', 'Group', 'Opening Dr', 'Opening Cr', 'Period Dr', 'Period Cr', 'Closing Dr', 'Closing Cr'],
      rows.map((r) => [
        r.account.name,
        r.account.group,
        r.openingDr,
        r.openingCr,
        r.periodDr,
        r.periodCr,
        r.closingDr,
        r.closingCr,
      ])
    );
  };

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Scale className="w-4 h-4 text-[#16325C]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Trial Balance — Alphabetical (Opening, Transactions &amp; Closing)
          </h2>
        </div>
        <div className="flex items-center gap-2.5 text-xs">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-700">
            <input
              type="checkbox"
              checked={hideZero}
              onChange={(e) => setHideZero(e.target.checked)}
            />
            <span>Hide zero-activity ledgers</span>
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print A4
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-2.5 py-1 bg-[#16325C] text-white hover:bg-[#102647] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold">TRIAL BALANCE — F.Y. {company.financialYear}</div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
            <tr>
              <th className="py-2 px-3">Account Name</th>
              <th className="py-2 px-3">Group</th>
              <th className="py-2 px-3 text-right">Opening Dr</th>
              <th className="py-2 px-3 text-right">Opening Cr</th>
              <th className="py-2 px-3 text-right">Debit</th>
              <th className="py-2 px-3 text-right">Credit</th>
              <th className="py-2 px-3 text-right">Closing Dr</th>
              <th className="py-2 px-3 text-right">Closing Cr</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((r) => (
              <tr key={r.account.id} className="hover:bg-slate-50">
                <td className="py-2 px-3">
                  <button
                    type="button"
                    onClick={() => onOpenLedger(r.account.id)}
                    className="font-semibold text-[#1B3A6B] hover:underline cursor-pointer"
                  >
                    {r.account.name}
                  </button>
                </td>
                <td className="py-2 px-3 text-slate-600">{r.account.group}</td>
                <td className="py-2 px-3 text-right font-mono text-slate-600">
                  {r.openingDr > 0 ? formatINR(r.openingDr, '') : ''}
                </td>
                <td className="py-2 px-3 text-right font-mono text-slate-600">
                  {r.openingCr > 0 ? formatINR(r.openingCr, '') : ''}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {r.periodDr > 0 ? formatINR(r.periodDr, '') : ''}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {r.periodCr > 0 ? formatINR(r.periodCr, '') : ''}
                </td>
                <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                  {r.closingDr > 0 ? formatINR(r.closingDr, '') : ''}
                </td>
                <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                  {r.closingCr > 0 ? formatINR(r.closingCr, '') : ''}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-[#F8FAFC] border-t-2 border-slate-400 font-mono font-bold text-slate-900">
              <td colSpan={2} className="py-2.5 px-3 font-sans">
                Grand Total{' '}
                {Math.abs(diff) < 0.05 ? (
                  <span className="ml-2 text-emerald-700 font-semibold">· Tallied</span>
                ) : (
                  <span className="ml-2 text-amber-700 font-semibold">
                    · Opening Diff: {formatINR(Math.abs(diff), company.currencySymbol)}
                  </span>
                )}
              </td>
              <td className="py-2.5 px-3 text-right">{formatINR(totalOpDr, '')}</td>
              <td className="py-2.5 px-3 text-right">{formatINR(totalOpCr, '')}</td>
              <td className="py-2.5 px-3 text-right">{formatINR(totalDr, '')}</td>
              <td className="py-2.5 px-3 text-right">{formatINR(totalCr, '')}</td>
              <td className="py-2.5 px-3 text-right text-[#1B3A6B]">
                {formatINR(totalClDr, company.currencySymbol)}
              </td>
              <td className="py-2.5 px-3 text-right text-[#1B3A6B]">
                {formatINR(totalClCr, company.currencySymbol)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. TRADING & PROFIT & LOSS A/C (CLASSIC BUSY T-FORMAT)
 * ========================================================================== */
interface FinalAccountsProps {
  company: Company;
  accounts: Account[];
  items: Item[];
  vouchers: Voucher[];
}

export const TradingPLReport: React.FC<FinalAccountsProps> = ({
  company,
  accounts,
  items,
  vouchers,
}) => {
  const pl = useMemo(
    () => computeTradingAndPL(accounts, items, vouchers),
    [accounts, items, vouchers]
  );

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Trading &amp; Profit &amp; Loss Account — FY {company.financialYear}
          </h2>
          <p className="text-[11px] text-slate-600">
            Period: {company.fyStartDate} to {company.fyEndDate}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print A4
        </button>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold">
          TRADING &amp; PROFIT &amp; LOSS ACCOUNT (F.Y. {company.financialYear})
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto p-4 space-y-6">
        {/* Part 1: Trading Account */}
        <div className="border border-slate-300">
          <div className="px-3 py-2 bg-[#E8EEF5] border-b border-slate-300 font-display text-xs font-bold text-slate-900">
            Trading Account
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
            {/* Debit Side */}
            <div className="flex flex-col justify-between">
              <div className="divide-y divide-slate-200">
                <div className="px-3 py-1.5 bg-slate-50 font-semibold text-slate-600 flex justify-between">
                  <span>Particulars (Dr.)</span>
                  <span>Amount ({company.currencySymbol})</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span>To Opening Stock</span>
                  <span className="font-mono">{formatINR(pl.openingStock, '')}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span>To Purchase Accounts</span>
                  <span className="font-mono">{formatINR(pl.purchases, '')}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span>To Direct Expenses</span>
                  <span className="font-mono">{formatINR(pl.directExpenses, '')}</span>
                </div>
                {pl.directExpenseRows.map((row) => (
                  <div key={row.name} className="px-6 py-1.5 flex justify-between text-slate-600">
                    <span>· {row.name}</span>
                    <span className="font-mono">{formatINR(row.amount, '')}</span>
                  </div>
                ))}
                {pl.grossProfit > 0 && (
                  <div className="px-3 py-2 flex justify-between font-bold text-emerald-700 bg-emerald-50/40">
                    <span>To Gross Profit c/o</span>
                    <span className="font-mono">{formatINR(pl.grossProfit, '')}</span>
                  </div>
                )}
              </div>
              <div className="px-3 py-2 bg-[#F8FAFC] border-t border-slate-300 font-mono font-bold flex justify-between">
                <span className="font-sans">Total</span>
                <span>{formatINR(pl.tradingTotal, company.currencySymbol)}</span>
              </div>
            </div>

            {/* Credit Side */}
            <div className="flex flex-col justify-between">
              <div className="divide-y divide-slate-200">
                <div className="px-3 py-1.5 bg-slate-50 font-semibold text-slate-600 flex justify-between">
                  <span>Particulars (Cr.)</span>
                  <span>Amount ({company.currencySymbol})</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span>By Sales Accounts</span>
                  <span className="font-mono">{formatINR(pl.sales, '')}</span>
                </div>
                {pl.directIncomes > 0 && (
                  <div className="px-3 py-2 flex justify-between">
                    <span>By Direct Incomes</span>
                    <span className="font-mono">{formatINR(pl.directIncomes, '')}</span>
                  </div>
                )}
                <div className="px-3 py-2 flex justify-between">
                  <span>By Closing Stock</span>
                  <span className="font-mono">{formatINR(pl.closingStock, '')}</span>
                </div>
                {pl.grossLoss > 0 && (
                  <div className="px-3 py-2 flex justify-between font-bold text-red-700 bg-red-50/40">
                    <span>By Gross Loss c/o</span>
                    <span className="font-mono">{formatINR(pl.grossLoss, '')}</span>
                  </div>
                )}
              </div>
              <div className="px-3 py-2 bg-[#F8FAFC] border-t border-slate-300 font-mono font-bold flex justify-between">
                <span className="font-sans">Total</span>
                <span>{formatINR(pl.tradingTotal, company.currencySymbol)}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Part 2: Profit & Loss Account */}
        <div className="border border-slate-300">
          <div className="px-3 py-2 bg-[#E8EEF5] border-b border-slate-300 font-display text-xs font-bold text-slate-900">
            Profit &amp; Loss Account
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
            {/* Debit */}
            <div className="flex flex-col justify-between">
              <div className="divide-y divide-slate-200">
                <div className="px-3 py-1.5 bg-slate-50 font-semibold text-slate-600 flex justify-between">
                  <span>Expenses (Dr.)</span>
                  <span>Amount ({company.currencySymbol})</span>
                </div>
                {pl.grossLoss > 0 && (
                  <div className="px-3 py-2 flex justify-between font-semibold text-red-700">
                    <span>To Gross Loss b/f</span>
                    <span className="font-mono">{formatINR(pl.grossLoss, '')}</span>
                  </div>
                )}
                <div className="px-3 py-2 flex justify-between">
                  <span>To Indirect Expenses</span>
                  <span className="font-mono">{formatINR(pl.indirectExpenses, '')}</span>
                </div>
                {pl.indirectExpenseRows.map((row) => (
                  <div key={row.name} className="px-6 py-1.5 flex justify-between text-slate-600">
                    <span>· {row.name}</span>
                    <span className="font-mono">{formatINR(row.amount, '')}</span>
                  </div>
                ))}
                {pl.netProfit > 0 && (
                  <div className="px-3 py-2.5 flex justify-between font-bold text-emerald-700 bg-emerald-50/50">
                    <span>To Net Profit (Transferred to Capital A/c)</span>
                    <span className="font-mono">{formatINR(pl.netProfit, '')}</span>
                  </div>
                )}
              </div>
              <div className="px-3 py-2 bg-[#F8FAFC] border-t border-slate-300 font-mono font-bold flex justify-between">
                <span className="font-sans">Total</span>
                <span>{formatINR(pl.plTotal, company.currencySymbol)}</span>
              </div>
            </div>

            {/* Credit */}
            <div className="flex flex-col justify-between">
              <div className="divide-y divide-slate-200">
                <div className="px-3 py-1.5 bg-slate-50 font-semibold text-slate-600 flex justify-between">
                  <span>Incomes (Cr.)</span>
                  <span>Amount ({company.currencySymbol})</span>
                </div>
                {pl.grossProfit > 0 && (
                  <div className="px-3 py-2 flex justify-between font-semibold text-emerald-700">
                    <span>By Gross Profit b/f</span>
                    <span className="font-mono">{formatINR(pl.grossProfit, '')}</span>
                  </div>
                )}
                <div className="px-3 py-2 flex justify-between">
                  <span>By Indirect Incomes</span>
                  <span className="font-mono">{formatINR(pl.indirectIncomes, '')}</span>
                </div>
                {pl.indirectIncomeRows.map((row) => (
                  <div key={row.name} className="px-6 py-1.5 flex justify-between text-slate-600">
                    <span>· {row.name}</span>
                    <span className="font-mono">{formatINR(row.amount, '')}</span>
                  </div>
                ))}
                {pl.netLoss > 0 && (
                  <div className="px-3 py-2.5 flex justify-between font-bold text-red-700 bg-red-50/50">
                    <span>By Net Loss (Transferred to Capital A/c)</span>
                    <span className="font-mono">{formatINR(pl.netLoss, '')}</span>
                  </div>
                )}
              </div>
              <div className="px-3 py-2 bg-[#F8FAFC] border-t border-slate-300 font-mono font-bold flex justify-between">
                <span className="font-sans">Total</span>
                <span>{formatINR(pl.plTotal, company.currencySymbol)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. BALANCE SHEET (CLASSIC BUSY T-FORMAT)
 * ========================================================================== */
export const BalanceSheetReport: React.FC<FinalAccountsProps> = ({
  company,
  accounts,
  items,
  vouchers,
}) => {
  const bs = useMemo(
    () => computeBalanceSheet(accounts, items, vouchers),
    [accounts, items, vouchers]
  );

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex items-center justify-between">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            Balance Sheet — As at {company.fyEndDate}
          </h2>
          <p className="text-[11px] text-slate-600">
            {company.name} · FY {company.financialYear}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="px-3 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" /> Print A4
        </button>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold">
          BALANCE SHEET AS AT {company.fyEndDate} (F.Y. {company.financialYear})
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto p-4">
        <div className="border border-slate-300 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-300 text-xs">
          {/* Liabilities Side */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="px-3 py-2 bg-[#E8EEF5] border-b border-slate-300 font-bold text-slate-800 flex justify-between">
                <span>Liabilities</span>
                <span>Amount ({company.currencySymbol})</span>
              </div>
              <div className="divide-y divide-slate-200">
                {bs.liabilities.map((line) => (
                  <div key={line.label} className="px-3 py-2 space-y-1">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{line.label}</span>
                      <span className="font-mono">{formatINR(line.amount, '')}</span>
                    </div>
                    {line.details.map((d, idx) => (
                      <div
                        key={idx}
                        className="pl-3 flex justify-between text-[11px] text-slate-600"
                      >
                        <span>{d.name}</span>
                        <span className="font-mono">{formatINR(d.amount, '')}</span>
                      </div>
                    ))}
                  </div>
                ))}
                {bs.openingDiff > 0.05 && (
                  <div className="px-3 py-2 flex justify-between text-amber-700 font-semibold bg-amber-50/40">
                    <span>Difference in Opening Balances</span>
                    <span className="font-mono">{formatINR(bs.openingDiff, '')}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="px-3 py-2.5 bg-[#F8FAFC] border-t-2 border-slate-400 font-mono font-bold text-[#1B3A6B] flex justify-between">
              <span className="font-sans">Total Liabilities</span>
              <span>
                {formatINR(
                  bs.openingDiff > 0.05 ? bs.totalLiabilities + bs.openingDiff : bs.totalLiabilities,
                  company.currencySymbol
                )}
              </span>
            </div>
          </div>

          {/* Assets Side */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="px-3 py-2 bg-[#E8EEF5] border-b border-slate-300 font-bold text-slate-800 flex justify-between">
                <span>Assets</span>
                <span>Amount ({company.currencySymbol})</span>
              </div>
              <div className="divide-y divide-slate-200">
                {bs.assets.map((line) => (
                  <div key={line.label} className="px-3 py-2 space-y-1">
                    <div className="flex justify-between font-bold text-slate-900">
                      <span>{line.label}</span>
                      <span className="font-mono">{formatINR(line.amount, '')}</span>
                    </div>
                    {line.details.map((d, idx) => (
                      <div
                        key={idx}
                        className="pl-3 flex justify-between text-[11px] text-slate-600"
                      >
                        <span>{d.name}</span>
                        <span className="font-mono">{formatINR(d.amount, '')}</span>
                      </div>
                    ))}
                  </div>
                ))}
                {bs.openingDiff < -0.05 && (
                  <div className="px-3 py-2 flex justify-between text-amber-700 font-semibold bg-amber-50/40">
                    <span>Difference in Opening Balances</span>
                    <span className="font-mono">{formatINR(Math.abs(bs.openingDiff), '')}</span>
                  </div>
                )}
              </div>
            </div>
            <div className="px-3 py-2.5 bg-[#F8FAFC] border-t-2 border-slate-400 font-mono font-bold text-[#1B3A6B] flex justify-between">
              <span className="font-sans">Total Assets</span>
              <span>
                {formatINR(
                  bs.openingDiff < -0.05 ? bs.totalAssets + Math.abs(bs.openingDiff) : bs.totalAssets,
                  company.currencySymbol
                )}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
