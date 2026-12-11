import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Ban, Plus, Save, Trash2 } from 'lucide-react';
import {
  Account,
  Company,
  Voucher,
  VoucherLedgerEntry,
  VoucherType,
} from '../../types/accounting';
import { cancelVoucher, saveVoucher } from '../../services/accountingService';
import { computeLedgerBalances } from '../../utils/accountingEngine';
import {
  formatDisplayDate,
  formatINR,
  round2,
  todayISO,
} from '../../utils/indianAccounting';

interface Props {
  uid: string;
  company: Company;
  voucherType: 'Payment' | 'Receipt' | 'Contra' | 'Journal';
  accounts: Account[];
  vouchers: Voucher[];
  editingVoucher: Voucher | null;
  onClearEditing: () => void;
  onRefresh: () => Promise<void>;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

const PREFIX_MAP: Record<'Payment' | 'Receipt' | 'Contra' | 'Journal', string> = {
  Payment: 'PAY',
  Receipt: 'RCPT',
  Contra: 'CNTR',
  Journal: 'JRNL',
};

const TITLE_MAP: Record<'Payment' | 'Receipt' | 'Contra' | 'Journal', string> = {
  Payment: 'Payment Voucher (F5)',
  Receipt: 'Receipt Voucher (F6)',
  Contra: 'Contra Voucher — Cash / Bank Transfer (F4)',
  Journal: 'Journal Voucher — Adjustment Entry (F7)',
};

interface DraftEntryRow {
  dc: 'Dr' | 'Cr';
  accountId: string;
  amount: number;
}

export const AccountingVoucherForm: React.FC<Props> = ({
  uid,
  company,
  voucherType,
  accounts,
  vouchers,
  editingVoucher,
  onClearEditing,
  onRefresh,
  notify,
}) => {
  const nextVoucherNo = useMemo(() => {
    const prefix = `${PREFIX_MAP[voucherType]}/${company.financialYear.slice(2)}/`;
    const count = vouchers.filter((v) => v.voucherType === voucherType).length;
    return `${prefix}${String(count + 1).padStart(3, '0')}`;
  }, [vouchers, voucherType, company.financialYear]);

  const balancesMap = useMemo(() => {
    const rows = computeLedgerBalances(accounts, vouchers);
    return new Map(rows.map((r) => [r.account.id, r]));
  }, [accounts, vouchers]);

  const defaultRows = (): DraftEntryRow[] => {
    const cashAcc = accounts.find((a) => a.group === 'Cash-in-Hand');
    const bankAcc = accounts.find((a) => a.group === 'Bank Accounts');
    if (voucherType === 'Payment') {
      return [
        { dc: 'Dr', accountId: '', amount: 0 },
        { dc: 'Cr', accountId: cashAcc?.id || bankAcc?.id || '', amount: 0 },
      ];
    }
    if (voucherType === 'Receipt') {
      return [
        { dc: 'Dr', accountId: bankAcc?.id || cashAcc?.id || '', amount: 0 },
        { dc: 'Cr', accountId: '', amount: 0 },
      ];
    }
    if (voucherType === 'Contra') {
      return [
        { dc: 'Dr', accountId: bankAcc?.id || '', amount: 0 },
        { dc: 'Cr', accountId: cashAcc?.id || '', amount: 0 },
      ];
    }
    return [
      { dc: 'Dr', accountId: '', amount: 0 },
      { dc: 'Cr', accountId: '', amount: 0 },
    ];
  };

  const [voucherNo, setVoucherNo] = useState(nextVoucherNo);
  const [date, setDate] = useState(todayISO());
  const [narration, setNarration] = useState('');
  const [rows, setRows] = useState<DraftEntryRow[]>(defaultRows);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingVoucher && editingVoucher.voucherType === voucherType) {
      setVoucherNo(editingVoucher.voucherNo);
      setDate(editingVoucher.date);
      setNarration(editingVoucher.narration);
      setRows(
        editingVoucher.entries.map((e) => ({
          dc: e.debit > 0 ? 'Dr' : 'Cr',
          accountId: e.accountId,
          amount: e.debit > 0 ? e.debit : e.credit,
        }))
      );
      setError(null);
    } else {
      setVoucherNo(nextVoucherNo);
      setDate(todayISO());
      setNarration('');
      setRows(defaultRows());
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingVoucher, voucherType, nextVoucherNo]);

  const totals = useMemo(() => {
    const totalDr = round2(
      rows.filter((r) => r.dc === 'Dr').reduce((s, r) => s + (r.amount || 0), 0)
    );
    const totalCr = round2(
      rows.filter((r) => r.dc === 'Cr').reduce((s, r) => s + (r.amount || 0), 0)
    );
    const diff = round2(totalDr - totalCr);
    return { totalDr, totalCr, diff, balanced: Math.abs(diff) < 0.01 && totalDr > 0 };
  }, [rows]);

  const updateRow = (idx: number, patch: Partial<DraftEntryRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const autoBalanceLastRow = () => {
    if (rows.length < 2) return;
    const lastIdx = rows.length - 1;
    const drExceptLast = rows
      .slice(0, lastIdx)
      .filter((r) => r.dc === 'Dr')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const crExceptLast = rows
      .slice(0, lastIdx)
      .filter((r) => r.dc === 'Cr')
      .reduce((s, r) => s + (r.amount || 0), 0);
    const diff = round2(drExceptLast - crExceptLast);
    if (diff > 0) {
      updateRow(lastIdx, { dc: 'Cr', amount: diff });
    } else if (diff < 0) {
      updateRow(lastIdx, { dc: 'Dr', amount: Math.abs(diff) });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!totals.balanced) {
      setError(
        `Debit (${formatINR(totals.totalDr)}) and Credit (${formatINR(totals.totalCr)}) must match and be greater than zero.`
      );
      return;
    }

    const entries: VoucherLedgerEntry[] = [];
    for (const r of rows) {
      const acc = accounts.find((a) => a.id === r.accountId);
      if (!acc || r.amount <= 0) {
        setError('Every row must have an account selected and amount greater than 0.');
        return;
      }
      entries.push({
        accountId: acc.id,
        accountName: acc.name,
        debit: r.dc === 'Dr' ? round2(r.amount) : 0,
        credit: r.dc === 'Cr' ? round2(r.amount) : 0,
      });
    }

    const primaryParty =
      entries.find((e) => {
        const a = accounts.find((acc) => acc.id === e.accountId);
        return a && a.group !== 'Cash-in-Hand' && a.group !== 'Bank Accounts';
      }) || entries[0];
    const partyAcc = accounts.find((a) => a.id === primaryParty.accountId);

    setSaving(true);
    try {
      const saved = await saveVoucher(
        uid,
        company.id,
        {
          voucherType: voucherType as VoucherType,
          voucherNo: voucherNo.trim() || nextVoucherNo,
          date,
          partyAccountId: partyAcc?.id || '',
          partyName: partyAcc?.name || '',
          partyGstin: partyAcc?.gstin || '',
          partyStateCode: partyAcc?.stateCode || '',
          supplyType: 'NA',
          narration,
          items: [],
          entries,
          subTotal: totals.totalDr,
          discountTotal: 0,
          cgstTotal: 0,
          sgstTotal: 0,
          igstTotal: 0,
          roundOff: 0,
          grandTotal: totals.totalDr,
        },
        editingVoucher?.id
      );

      await onRefresh();
      notify(`${voucherType} voucher ${saved.voucherNo} saved.`);
      onClearEditing();
      setNarration('');
      setRows(defaultRows());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save voucher.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (v: Voucher) => {
    try {
      await cancelVoucher(company.id, v.id);
      await onRefresh();
      notify(`Voucher ${v.voucherNo} cancelled.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    }
  };

  const recentVouchers = useMemo(
    () => vouchers.filter((v) => v.voucherType === voucherType).slice(0, 12),
    [vouchers, voucherType]
  );

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="px-4 py-2.5 bg-[#1B3A6B] text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="w-4 h-4 text-amber-300" />
          <h2 className="font-display text-sm font-bold">{TITLE_MAP[voucherType]}</h2>
        </div>
        {editingVoucher && (
          <button
            type="button"
            onClick={onClearEditing}
            className="text-xs bg-white/15 hover:bg-white/25 px-2.5 py-1 text-white cursor-pointer"
          >
            New Entry
          </button>
        )}
      </div>

      <div className="flex-1 overflow-auto p-4 space-y-5">
        {error && (
          <div className="p-2.5 bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 bg-[#F8FAFC] border border-slate-200">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Voucher No. *</label>
              <input
                type="text"
                required
                maxLength={40}
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono font-semibold focus:border-[#1B3A6B] focus:outline-none"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Voucher Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-2 flex items-end justify-end">
              <button
                type="button"
                onClick={autoBalanceLastRow}
                className="px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold cursor-pointer"
              >
                Auto-Balance Last Row
              </button>
            </div>
          </div>

          <div className="border border-slate-300 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                  <th className="py-2 px-3 w-20">D / C</th>
                  <th className="py-2 px-3">Account Ledger</th>
                  <th className="py-2 px-3 w-40 text-right">Current Bal.</th>
                  <th className="py-2 px-3 w-36 text-right">Debit ({company.currencySymbol})</th>
                  <th className="py-2 px-3 w-36 text-right">Credit ({company.currencySymbol})</th>
                  <th className="py-2 px-3 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rows.map((row, idx) => {
                  const bal = row.accountId ? balancesMap.get(row.accountId) : null;
                  return (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-1.5 px-3">
                        <select
                          value={row.dc}
                          onChange={(e) =>
                            updateRow(idx, { dc: e.target.value as 'Dr' | 'Cr' })
                          }
                          className="w-full px-2 py-1 bg-white border border-slate-300 font-mono font-bold focus:border-[#1B3A6B] focus:outline-none"
                        >
                          <option value="Dr">Dr</option>
                          <option value="Cr">Cr</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-3">
                        <select
                          value={row.accountId}
                          onChange={(e) => updateRow(idx, { accountId: e.target.value })}
                          className="w-full px-2 py-1 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                        >
                          <option value="">-- Select Account --</option>
                          {accounts.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name} ({a.group})
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono text-slate-500">
                        {bal
                          ? `${formatINR(bal.closingAmount, company.currencySymbol)} ${bal.closingType}`
                          : '—'}
                      </td>
                      <td className="py-1.5 px-3">
                        {row.dc === 'Dr' ? (
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={row.amount}
                            onChange={(e) =>
                              updateRow(idx, { amount: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                          />
                        ) : (
                          <div className="text-right font-mono text-slate-300">—</div>
                        )}
                      </td>
                      <td className="py-1.5 px-3">
                        {row.dc === 'Cr' ? (
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            value={row.amount}
                            onChange={(e) =>
                              updateRow(idx, { amount: parseFloat(e.target.value) || 0 })
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                          />
                        ) : (
                          <div className="text-right font-mono text-slate-300">—</div>
                        )}
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        {rows.length > 2 && (
                          <button
                            type="button"
                            onClick={() =>
                              setRows((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#F8FAFC] border-t-2 border-slate-300 font-mono font-bold text-slate-900">
                  <td colSpan={3} className="py-2 px-3 font-sans">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() =>
                          rows.length < 50 &&
                          setRows((prev) => [...prev, { dc: 'Dr', accountId: '', amount: 0 }])
                        }
                        className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Ledger Line
                      </button>
                      <span
                        className={
                          totals.balanced
                            ? 'text-emerald-700 font-semibold'
                            : 'text-red-700 font-semibold'
                        }
                      >
                        {totals.balanced
                          ? 'Balanced Double-Entry'
                          : `Difference: ${formatINR(Math.abs(totals.diff), company.currencySymbol)}`}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 px-3 text-right">
                    {formatINR(totals.totalDr, company.currencySymbol)}
                  </td>
                  <td className="py-2 px-3 text-right">
                    {formatINR(totals.totalCr, company.currencySymbol)}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-9">
              <label className="block font-semibold text-slate-700 mb-1">Narration</label>
              <input
                type="text"
                maxLength={400}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
                placeholder="Being amount paid/received via NEFT / Cash / Cheque No..."
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
              />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={saving || !totals.balanced}
                className="w-full px-4 py-2 bg-[#1B3A6B] hover:bg-[#142D54] disabled:opacity-50 text-white font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Posting...' : 'Post Voucher'}</span>
              </button>
            </div>
          </div>
        </form>

        {/* Recent Vouchers */}
        <div className="border-t border-slate-300 pt-4">
          <h3 className="font-display text-xs font-bold text-slate-800 mb-2">
            Recent {voucherType} Vouchers
          </h3>
          <div className="border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-1.5 px-3">Date</th>
                  <th className="py-1.5 px-3">Voucher No.</th>
                  <th className="py-1.5 px-3">Particulars</th>
                  <th className="py-1.5 px-3">Narration</th>
                  <th className="py-1.5 px-3 text-right">Amount</th>
                  <th className="py-1.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentVouchers.map((v) => {
                  const isCancelled = v.status === 'cancelled';
                  return (
                    <tr
                      key={v.id}
                      className={isCancelled ? 'bg-red-50/40 text-slate-400 line-through' : 'hover:bg-slate-50'}
                    >
                      <td className="py-1.5 px-3 font-mono">{formatDisplayDate(v.date)}</td>
                      <td className="py-1.5 px-3 font-mono font-semibold text-slate-900">
                        {v.voucherNo}
                      </td>
                      <td className="py-1.5 px-3">
                        {v.entries.map((e) => `${e.accountName} (${e.debit > 0 ? 'Dr' : 'Cr'})`).join(' / ')}
                      </td>
                      <td className="py-1.5 px-3 text-slate-600 truncate max-w-xs">
                        {v.narration || '—'}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {formatINR(v.grandTotal, company.currencySymbol)}
                      </td>
                      <td className="py-1.5 px-3 text-right">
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
                      </td>
                    </tr>
                  );
                })}
                {recentVouchers.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      No {voucherType} vouchers posted yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
