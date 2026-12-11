import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Database,
  FileText,
  Landmark,
  Package,
  Printer,
  TrendingUp,
} from 'lucide-react';
import {
  Account,
  ActiveScreen,
  Company,
  Item,
  Voucher,
} from '../../types/accounting';
import {
  computeGSTSummary,
  computeLedgerBalances,
  computeStockSummary,
  computeTradingAndPL,
} from '../../utils/accountingEngine';
import { formatDisplayDate, formatINR, round2 } from '../../utils/indianAccounting';
import { seedDemoCompanyData } from '../../services/accountingService';

interface Props {
  uid: string;
  company: Company;
  accounts: Account[];
  items: Item[];
  vouchers: Voucher[];
  onNavigate: (screen: ActiveScreen) => void;
  onOpenLedger: (accountId: string) => void;
  onPrintVoucher: (voucher: Voucher) => void;
  onRefreshAll: () => Promise<void>;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

export const DashboardSummary: React.FC<Props> = ({
  uid,
  company,
  accounts,
  items,
  vouchers,
  onNavigate,
  onOpenLedger,
  onPrintVoucher,
  onRefreshAll,
  notify,
}) => {
  const [seeding, setSeeding] = useState(false);

  const metrics = useMemo(() => {
    const balances = computeLedgerBalances(accounts, vouchers);
    const stock = computeStockSummary(items, vouchers);
    const pl = computeTradingAndPL(accounts, items, vouchers);
    const gst = computeGSTSummary(vouchers);

    const sumGroup = (group: string) =>
      round2(
        balances
          .filter((b) => b.account.group === group)
          .reduce((s, b) => s + b.netBalance, 0)
      );

    const cashBank = round2(sumGroup('Cash-in-Hand') + sumGroup('Bank Accounts'));
    const receivables = round2(Math.max(0, sumGroup('Sundry Debtors')));
    const payables = round2(Math.max(0, -sumGroup('Sundry Creditors')));
    const stockValue = round2(stock.reduce((s, r) => s + r.closingValue, 0));

    const topDebtors = balances
      .filter((b) => b.account.group === 'Sundry Debtors' && b.netBalance > 0)
      .sort((a, b) => b.netBalance - a.netBalance)
      .slice(0, 5);

    const lowStock = stock.filter((s) => s.isLowStock).slice(0, 5);

    return {
      cashBank,
      receivables,
      payables,
      stockValue,
      pl,
      gst,
      topDebtors,
      lowStock,
    };
  }, [accounts, items, vouchers]);

  const handleLoadDemo = async () => {
    setSeeding(true);
    try {
      await seedDemoCompanyData(uid, company);
      await onRefreshAll();
      notify('Sample Indian GST parties, items, and vouchers loaded.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to seed data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const recentVouchers = vouchers.slice(0, 8);

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      {/* Workspace Banner */}
      <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold text-slate-900">
            {company.name} — Financial Overview
          </h2>
          <p className="text-xs text-slate-600">
            FY {company.financialYear} · GSTIN: {company.gstin || 'Unregistered'} · State:{' '}
            {company.state} ({company.stateCode})
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!company.seededDemo && vouchers.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={handleLoadDemo}
              className="px-3 py-1.5 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Loading Sample Data...' : 'Load Sample GST Data'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('voucher-sales')}
            className="px-3 py-1.5 text-xs font-semibold bg-[#1B3A6B] hover:bg-[#142D54] text-white cursor-pointer whitespace-nowrap"
          >
            + New Sales Invoice (F8)
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-5">
        {/* 4-Column Financial KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-300 divide-y sm:divide-y-0 sm:divide-x divide-slate-300 bg-[#FAFBFD]">
          <button
            type="button"
            onClick={() => onNavigate('report-trial-balance')}
            className="p-4 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Cash &amp; Bank Balance</span>
              <Landmark className="w-4 h-4 text-[#1B3A6B]" />
            </div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
              {formatINR(metrics.cashBank, company.currencySymbol)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Liquid funds across Cash &amp; Banks</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('report-outstanding')}
            className="p-4 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Total Receivables (Debtors)</span>
              <ArrowDownLeft className="w-4 h-4 text-emerald-700" />
            </div>
            <div className="font-mono text-xl font-bold text-emerald-700 mt-1.5 tabular-nums">
              {formatINR(metrics.receivables, company.currencySymbol)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Pending collection from customers</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('report-outstanding')}
            className="p-4 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Total Payables (Creditors)</span>
              <ArrowUpRight className="w-4 h-4 text-amber-700" />
            </div>
            <div className="font-mono text-xl font-bold text-amber-700 mt-1.5 tabular-nums">
              {formatINR(metrics.payables, company.currencySymbol)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">Outstanding dues to suppliers</div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('report-stock')}
            className="p-4 text-left hover:bg-blue-50/40 transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Closing Stock Value</span>
              <Package className="w-4 h-4 text-[#1B3A6B]" />
            </div>
            <div className="font-mono text-xl font-bold text-slate-900 mt-1.5 tabular-nums">
              {formatINR(metrics.stockValue, company.currencySymbol)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              {items.length} inventory item(s) tracked
            </div>
          </button>
        </div>

        {/* Performance Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div className="p-3 border border-slate-200 bg-white">
            <div className="text-slate-500">Total Sales (Net)</div>
            <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
              {formatINR(metrics.pl.sales, company.currencySymbol)}
            </div>
          </div>
          <div className="p-3 border border-slate-200 bg-white">
            <div className="text-slate-500">Total Purchases (Net)</div>
            <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
              {formatINR(metrics.pl.purchases, company.currencySymbol)}
            </div>
          </div>
          <div className="p-3 border border-slate-200 bg-white">
            <div className="text-slate-500 flex items-center justify-between">
              <span>Estimated Net Profit</span>
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
            </div>
            <div
              className={`font-mono text-base font-bold mt-0.5 ${
                metrics.pl.netProfit >= metrics.pl.netLoss
                  ? 'text-emerald-700'
                  : 'text-red-700'
              }`}
            >
              {metrics.pl.netLoss > 0
                ? `-${formatINR(metrics.pl.netLoss, company.currencySymbol)}`
                : formatINR(metrics.pl.netProfit, company.currencySymbol)}
            </div>
          </div>
          <div className="p-3 border border-slate-200 bg-white">
            <div className="text-slate-500">Net GST Position</div>
            <div className="font-mono text-base font-bold text-[#1B3A6B] mt-0.5">
              {formatINR(Math.abs(metrics.gst.totalNetPayable), company.currencySymbol)}{' '}
              <span className="text-[11px] font-sans font-normal text-slate-500">
                {metrics.gst.totalNetPayable >= 0 ? 'Payable' : 'ITC Credit'}
              </span>
            </div>
          </div>
        </div>

        {/* Main 2-Column Data Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Recent Day Book Vouchers */}
          <div className="lg:col-span-8 border border-slate-300 flex flex-col">
            <div className="px-3 py-2 bg-[#F1F5F9] border-b border-slate-300 flex items-center justify-between">
              <span className="font-display text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-[#1B3A6B]" />
                Recent Vouchers (Day Book)
              </span>
              <button
                type="button"
                onClick={() => onNavigate('report-daybook')}
                className="text-xs text-[#1B3A6B] hover:underline font-semibold cursor-pointer"
              >
                Open Full Day Book
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#E8EEF5] border-b border-slate-200 text-slate-700 font-semibold">
                    <th className="py-1.5 px-3">Date</th>
                    <th className="py-1.5 px-3">Type</th>
                    <th className="py-1.5 px-3">Voucher No.</th>
                    <th className="py-1.5 px-3">Party / Particulars</th>
                    <th className="py-1.5 px-3 text-right">Amount</th>
                    <th className="py-1.5 px-3 text-right">Print</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {recentVouchers.map((v) => (
                    <tr
                      key={v.id}
                      className={
                        v.status === 'cancelled'
                          ? 'text-slate-400 line-through bg-red-50/30'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-1.5 px-3 font-mono">{formatDisplayDate(v.date)}</td>
                      <td className="py-1.5 px-3 font-medium text-slate-700">{v.voucherType}</td>
                      <td className="py-1.5 px-3 font-mono font-semibold text-slate-900">
                        {v.voucherNo}
                      </td>
                      <td className="py-1.5 px-3 text-slate-700 truncate max-w-[200px]">
                        {v.partyName || v.entries[0]?.accountName}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {formatINR(v.grandTotal, company.currencySymbol)}
                      </td>
                      <td className="py-1.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => onPrintVoucher(v)}
                          title="Print Voucher"
                          className="p-1 text-[#1B3A6B] hover:bg-blue-50 cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {recentVouchers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        No vouchers recorded yet. Use F8 (Sales) or load sample GST data to explore.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Right: Top Receivables & Low Stock */}
          <div className="lg:col-span-4 space-y-4">
            <div className="border border-slate-300">
              <div className="px-3 py-2 bg-[#F1F5F9] border-b border-slate-300 flex items-center justify-between">
                <span className="font-display text-xs font-bold text-slate-900">
                  Top Customer Receivables
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('report-outstanding')}
                  className="text-[11px] text-[#1B3A6B] hover:underline cursor-pointer"
                >
                  View All
                </button>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {metrics.topDebtors.map((d) => (
                  <button
                    key={d.account.id}
                    type="button"
                    onClick={() => onOpenLedger(d.account.id)}
                    className="w-full px-3 py-2 flex items-center justify-between hover:bg-slate-50 text-left cursor-pointer"
                  >
                    <span className="font-medium text-slate-800 truncate pr-2">
                      {d.account.name}
                    </span>
                    <span className="font-mono font-semibold text-emerald-700 shrink-0">
                      {formatINR(d.closingAmount, company.currencySymbol)}
                    </span>
                  </button>
                ))}
                {metrics.topDebtors.length === 0 && (
                  <div className="p-4 text-center text-slate-500">No pending receivables.</div>
                )}
              </div>
            </div>

            <div className="border border-slate-300">
              <div className="px-3 py-2 bg-[#F1F5F9] border-b border-slate-300 flex items-center justify-between">
                <span className="font-display text-xs font-bold text-slate-900">
                  Reorder / Low Stock Watch
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('report-stock')}
                  className="text-[11px] text-[#1B3A6B] hover:underline cursor-pointer"
                >
                  Stock Status
                </button>
              </div>
              <div className="divide-y divide-slate-200 text-xs">
                {metrics.lowStock.map((s) => (
                  <div
                    key={s.item.id}
                    className="px-3 py-2 flex items-center justify-between"
                  >
                    <div>
                      <div className="font-medium text-slate-800">{s.item.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Min level: {s.item.minStockLevel} {s.item.unit}
                      </div>
                    </div>
                    <span className="font-mono font-bold text-red-700">
                      {s.closingQty} {s.item.unit}
                    </span>
                  </div>
                ))}
                {metrics.lowStock.length === 0 && (
                  <div className="p-4 text-center text-slate-500">
                    All inventory items are above minimum reorder level.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
