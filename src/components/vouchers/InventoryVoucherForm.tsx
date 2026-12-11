import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  FilePlus2,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  Save,
  Trash2,
} from 'lucide-react';
import {
  Account,
  Company,
  Item,
  SupplyType,
  Voucher,
  VoucherItemLine,
  VoucherLedgerEntry,
  VoucherType,
} from '../../types/accounting';
import { cancelVoucher, saveVoucher } from '../../services/accountingService';
import { computeLedgerBalances } from '../../utils/accountingEngine';
import {
  amountToIndianWords,
  formatDisplayDate,
  formatINR,
  round2,
  todayISO,
} from '../../utils/indianAccounting';
import { SearchableLedgerSelect } from '../common/SearchableLedgerSelect';

interface Props {
  uid: string;
  company: Company;
  voucherType: 'Sales' | 'Purchase' | 'SalesReturn' | 'PurchaseReturn';
  accounts: Account[];
  items: Item[];
  vouchers: Voucher[];
  editingVoucher: Voucher | null;
  onClearEditing: () => void;
  onRefresh: () => Promise<void>;
  onPrintVoucher: (voucher: Voucher) => void;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

const PREFIX_MAP: Record<'Sales' | 'Purchase' | 'SalesReturn' | 'PurchaseReturn', string> = {
  Sales: 'INV',
  Purchase: 'PUR',
  SalesReturn: 'CN',
  PurchaseReturn: 'DN',
};

const TITLE_MAP: Record<'Sales' | 'Purchase' | 'SalesReturn' | 'PurchaseReturn', string> = {
  Sales: 'Sales Voucher (GST Tax Invoice)',
  Purchase: 'Purchase Voucher (Inward Bill)',
  SalesReturn: 'Sales Return (Credit Note)',
  PurchaseReturn: 'Purchase Return (Debit Note)',
};

interface DraftLine {
  itemId: string;
  qty: number;
  rate: number;
  discountPct: number;
  gstRate: number;
}

export const InventoryVoucherForm: React.FC<Props> = ({
  uid,
  company,
  voucherType,
  accounts,
  items,
  vouchers,
  editingVoucher,
  onClearEditing,
  onRefresh,
  onPrintVoucher,
  notify,
}) => {
  const isSalesSide = voucherType === 'Sales' || voucherType === 'SalesReturn';

  const nextVoucherNo = useMemo(() => {
    const prefix = `${PREFIX_MAP[voucherType]}/${company.financialYear.slice(2)}/`;
    const existingCount = vouchers.filter((v) => v.voucherType === voucherType).length;
    return `${prefix}${String(existingCount + 1).padStart(3, '0')}`;
  }, [vouchers, voucherType, company.financialYear]);

  const partyOptions = useMemo(() => {
    const preferred = isSalesSide
      ? ['Sundry Debtors', 'Cash-in-Hand', 'Bank Accounts']
      : ['Sundry Creditors', 'Cash-in-Hand', 'Bank Accounts'];
    return [...accounts].sort((a, b) => {
      const aPref = preferred.includes(a.group) ? 0 : 1;
      const bPref = preferred.includes(b.group) ? 0 : 1;
      return aPref - bPref || a.name.localeCompare(b.name);
    });
  }, [accounts, isSalesSide]);

  const balancesMap = useMemo(() => {
    const rows = computeLedgerBalances(accounts, vouchers);
    return new Map(rows.map((r) => [r.account.id, r]));
  }, [accounts, vouchers]);

  const [voucherNo, setVoucherNo] = useState(nextVoucherNo);
  const [date, setDate] = useState(todayISO());
  const [partyAccountId, setPartyAccountId] = useState('');
  const [supplyType, setSupplyType] = useState<SupplyType>('Local');
  const [autoRoundOff, setAutoRoundOff] = useState(true);
  const [narration, setNarration] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([
    { itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 },
  ]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (editingVoucher && editingVoucher.voucherType === voucherType) {
      setVoucherNo(editingVoucher.voucherNo);
      setDate(editingVoucher.date);
      setPartyAccountId(editingVoucher.partyAccountId);
      setSupplyType(editingVoucher.supplyType);
      setNarration(editingVoucher.narration);
      setAutoRoundOff(editingVoucher.roundOff !== 0);
      setLines(
        editingVoucher.items.length > 0
          ? editingVoucher.items.map((i) => ({
              itemId: i.itemId,
              qty: i.qty,
              rate: i.rate,
              discountPct: i.discountPct,
              gstRate: i.gstRate,
            }))
          : [{ itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 }]
      );
      setError(null);
    } else {
      setVoucherNo(nextVoucherNo);
      setDate(todayISO());
      setPartyAccountId('');
      setSupplyType('Local');
      setNarration('');
      setLines([{ itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 }]);
      setError(null);
    }
  }, [editingVoucher, voucherType, nextVoucherNo]);

  const selectedParty = useMemo(
    () => accounts.find((a) => a.id === partyAccountId) || null,
    [accounts, partyAccountId]
  );

  const handlePartyChange = (accId: string) => {
    setPartyAccountId(accId);
    const party = accounts.find((a) => a.id === accId);
    if (party && party.stateCode) {
      setSupplyType(party.stateCode === company.stateCode ? 'Local' : 'Interstate');
    } else {
      setSupplyType('Local');
    }
  };

  const handleLineItemChange = (index: number, itemId: string) => {
    const itm = items.find((i) => i.id === itemId);
    setLines((prev) =>
      prev.map((l, idx) =>
        idx === index
          ? {
              ...l,
              itemId,
              rate: itm ? (isSalesSide ? itm.salePrice : itm.purchasePrice) : 0,
              gstRate: itm ? itm.gstRate : 18,
            }
          : l
      )
    );
  };

  const updateLine = (index: number, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l, idx) => (idx === index ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    if (lines.length >= 50) return;
    setLines((prev) => [
      ...prev,
      { itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 },
    ]);
  };

  const removeLine = (index: number) => {
    if (lines.length === 1) {
      setLines([{ itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 }]);
      return;
    }
    setLines((prev) => prev.filter((_, idx) => idx !== index));
  };

  // Compute finalized lines and tax totals
  const computed = useMemo(() => {
    const computedLines: VoucherItemLine[] = [];
    let subTotal = 0;
    let discountTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    for (const draft of lines) {
      const itm = items.find((i) => i.id === draft.itemId);
      if (!itm || draft.qty <= 0) continue;

      const gross = round2(draft.qty * draft.rate);
      const disc = round2((gross * Math.min(100, Math.max(0, draft.discountPct))) / 100);
      const taxable = round2(gross - disc);
      const effectiveRate = supplyType === 'Exempt' ? 0 : draft.gstRate;

      let cgst = 0;
      let sgst = 0;
      let igst = 0;
      if (supplyType === 'Local') {
        cgst = round2((taxable * (effectiveRate / 2)) / 100);
        sgst = round2((taxable * (effectiveRate / 2)) / 100);
      } else if (supplyType === 'Interstate') {
        igst = round2((taxable * effectiveRate) / 100);
      }

      const lineTotal = round2(taxable + cgst + sgst + igst);
      subTotal = round2(subTotal + taxable);
      discountTotal = round2(discountTotal + disc);
      cgstTotal = round2(cgstTotal + cgst);
      sgstTotal = round2(sgstTotal + sgst);
      igstTotal = round2(igstTotal + igst);

      computedLines.push({
        itemId: itm.id,
        itemName: itm.name,
        hsnCode: itm.hsnCode,
        qty: round2(draft.qty),
        unit: itm.unit,
        rate: round2(draft.rate),
        discountPct: round2(draft.discountPct),
        taxableAmount: taxable,
        gstRate: effectiveRate,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        lineTotal,
      });
    }

    const rawTotal = round2(subTotal + cgstTotal + sgstTotal + igstTotal);
    const grandTotal = autoRoundOff ? Math.round(rawTotal) : rawTotal;
    const roundOff = round2(grandTotal - rawTotal);

    return {
      computedLines,
      subTotal,
      discountTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      roundOff,
      grandTotal,
    };
  }, [lines, items, supplyType, autoRoundOff]);

  const findAccountByFallback = (id: string, group: string) =>
    accounts.find((a) => a.id === id) || accounts.find((a) => a.group === group);

  const handleSave = async (e: React.FormEvent, printAfter = false) => {
    e.preventDefault();
    setError(null);

    if (!selectedParty) {
      setError('Please select a Party Account.');
      return;
    }
    if (computed.computedLines.length === 0) {
      setError('Please add at least one valid item line with quantity > 0.');
      return;
    }

    const tradeAcc = isSalesSide
      ? findAccountByFallback('acc_sales', 'Sales Accounts')
      : findAccountByFallback('acc_purchase', 'Purchase Accounts');
    const cgstAcc = findAccountByFallback('acc_cgst', 'Duties & Taxes');
    const sgstAcc = findAccountByFallback('acc_sgst', 'Duties & Taxes');
    const igstAcc = findAccountByFallback('acc_igst', 'Duties & Taxes');
    const roundOffAcc = findAccountByFallback('acc_roundoff', 'Indirect Expenses');

    if (!tradeAcc) {
      setError(
        `Please create a ${isSalesSide ? 'Sales Accounts' : 'Purchase Accounts'} ledger first.`
      );
      return;
    }

    // Build balanced double-entry postings
    const entries: VoucherLedgerEntry[] = [];
    const partyDebited = voucherType === 'Sales' || voucherType === 'PurchaseReturn';

    if (partyDebited) {
      entries.push({
        accountId: selectedParty.id,
        accountName: selectedParty.name,
        debit: computed.grandTotal,
        credit: 0,
      });
      entries.push({
        accountId: tradeAcc.id,
        accountName: tradeAcc.name,
        debit: 0,
        credit: computed.subTotal,
      });
      if (computed.cgstTotal > 0 && cgstAcc) {
        entries.push({
          accountId: cgstAcc.id,
          accountName: cgstAcc.name,
          debit: 0,
          credit: computed.cgstTotal,
        });
      }
      if (computed.sgstTotal > 0 && sgstAcc) {
        entries.push({
          accountId: sgstAcc.id,
          accountName: sgstAcc.name,
          debit: 0,
          credit: computed.sgstTotal,
        });
      }
      if (computed.igstTotal > 0 && igstAcc) {
        entries.push({
          accountId: igstAcc.id,
          accountName: igstAcc.name,
          debit: 0,
          credit: computed.igstTotal,
        });
      }
      if (computed.roundOff !== 0 && roundOffAcc) {
        entries.push({
          accountId: roundOffAcc.id,
          accountName: roundOffAcc.name,
          debit: computed.roundOff < 0 ? Math.abs(computed.roundOff) : 0,
          credit: computed.roundOff > 0 ? computed.roundOff : 0,
        });
      }
    } else {
      // Purchase or SalesReturn
      entries.push({
        accountId: tradeAcc.id,
        accountName: tradeAcc.name,
        debit: computed.subTotal,
        credit: 0,
      });
      if (computed.cgstTotal > 0 && cgstAcc) {
        entries.push({
          accountId: cgstAcc.id,
          accountName: cgstAcc.name,
          debit: computed.cgstTotal,
          credit: 0,
        });
      }
      if (computed.sgstTotal > 0 && sgstAcc) {
        entries.push({
          accountId: sgstAcc.id,
          accountName: sgstAcc.name,
          debit: computed.sgstTotal,
          credit: 0,
        });
      }
      if (computed.igstTotal > 0 && igstAcc) {
        entries.push({
          accountId: igstAcc.id,
          accountName: igstAcc.name,
          debit: computed.igstTotal,
          credit: 0,
        });
      }
      if (computed.roundOff !== 0 && roundOffAcc) {
        entries.push({
          accountId: roundOffAcc.id,
          accountName: roundOffAcc.name,
          debit: computed.roundOff > 0 ? computed.roundOff : 0,
          credit: computed.roundOff < 0 ? Math.abs(computed.roundOff) : 0,
        });
      }
      entries.push({
        accountId: selectedParty.id,
        accountName: selectedParty.name,
        debit: 0,
        credit: computed.grandTotal,
      });
    }

    setSaving(true);
    try {
      const saved = await saveVoucher(
        uid,
        company.id,
        {
          voucherType: voucherType as VoucherType,
          voucherNo: voucherNo.trim() || nextVoucherNo,
          date,
          partyAccountId: selectedParty.id,
          partyName: selectedParty.name,
          partyGstin: selectedParty.gstin,
          partyStateCode: selectedParty.stateCode,
          supplyType,
          narration,
          items: computed.computedLines,
          entries,
          subTotal: computed.subTotal,
          discountTotal: computed.discountTotal,
          cgstTotal: computed.cgstTotal,
          sgstTotal: computed.sgstTotal,
          igstTotal: computed.igstTotal,
          roundOff: computed.roundOff,
          grandTotal: computed.grandTotal,
        },
        editingVoucher?.id
      );

      await onRefresh();
      notify(`${voucherType} voucher ${saved.voucherNo} saved and posted to ledgers.`);
      onClearEditing();
      setLines([{ itemId: '', qty: 1, rate: 0, discountPct: 0, gstRate: 18 }]);
      setNarration('');
      if (printAfter) {
        onPrintVoucher(saved);
      }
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
      notify(`Voucher ${v.voucherNo} marked as cancelled.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    }
  };

  const recentVouchers = useMemo(
    () => vouchers.filter((v) => v.voucherType === voucherType).slice(0, 12),
    [vouchers, voucherType]
  );

  const partyBalance = selectedParty ? balancesMap.get(selectedParty.id) : null;

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 bg-[#1B3A6B] text-white flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ReceiptText className="w-4 h-4 text-amber-300" />
          <h2 className="font-display text-sm font-bold">
            {TITLE_MAP[voucherType]}
            {editingVoucher ? ` — Modifying ${editingVoucher.voucherNo}` : ''}
          </h2>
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

        <form onSubmit={(e) => handleSave(e, false)} className="space-y-4 text-xs">
          {/* Voucher Header Fields */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 p-3 bg-[#F8FAFC] border border-slate-300">
            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Voucher No. *</label>
              <input
                type="text"
                required
                maxLength={40}
                value={voucherNo}
                onChange={(e) => setVoucherNo(e.target.value)}
                className="busy-input w-full px-2 py-1.5 bg-white border border-slate-300 font-mono font-semibold"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="busy-input w-full px-2 py-1.5 bg-white border border-slate-300 font-mono"
              />
            </div>

            <div className="md:col-span-5">
              <label className="block font-semibold text-slate-700 mb-1">
                Party Account ({isSalesSide ? 'Customer / Cash' : 'Supplier / Cash'}) *
              </label>
              <SearchableLedgerSelect
                accounts={partyOptions}
                balancesMap={balancesMap}
                value={partyAccountId}
                onChange={handlePartyChange}
                currencySymbol={company.currencySymbol}
                placeholder="Type party name, alias, GSTIN or phone..."
              />
              {selectedParty && (
                <div className="mt-1 text-[11px] text-slate-600 flex flex-wrap items-center gap-3">
                  <span>
                    Bal:{' '}
                    <strong className="font-mono text-slate-900">
                      {formatINR(partyBalance?.closingAmount || 0, company.currencySymbol)}{' '}
                      {partyBalance?.closingType || 'Dr'}
                    </strong>
                  </span>
                  <span>GSTIN: {selectedParty.gstin || 'Unregistered'}</span>
                  <span>State: {selectedParty.state || '—'}</span>
                </div>
              )}
            </div>

            <div className="md:col-span-3">
              <label className="block font-semibold text-slate-700 mb-1">GST Supply Type</label>
              <select
                value={supplyType}
                onChange={(e) => setSupplyType(e.target.value as SupplyType)}
                className="busy-input w-full px-2 py-1.5 bg-white border border-slate-300"
              >
                <option value="Local">Local (CGST + SGST)</option>
                <option value="Interstate">Interstate (IGST)</option>
                <option value="Exempt">Tax Exempt / Nil Rated</option>
              </select>
            </div>
          </div>

          {/* BUSY-style Item Grid */}
          <div className="border border-slate-300 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                  <th className="py-2 px-2 w-8 text-center">#</th>
                  <th className="py-2 px-2 min-w-[200px]">Item Description</th>
                  <th className="py-2 px-2 w-24">HSN</th>
                  <th className="py-2 px-2 w-20 text-right">Qty</th>
                  <th className="py-2 px-2 w-16 text-center">Unit</th>
                  <th className="py-2 px-2 w-28 text-right">Rate ({company.currencySymbol})</th>
                  <th className="py-2 px-2 w-16 text-right">Disc%</th>
                  <th className="py-2 px-2 w-20 text-right">GST%</th>
                  <th className="py-2 px-2 w-28 text-right">Taxable</th>
                  <th className="py-2 px-2 w-28 text-right">Amount</th>
                  <th className="py-2 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {lines.map((line, idx) => {
                  const itm = items.find((i) => i.id === line.itemId);
                  const gross = round2(line.qty * line.rate);
                  const disc = round2((gross * line.discountPct) / 100);
                  const taxable = round2(gross - disc);
                  const ratePct = supplyType === 'Exempt' ? 0 : line.gstRate;
                  const tax = round2((taxable * ratePct) / 100);
                  const rowTotal = round2(taxable + tax);

                  return (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-1.5 px-2 text-center font-mono text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2">
                        <select
                          value={line.itemId}
                          onChange={(e) => handleLineItemChange(idx, e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                        >
                          <option value="">-- Select Stock Item --</option>
                          {items.map((it) => (
                            <option key={it.id} value={it.id}>
                              {it.name} ({it.gstRate}%)
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-2 font-mono text-slate-600">
                        {itm?.hsnCode || '—'}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          step="1"
                          value={line.qty}
                          onChange={(e) =>
                            updateLine(idx, { qty: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-center font-mono text-slate-600">
                        {itm?.unit || '—'}
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={line.rate}
                          onChange={(e) =>
                            updateLine(idx, { rate: parseFloat(e.target.value) || 0 })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          value={line.discountPct}
                          onChange={(e) =>
                            updateLine(idx, {
                              discountPct: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full px-1.5 py-1 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                        />
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono text-slate-700">
                        {ratePct}%
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums">
                        {formatINR(taxable, '')}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatINR(rowTotal, '')}
                      </td>
                      <td className="py-1.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => removeLine(idx)}
                          title="Remove Row"
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="px-3 py-2 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={addLine}
                className="px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Item Row
              </button>
              <span className="text-[11px] text-slate-500">
                {computed.computedLines.length} active line(s) · Max 50 items per voucher
              </span>
            </div>
          </div>

          {/* Footer Totals + Narration */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-7 space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Narration / Remarks
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={narration}
                  onChange={(e) => setNarration(e.target.value)}
                  placeholder="PO Number, Transport details, or payment terms..."
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none resize-none"
                />
              </div>
              <div className="p-2.5 bg-[#F8FAFC] border border-slate-200 text-xs">
                <span className="text-slate-500">Amount in Words: </span>
                <span className="font-semibold text-slate-900">
                  {amountToIndianWords(computed.grandTotal)}
                </span>
              </div>
            </div>

            <div className="md:col-span-5 bg-[#F8FAFC] border border-slate-300 p-3 space-y-1.5 font-mono text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Taxable Subtotal</span>
                <span>{formatINR(computed.subTotal, company.currencySymbol)}</span>
              </div>
              {computed.discountTotal > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Total Discount</span>
                  <span>-{formatINR(computed.discountTotal, company.currencySymbol)}</span>
                </div>
              )}
              {supplyType === 'Local' && (
                <>
                  <div className="flex justify-between text-slate-700">
                    <span>Add: CGST</span>
                    <span>{formatINR(computed.cgstTotal, company.currencySymbol)}</span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>Add: SGST</span>
                    <span>{formatINR(computed.sgstTotal, company.currencySymbol)}</span>
                  </div>
                </>
              )}
              {supplyType === 'Interstate' && (
                <div className="flex justify-between text-slate-700">
                  <span>Add: IGST</span>
                  <span>{formatINR(computed.igstTotal, company.currencySymbol)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-slate-600 pt-1 border-t border-slate-200">
                <label className="inline-flex items-center gap-1.5 font-sans cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoRoundOff}
                    onChange={(e) => setAutoRoundOff(e.target.checked)}
                  />
                  <span>Auto Round Off</span>
                </label>
                <span>
                  {computed.roundOff >= 0 ? '+' : ''}
                  {computed.roundOff.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#1B3A6B] pt-2 border-t border-slate-300">
                <span className="font-sans">Grand Total</span>
                <span>{formatINR(computed.grandTotal, company.currencySymbol)}</span>
              </div>
            </div>
          </div>

          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-[#1B3A6B] hover:bg-[#142D54] disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Posting...' : editingVoucher ? 'Update Voucher' : 'Save Voucher'}</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={(e) => handleSave(e, true)}
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Save &amp; Print GST Invoice</span>
            </button>
          </div>
        </form>

        {/* Recent Vouchers Register */}
        <div className="border-t border-slate-300 pt-4">
          <div className="flex items-center justify-between mb-2">
            <h3 className="font-display text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <FilePlus2 className="w-3.5 h-3.5 text-[#1B3A6B]" />
              Recent {voucherType} Vouchers
            </h3>
            <span className="text-[11px] text-slate-500">
              Showing latest {recentVouchers.length} entries
            </span>
          </div>

          <div className="border border-slate-200 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#F1F5F9] border-b border-slate-200 text-slate-700 font-semibold">
                  <th className="py-1.5 px-3">Date</th>
                  <th className="py-1.5 px-3">Voucher No.</th>
                  <th className="py-1.5 px-3">Party Name</th>
                  <th className="py-1.5 px-3">Supply</th>
                  <th className="py-1.5 px-3 text-right">Tax</th>
                  <th className="py-1.5 px-3 text-right">Grand Total</th>
                  <th className="py-1.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {recentVouchers.map((v) => {
                  const totalTax = round2(v.cgstTotal + v.sgstTotal + v.igstTotal);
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
                      <td className="py-1.5 px-3">{v.partyName}</td>
                      <td className="py-1.5 px-3">{v.supplyType}</td>
                      <td className="py-1.5 px-3 text-right font-mono">
                        {formatINR(totalTax, company.currencySymbol)}
                      </td>
                      <td className="py-1.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {formatINR(v.grandTotal, company.currencySymbol)}
                      </td>
                      <td className="py-1.5 px-3 text-right whitespace-nowrap no-underline">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onPrintVoucher(v)}
                            title="Print GST Invoice"
                            className="p-1 text-[#1B3A6B] hover:bg-blue-50 cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {!isCancelled && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setVoucherNo(v.voucherNo);
                                  setDate(v.date);
                                  setPartyAccountId(v.partyAccountId);
                                  setSupplyType(v.supplyType);
                                  setNarration(v.narration);
                                  setLines(
                                    v.items.map((i) => ({
                                      itemId: i.itemId,
                                      qty: i.qty,
                                      rate: i.rate,
                                      discountPct: i.discountPct,
                                      gstRate: i.gstRate,
                                    }))
                                  );
                                }}
                                title="Load into form"
                                className="p-1 text-slate-600 hover:bg-slate-200/70 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCancel(v)}
                                title="Cancel Voucher"
                                className="p-1 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Ban className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {recentVouchers.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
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
