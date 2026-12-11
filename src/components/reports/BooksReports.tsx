import React, { useEffect, useMemo, useState } from 'react';
import { Ban, BookOpen, Download, FileSpreadsheet, Printer, Search } from 'lucide-react';
import { Account, Company, Voucher, VoucherType } from '../../types/accounting';
import { cancelVoucher } from '../../services/accountingService';
import {
  computeLedgerBalances,
  computeLedgerStatement,
} from '../../utils/accountingEngine';
import {
  exportToCsv,
  formatDisplayDate,
  formatINR,
  round2,
} from '../../utils/indianAccounting';
import { SearchableLedgerSelect } from '../common/SearchableLedgerSelect';
import { LedgerPrintModal } from './LedgerPrintModal';

/* ============================================================================
 * 1. DAY BOOK REPORT
 * ========================================================================== */
interface DayBookProps {
  company: Company;
  vouchers: Voucher[];
  onPrintVoucher: (v: Voucher) => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

export const DayBookReport: React.FC<DayBookProps> = ({
  company,
  vouchers,
  onPrintVoucher,
  onRefresh,
  notify,
}) => {
  const [typeFilter, setTypeFilter] = useState<'ALL' | VoucherType>('ALL');
  const [fromDate, setFromDate] = useState(company.fyStartDate);
  const [toDate, setToDate] = useState(company.fyEndDate);
  const [search, setSearch] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (typeFilter !== 'ALL' && v.voucherType !== typeFilter) return false;
      if (fromDate && v.date < fromDate) return false;
      if (toDate && v.date > toDate) return false;
      if (!q) return true;
      return (
        v.voucherNo.toLowerCase().includes(q) ||
        v.partyName.toLowerCase().includes(q) ||
        v.narration.toLowerCase().includes(q)
      );
    });
  }, [vouchers, typeFilter, fromDate, toDate, search]);

  const totalAmount = useMemo(
    () =>
      round2(
        filtered
          .filter((v) => v.status === 'posted')
          .reduce((s, v) => s + v.grandTotal, 0)
      ),
    [filtered]
  );

  const handleCancel = async (v: Voucher) => {
    try {
      await cancelVoucher(company.id, v.id);
      await onRefresh();
      notify(`Voucher ${v.voucherNo} cancelled.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to cancel voucher.', 'error');
    }
  };

  const handleExport = () => {
    exportToCsv(
      `daybook_${company.financialYear}.csv`,
      ['Date', 'Voucher Type', 'Voucher No', 'Party', 'Status', 'Taxable', 'GST', 'Grand Total', 'Narration'],
      filtered.map((v) => [
        v.date,
        v.voucherType,
        v.voucherNo,
        v.partyName,
        v.status,
        v.subTotal,
        round2(v.cgstTotal + v.sgstTotal + v.igstTotal),
        v.grandTotal,
        v.narration,
      ])
    );
  };

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileSpreadsheet className="w-4 h-4 text-[#16325C]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Day Book — All Vouchers Register
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search voucher / party..."
              className="busy-input pl-7 pr-2 py-1 bg-white border border-slate-300 w-44"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as 'ALL' | VoucherType)}
            className="busy-input px-2 py-1 bg-white border border-slate-300"
          >
            <option value="ALL">All Types</option>
            <option value="Sales">Sales</option>
            <option value="Purchase">Purchase</option>
            <option value="Payment">Payment</option>
            <option value="Receipt">Receipt</option>
            <option value="Contra">Contra</option>
            <option value="Journal">Journal</option>
            <option value="SalesReturn">Sales Return</option>
            <option value="PurchaseReturn">Purchase Return</option>
          </select>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="busy-input px-2 py-1 bg-white border border-slate-300 font-mono"
          />
          <span className="text-slate-500">to</span>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="busy-input px-2 py-1 bg-white border border-slate-300 font-mono"
          />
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

      {/* Print-only A4 Header */}
      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold">
          DAY BOOK REGISTER ({formatDisplayDate(fromDate)} to {formatDisplayDate(toDate)})
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#DDE6F0] border-b border-slate-300 text-slate-800 font-semibold">
            <tr>
              <th className="py-2 px-3 border-r border-slate-200">Date</th>
              <th className="py-2 px-3 border-r border-slate-200">Voucher Type</th>
              <th className="py-2 px-3 border-r border-slate-200">Voucher No.</th>
              <th className="py-2 px-3 border-r border-slate-200">Party / Account</th>
              <th className="py-2 px-3 border-r border-slate-200">Status</th>
              <th className="py-2 px-3 text-right">Amount ({company.currencySymbol})</th>
              <th className="no-print py-2 px-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {filtered.map((v) => {
              const isCancelled = v.status === 'cancelled';
              return (
                <tr
                  key={v.id}
                  className={isCancelled ? 'bg-red-50/40 text-slate-400' : 'hover:bg-[#FFFBEB]'}
                >
                  <td className="py-2 px-3 border-r border-slate-100 font-mono">{formatDisplayDate(v.date)}</td>
                  <td className="py-2 px-3 border-r border-slate-100 font-medium">{v.voucherType}</td>
                  <td className="py-2 px-3 border-r border-slate-100 font-mono font-semibold text-slate-900">
                    {v.voucherNo}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">
                    <div className="font-medium text-slate-800">
                      {v.partyName || v.entries[0]?.accountName}
                    </div>
                    {v.narration && (
                      <div className="text-[11px] text-slate-500 truncate max-w-md">
                        {v.narration}
                      </div>
                    )}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">
                    <span className={isCancelled ? 'text-red-700 font-semibold' : 'text-emerald-700'}>
                      {isCancelled ? 'Cancelled' : 'Posted'}
                    </span>
                  </td>
                  <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                    {formatINR(v.grandTotal, company.currencySymbol)}
                  </td>
                  <td className="no-print py-2 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPrintVoucher(v)}
                        title="Print A4 Voucher"
                        className="p-1 text-[#16325C] hover:bg-blue-50 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {!isCancelled && (
                        <button
                          type="button"
                          onClick={() => handleCancel(v)}
                          title="Cancel Voucher"
                          className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  No vouchers match the selected filters.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#F8FAFC] border-t-2 border-slate-400 font-bold text-slate-900">
              <td colSpan={5} className="py-2 px-3">
                Total Posted ({filtered.filter((v) => v.status === 'posted').length} vouchers)
              </td>
              <td className="py-2 px-3 text-right font-mono">
                {formatINR(totalAmount, company.currencySymbol)}
              </td>
              <td className="no-print"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. ACCOUNT LEDGER STATEMENT REPORT (F10) WITH INSTANT LEDGER & TXN SEARCH + A4 PRINT
 * ========================================================================== */
interface LedgerProps {
  company: Company;
  accounts: Account[];
  vouchers: Voucher[];
  initialAccountId: string | null;
  onPrintVoucher: (v: Voucher) => void;
}

export const LedgerStatementReport: React.FC<LedgerProps> = ({
  company,
  accounts,
  vouchers,
  initialAccountId,
  onPrintVoucher,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    initialAccountId || accounts[0]?.id || ''
  );
  const [fromDate, setFromDate] = useState(company.fyStartDate);
  const [toDate, setToDate] = useState(company.fyEndDate);
  const [txnSearch, setTxnSearch] = useState('');
  const [showPrintModal, setShowPrintModal] = useState(false);

  useEffect(() => {
    if (initialAccountId) {
      setSelectedId(initialAccountId);
    } else if (!selectedId && accounts.length > 0) {
      setSelectedId(accounts[0].id);
    }
  }, [initialAccountId, accounts, selectedId]);

  const balancesMap = useMemo(() => {
    const all = computeLedgerBalances(accounts, vouchers);
    return new Map(all.map((b) => [b.account.id, b]));
  }, [accounts, vouchers]);

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedId) || null,
    [accounts, selectedId]
  );

  const rawStatement = useMemo(() => {
    if (!selectedAccount) return null;
    return computeLedgerStatement(selectedAccount, vouchers, fromDate, toDate);
  }, [selectedAccount, vouchers, fromDate, toDate]);

  // Filter rows inside the selected ledger by bill no, narration, particulars, date, or amount
  const statement = useMemo(() => {
    if (!rawStatement) return null;
    const q = txnSearch.trim().toLowerCase();
    if (!q) return rawStatement;
    const filteredRows = rawStatement.rows.filter(
      (r) =>
        r.voucherNo.toLowerCase().includes(q) ||
        r.voucherType.toLowerCase().includes(q) ||
        r.particulars.toLowerCase().includes(q) ||
        r.narration.toLowerCase().includes(q) ||
        formatDisplayDate(r.date).includes(q) ||
        String(r.debit).includes(q) ||
        String(r.credit).includes(q)
    );
    const totalDebit = round2(filteredRows.reduce((s, r) => s + r.debit, 0));
    const totalCredit = round2(filteredRows.reduce((s, r) => s + r.credit, 0));
    return {
      ...rawStatement,
      rows: filteredRows,
      totalDebit,
      totalCredit,
    };
  }, [rawStatement, txnSearch]);

  const handleExport = () => {
    if (!selectedAccount || !statement) return;
    exportToCsv(
      `ledger_${selectedAccount.name.replace(/\s+/g, '_')}.csv`,
      ['Date', 'Voucher Type', 'Voucher No', 'Particulars', 'Narration', 'Debit', 'Credit', 'Balance', 'Dr/Cr'],
      [
        ['', 'Opening Balance', '', '', '', '', '', statement.openingBalance, statement.openingType],
        ...statement.rows.map((r) => [
          r.date,
          r.voucherType,
          r.voucherNo,
          r.particulars,
          r.narration,
          r.debit,
          r.credit,
          r.runningBalance,
          r.runningType,
        ]),
      ]
    );
  };

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      {/* BUSY Ledger Header & Search Controls */}
      <div className="px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#16325C]" />
            <h2 className="font-display text-sm font-bold text-slate-900">
              Account Ledger Statement (F10)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="busy-input px-2 py-1 bg-white border border-slate-300 font-mono"
            />
            <span className="text-slate-600">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="busy-input px-2 py-1 bg-white border border-slate-300 font-mono"
            />
            <button
              type="button"
              disabled={!selectedAccount || !statement}
              onClick={() => setShowPrintModal(true)}
              className="px-3 py-1 bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-slate-950 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" /> Print A4 Ledger
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="px-2.5 py-1 bg-[#16325C] text-white hover:bg-[#102647] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
          </div>
        </div>

        {/* Searchable Ledger Picker + In-Ledger Transaction Search */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
          <div className="md:col-span-7 flex items-center gap-2">
            <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
              Search Account:
            </span>
            <SearchableLedgerSelect
              accounts={accounts}
              balancesMap={balancesMap}
              value={selectedId}
              onChange={(id) => {
                setSelectedId(id);
                setTxnSearch('');
              }}
              currencySymbol={company.currencySymbol}
              placeholder="Type party name, alias, group, phone or GSTIN..."
              compact
              className="flex-1"
            />
          </div>
          <div className="md:col-span-5 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
            <input
              type="text"
              value={txnSearch}
              onChange={(e) => setTxnSearch(e.target.value)}
              placeholder="Filter entries by bill no, narration, amount..."
              className="busy-input w-full pl-8 pr-3 py-1 bg-white border border-slate-300 text-xs"
            />
          </div>
        </div>
      </div>

      {selectedAccount && statement ? (
        <div className="flex-1 overflow-auto flex flex-col">
          <div className="px-4 py-2 bg-[#FFFBEB] border-b border-amber-200/80 flex flex-wrap items-center justify-between text-xs">
            <div>
              <span className="font-bold text-slate-900">{selectedAccount.name}</span>
              <span className="text-slate-600">
                {' '}
                · {selectedAccount.group}
                {selectedAccount.gstin ? ` · GSTIN: ${selectedAccount.gstin}` : ''}
                {selectedAccount.phone ? ` · Ph: ${selectedAccount.phone}` : ''}
              </span>
            </div>
            <div className="font-mono font-bold text-[#16325C]">
              Closing Balance:{' '}
              {formatINR(statement.closingBalance, company.currencySymbol)}{' '}
              {statement.closingType}
            </div>
          </div>

          <div className="flex-1 overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-[#DDE6F0] border-b border-slate-300 text-slate-800 font-semibold">
                <tr>
                  <th className="py-2 px-3 border-r border-slate-200">Date</th>
                  <th className="py-2 px-3 border-r border-slate-200">Vch Type</th>
                  <th className="py-2 px-3 border-r border-slate-200">Vch / Bill No.</th>
                  <th className="py-2 px-3 border-r border-slate-200">Particulars</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">
                    Debit ({company.currencySymbol})
                  </th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">
                    Credit ({company.currencySymbol})
                  </th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">Balance</th>
                  <th className="py-2 px-3 text-right">Invoice</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                <tr className="bg-amber-50/70 font-semibold">
                  <td className="py-2 px-3 border-r border-slate-100 font-mono">
                    {formatDisplayDate(fromDate)}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100">Opening</td>
                  <td className="py-2 px-3 border-r border-slate-100">—</td>
                  <td className="py-2 px-3 border-r border-slate-100">Opening Balance b/f</td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                    {statement.openingType === 'Dr'
                      ? formatINR(statement.openingBalance, '')
                      : ''}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                    {statement.openingType === 'Cr'
                      ? formatINR(statement.openingBalance, '')
                      : ''}
                  </td>
                  <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                    {formatINR(statement.openingBalance, '')} {statement.openingType}
                  </td>
                  <td></td>
                </tr>

                {statement.rows.map((r, i) => {
                  const vObj = vouchers.find((v) => v.id === r.voucherId);
                  return (
                    <tr key={`${r.voucherId}_${i}`} className="hover:bg-[#FFFBEB]">
                      <td className="py-2 px-3 border-r border-slate-100 font-mono">
                        {formatDisplayDate(r.date)}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 text-slate-700">
                        {r.voucherType}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 font-mono font-semibold text-slate-900">
                        {r.voucherNo}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100">
                        <div className="font-medium text-slate-900">{r.particulars}</div>
                        {r.narration && (
                          <div className="text-[11px] text-slate-500">{r.narration}</div>
                        )}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                        {r.debit > 0 ? formatINR(r.debit, '') : ''}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                        {r.credit > 0 ? formatINR(r.credit, '') : ''}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-100 text-right font-mono font-semibold text-slate-900">
                        {formatINR(r.runningBalance, '')} {r.runningType}
                      </td>
                      <td className="py-2 px-3 text-right">
                        {vObj && (
                          <button
                            type="button"
                            onClick={() => onPrintVoucher(vObj)}
                            title="Print A4 Voucher"
                            className="p-1 text-[#16325C] hover:bg-blue-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}

                {statement.rows.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      {txnSearch
                        ? `No ledger entries match "${txnSearch}".`
                        : 'No transactions recorded for this ledger during the selected period.'}
                    </td>
                  </tr>
                )}
              </tbody>
              <tfoot>
                <tr className="bg-[#F8FAFC] border-t-2 border-slate-400 font-mono font-bold text-slate-900">
                  <td colSpan={4} className="py-2 px-3 font-sans">
                    {txnSearch ? 'Filtered Entries Total' : 'Period Totals & Closing Balance'}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {formatINR(statement.totalDebit, company.currencySymbol)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {formatINR(statement.totalCredit, company.currencySymbol)}
                  </td>
                  <td className="py-2 px-3 text-right text-[#16325C]">
                    {formatINR(statement.closingBalance, company.currencySymbol)}{' '}
                    {statement.closingType}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="p-8 text-center text-xs text-slate-500">
          Search and select an account ledger above to inspect or print its A4 statement.
        </div>
      )}

      {showPrintModal && selectedAccount && statement && (
        <LedgerPrintModal
          company={company}
          account={selectedAccount}
          statement={statement}
          fromDate={fromDate}
          toDate={toDate}
          searchFilter={txnSearch || undefined}
          onClose={() => setShowPrintModal(false)}
        />
      )}
    </div>
  );
};

/* ============================================================================
 * 3. OUTSTANDING ANALYSIS (RECEIVABLES & PAYABLES)
 * ========================================================================== */
interface OutstandingProps {
  company: Company;
  accounts: Account[];
  vouchers: Voucher[];
  onOpenLedger: (accountId: string) => void;
}

export const OutstandingReport: React.FC<OutstandingProps> = ({
  company,
  accounts,
  vouchers,
  onOpenLedger,
}) => {
  const [tab, setTab] = useState<'receivables' | 'payables'>('receivables');
  const [search, setSearch] = useState('');

  const { receivables, payables, totalRec, totalPay } = useMemo(() => {
    const all = computeLedgerBalances(accounts, vouchers);
    const rec = all
      .filter((b) => b.account.group === 'Sundry Debtors' && b.closingAmount > 0)
      .sort((a, b) => b.closingAmount - a.closingAmount);
    const pay = all
      .filter((b) => b.account.group === 'Sundry Creditors' && b.closingAmount > 0)
      .sort((a, b) => b.closingAmount - a.closingAmount);
    return {
      receivables: rec,
      payables: pay,
      totalRec: round2(rec.reduce((s, r) => s + r.netBalance, 0)),
      totalPay: round2(pay.reduce((s, r) => s + -r.netBalance, 0)),
    };
  }, [accounts, vouchers]);

  const activeRows = useMemo(() => {
    const base = tab === 'receivables' ? receivables : payables;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.account.name.toLowerCase().includes(q) ||
        r.account.phone.toLowerCase().includes(q) ||
        r.account.gstin.toLowerCase().includes(q)
    );
  }, [tab, receivables, payables, search]);

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-slate-900">
          Outstanding Analysis (Bills Receivable &amp; Payable)
        </h2>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search party..."
              className="busy-input pl-7 pr-2 py-1 bg-white border border-slate-300 w-44"
            />
          </div>
          <div className="flex items-center gap-1 p-0.5 bg-slate-300/60">
            <button
              type="button"
              onClick={() => setTab('receivables')}
              className={`px-3 py-1 font-semibold cursor-pointer ${
                tab === 'receivables' ? 'bg-white text-[#16325C]' : 'text-slate-700'
              }`}
            >
              Receivables ({formatINR(totalRec, company.currencySymbol)})
            </button>
            <button
              type="button"
              onClick={() => setTab('payables')}
              className={`px-3 py-1 font-semibold cursor-pointer ${
                tab === 'payables' ? 'bg-white text-[#16325C]' : 'text-slate-700'
              }`}
            >
              Payables ({formatINR(totalPay, company.currencySymbol)})
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print A4
          </button>
        </div>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold uppercase">
          OUTSTANDING {tab} STATEMENT — FY {company.financialYear}
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#DDE6F0] border-b border-slate-300 text-slate-800 font-semibold">
            <tr>
              <th className="py-2 px-3 border-r border-slate-200">Party Name</th>
              <th className="py-2 px-3 border-r border-slate-200">Phone</th>
              <th className="py-2 px-3 border-r border-slate-200">GSTIN</th>
              <th className="py-2 px-3 border-r border-slate-200 text-right">Opening</th>
              <th className="py-2 px-3 border-r border-slate-200 text-right">Period Dr</th>
              <th className="py-2 px-3 border-r border-slate-200 text-right">Period Cr</th>
              <th className="py-2 px-3 text-right">Closing Outstanding</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {activeRows.map((r) => (
              <tr key={r.account.id} className="hover:bg-[#FFFBEB]">
                <td className="py-2 px-3 border-r border-slate-100">
                  <button
                    type="button"
                    onClick={() => onOpenLedger(r.account.id)}
                    className="font-semibold text-[#16325C] hover:underline cursor-pointer"
                  >
                    {r.account.name}
                  </button>
                </td>
                <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600">
                  {r.account.phone || '—'}
                </td>
                <td className="py-2 px-3 border-r border-slate-100 font-mono text-slate-600">
                  {r.account.gstin || '—'}
                </td>
                <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                  {formatINR(r.account.openingBalance, '')} {r.account.openingType}
                </td>
                <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                  {formatINR(r.periodDr, '')}
                </td>
                <td className="py-2 px-3 border-r border-slate-100 text-right font-mono">
                  {formatINR(r.periodCr, '')}
                </td>
                <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                  {formatINR(r.closingAmount, company.currencySymbol)} {r.closingType}
                </td>
              </tr>
            ))}
            {activeRows.length === 0 && (
              <tr>
                <td colSpan={7} className="py-10 text-center text-slate-500">
                  No outstanding {tab} balances found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
