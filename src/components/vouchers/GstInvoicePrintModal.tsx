import React, { useEffect, useMemo, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { Account, Company, Voucher } from '../../types/accounting';
import {
  amountToIndianWords,
  formatDisplayDate,
  formatINR,
  round2,
} from '../../utils/indianAccounting';

interface Props {
  company: Company;
  voucher: Voucher;
  partyAccount?: Account;
  onClose: () => void;
}

const COPY_LABELS = [
  'Original for Recipient',
  'Duplicate for Transporter',
  'Triplicate for Supplier',
];

export const GstInvoicePrintModal: React.FC<Props> = ({
  company,
  voucher,
  partyAccount,
  onClose,
}) => {
  const [copyLabel, setCopyLabel] = useState(COPY_LABELS[0]);

  useEffect(() => {
    document.body.classList.add('printing-modal');
    return () => {
      document.body.classList.remove('printing-modal');
    };
  }, []);

  const docTitle =
    voucher.voucherType === 'Sales'
      ? 'TAX INVOICE'
      : voucher.voucherType === 'Purchase'
      ? 'PURCHASE VOUCHER'
      : voucher.voucherType === 'SalesReturn'
      ? 'CREDIT NOTE (GST)'
      : voucher.voucherType === 'PurchaseReturn'
      ? 'DEBIT NOTE (GST)'
      : `${voucher.voucherType.toUpperCase()} VOUCHER`;

  // Group HSN-wise GST Tax Breakup just like real BUSY 21 A4 GST Tax Invoice
  const hsnTaxBreakup = useMemo(() => {
    const map = new Map<
      string,
      {
        hsn: string;
        gstRate: number;
        taxable: number;
        cgst: number;
        sgst: number;
        igst: number;
      }
    >();
    for (const item of voucher.items) {
      const key = `${item.hsnCode || 'N/A'}_${item.gstRate}`;
      const cur = map.get(key) || {
        hsn: item.hsnCode || 'N/A',
        gstRate: item.gstRate,
        taxable: 0,
        cgst: 0,
        sgst: 0,
        igst: 0,
      };
      cur.taxable = round2(cur.taxable + item.taxableAmount);
      cur.cgst = round2(cur.cgst + item.cgstAmount);
      cur.sgst = round2(cur.sgst + item.sgstAmount);
      cur.igst = round2(cur.igst + item.igstAmount);
      map.set(key, cur);
    }
    return Array.from(map.values());
  }, [voucher.items]);

  const totalQty = useMemo(
    () => round2(voucher.items.reduce((s, i) => s + i.qty, 0)),
    [voucher.items]
  );

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 overflow-auto">
      <div className="print-modal-frame bg-white w-full max-w-4xl border border-slate-400 shadow-xl flex flex-col max-h-[92vh]">
        {/* Modal Control Bar (hidden on print) */}
        <div className="no-print px-4 py-2.5 bg-[#16325C] text-white flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="font-display text-sm font-bold">
              BUSY A4 Print Preview — {voucher.voucherNo}
            </span>
            {voucher.voucherType === 'Sales' && (
              <select
                value={copyLabel}
                onChange={(e) => setCopyLabel(e.target.value)}
                className="px-2 py-1 text-xs bg-white text-slate-900 border border-slate-300 font-medium"
              >
                {COPY_LABELS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-1.5 bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print A4 / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-white/80 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="print-scroll-reset flex-1 overflow-auto p-6 bg-slate-100">
          <div className="print-sheet bg-white mx-auto max-w-[210mm] border border-slate-900 text-slate-900 text-xs">
            {/* Top Strip */}
            <div className="border-b border-slate-900 px-3 py-1 flex items-center justify-between text-[10px] font-semibold bg-slate-50">
              <span>GSTIN: {company.gstin || 'Unregistered'}</span>
              <span className="tracking-widest font-bold text-xs">{docTitle}</span>
              <span>{voucher.voucherType === 'Sales' ? copyLabel : `F.Y. ${company.financialYear}`}</span>
            </div>

            {/* Company Banner */}
            <div className="border-b border-slate-900 p-3 text-center">
              <div className="font-display text-xl font-bold uppercase tracking-tight">
                {company.name}
              </div>
              {company.address && <div className="text-[11px] mt-0.5">{company.address}</div>}
              <div className="text-[11px] mt-0.5 font-mono">
                State: {company.state} (Code: {company.stateCode})
                {company.phone ? ` | Tel: ${company.phone}` : ''}
                {company.email ? ` | Email: ${company.email}` : ''}
              </div>
            </div>

            {/* Party & Invoice Details */}
            <div className="grid grid-cols-2 border-b border-slate-900 divide-x divide-slate-900">
              <div className="p-3 space-y-1">
                <div className="text-[10px] font-bold uppercase text-slate-600">
                  Billed To (Receiver / Party Details):
                </div>
                <div className="font-bold text-sm">{voucher.partyName || 'Cash / General'}</div>
                {partyAccount?.address && (
                  <div className="text-[11px] leading-snug">{partyAccount.address}</div>
                )}
                <div className="font-mono text-[11px] pt-0.5">
                  GSTIN / UIN: <strong>{voucher.partyGstin || 'Unregistered'}</strong>
                </div>
                <div className="text-[11px]">
                  Place of Supply: {partyAccount?.state || company.state} (
                  {voucher.partyStateCode || company.stateCode})
                  {partyAccount?.phone ? ` · Ph: ${partyAccount.phone}` : ''}
                </div>
              </div>
              <div className="p-3 space-y-1.5 font-mono text-[11px]">
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="font-sans text-slate-600">Invoice / Vch No.:</span>
                  <span className="font-bold text-xs">{voucher.voucherNo}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="font-sans text-slate-600">Dated:</span>
                  <span className="font-bold">{formatDisplayDate(voucher.date)}</span>
                </div>
                <div className="flex justify-between border-b border-slate-200 pb-1">
                  <span className="font-sans text-slate-600">Supply Type:</span>
                  <span>
                    {voucher.supplyType === 'Local'
                      ? 'Local (CGST + SGST)'
                      : voucher.supplyType === 'Interstate'
                      ? 'Interstate (IGST)'
                      : voucher.supplyType}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="font-sans text-slate-600">Reverse Charge:</span>
                  <span>No</span>
                </div>
              </div>
            </div>

            {/* Itemized Table */}
            {voucher.items.length > 0 ? (
              <table className="w-full text-left border-collapse border-b border-slate-900 text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                    <th className="py-1.5 px-2 border-r border-slate-900 w-8 text-center">S.N</th>
                    <th className="py-1.5 px-2 border-r border-slate-900">Description of Goods / Services</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-20">HSN/SAC</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-16 text-right">Qty</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-20 text-right">Rate</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-12 text-right">Disc%</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-24 text-right">Taxable</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-12 text-right">GST%</th>
                    <th className="py-1.5 px-2 w-24 text-right">Total ({company.currencySymbol})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {voucher.items.map((line, i) => (
                    <tr key={i}>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-center font-mono">
                        {i + 1}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 font-medium">
                        {line.itemName}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 font-mono">
                        {line.hsnCode || '—'}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {line.qty} {line.unit}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {formatINR(line.rate, '')}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {line.discountPct > 0 ? `${line.discountPct}%` : '—'}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {formatINR(line.taxableAmount, '')}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {line.gstRate}%
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono font-semibold">
                        {formatINR(line.lineTotal, '')}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-slate-50 font-bold border-t border-slate-900">
                    <td colSpan={3} className="py-1.5 px-2 border-r border-slate-900 text-right">
                      Total
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                      {totalQty}
                    </td>
                    <td colSpan={2} className="py-1.5 px-2 border-r border-slate-900"></td>
                    <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                      {formatINR(voucher.subTotal, '')}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-900"></td>
                    <td className="py-1.5 px-2 text-right font-mono">
                      {formatINR(
                        round2(
                          voucher.subTotal +
                            voucher.cgstTotal +
                            voucher.sgstTotal +
                            voucher.igstTotal
                        ),
                        ''
                      )}
                    </td>
                  </tr>
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse border-b border-slate-900 text-[11px]">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                    <th className="py-1.5 px-2 border-r border-slate-900">Particulars</th>
                    <th className="py-1.5 px-2 border-r border-slate-900 w-28 text-right">Debit</th>
                    <th className="py-1.5 px-2 w-28 text-right">Credit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-300">
                  {voucher.entries.map((e, i) => (
                    <tr key={i}>
                      <td className="py-1.5 px-2 border-r border-slate-900 font-medium">
                        {e.accountName}
                      </td>
                      <td className="py-1.5 px-2 border-r border-slate-900 text-right font-mono">
                        {e.debit > 0 ? formatINR(e.debit, '') : '—'}
                      </td>
                      <td className="py-1.5 px-2 text-right font-mono">
                        {e.credit > 0 ? formatINR(e.credit, '') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {/* Totals & Amount in Words */}
            <div className="grid grid-cols-12 border-b border-slate-900 divide-x divide-slate-900">
              <div className="col-span-7 p-3 flex flex-col justify-between space-y-2">
                <div>
                  <div className="text-[10px] uppercase font-bold text-slate-600">
                    Amount Chargeable (in words):
                  </div>
                  <div className="font-bold text-xs mt-0.5">
                    {amountToIndianWords(voucher.grandTotal)}
                  </div>
                </div>
                {voucher.narration && (
                  <div className="text-[11px] text-slate-700 pt-1 border-t border-slate-200">
                    <span className="font-semibold">Narration: </span>
                    {voucher.narration}
                  </div>
                )}
              </div>
              <div className="col-span-5 p-3 space-y-1 font-mono text-[11px]">
                <div className="flex justify-between">
                  <span className="font-sans">Taxable Amount</span>
                  <span>{formatINR(voucher.subTotal, company.currencySymbol)}</span>
                </div>
                {voucher.cgstTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans">Add: CGST</span>
                    <span>{formatINR(voucher.cgstTotal, company.currencySymbol)}</span>
                  </div>
                )}
                {voucher.sgstTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans">Add: SGST</span>
                    <span>{formatINR(voucher.sgstTotal, company.currencySymbol)}</span>
                  </div>
                )}
                {voucher.igstTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans">Add: IGST</span>
                    <span>{formatINR(voucher.igstTotal, company.currencySymbol)}</span>
                  </div>
                )}
                {voucher.roundOff !== 0 && (
                  <div className="flex justify-between">
                    <span className="font-sans">Round Off</span>
                    <span>
                      {voucher.roundOff > 0 ? '+' : ''}
                      {round2(voucher.roundOff).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-bold pt-1.5 border-t border-slate-900">
                  <span className="font-sans">Grand Total</span>
                  <span>{formatINR(voucher.grandTotal, company.currencySymbol)}</span>
                </div>
              </div>
            </div>

            {/* HSN-wise Tax Summary (BUSY 21 signature table on A4 GST Invoice) */}
            {hsnTaxBreakup.length > 0 && (
              <div className="border-b border-slate-900">
                <div className="px-2 py-1 bg-slate-100 border-b border-slate-400 text-[10px] font-bold uppercase">
                  HSN / SAC Wise GST Tax Summary
                </div>
                <table className="w-full text-left border-collapse text-[10px] font-mono">
                  <thead>
                    <tr className="border-b border-slate-400 bg-slate-50 font-sans font-bold">
                      <th className="py-1 px-2 border-r border-slate-300">HSN/SAC</th>
                      <th className="py-1 px-2 border-r border-slate-300 text-right">Taxable Value</th>
                      <th className="py-1 px-2 border-r border-slate-300 text-right">CGST</th>
                      <th className="py-1 px-2 border-r border-slate-300 text-right">SGST</th>
                      <th className="py-1 px-2 border-r border-slate-300 text-right">IGST</th>
                      <th className="py-1 px-2 text-right">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {hsnTaxBreakup.map((h, idx) => (
                      <tr key={idx}>
                        <td className="py-1 px-2 border-r border-slate-300">{h.hsn}</td>
                        <td className="py-1 px-2 border-r border-slate-300 text-right">
                          {formatINR(h.taxable, '')}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-300 text-right">
                          {h.cgst > 0 ? `${formatINR(h.cgst, '')} (${h.gstRate / 2}%)` : '—'}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-300 text-right">
                          {h.sgst > 0 ? `${formatINR(h.sgst, '')} (${h.gstRate / 2}%)` : '—'}
                        </td>
                        <td className="py-1 px-2 border-r border-slate-300 text-right">
                          {h.igst > 0 ? `${formatINR(h.igst, '')} (${h.gstRate}%)` : '—'}
                        </td>
                        <td className="py-1 px-2 text-right font-bold">
                          {formatINR(round2(h.cgst + h.sgst + h.igst), '')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Terms & Signatory */}
            <div className="grid grid-cols-2 p-3 text-[10px]">
              <div className="space-y-1 text-slate-700 pr-4">
                <div className="font-bold text-slate-900">Terms &amp; Declaration</div>
                <p>
                  1. Goods once sold will not be taken back. 2. Interest @ 18% p.a. will be
                  charged if payment is not made within due date. 3. We declare that this invoice
                  shows the actual price of the goods described and that all particulars are true
                  and correct.
                </p>
              </div>
              <div className="text-right flex flex-col justify-between pl-4 border-l border-slate-300">
                <div className="font-bold text-[11px]">For {company.name}</div>
                <div className="pt-9 text-slate-700 font-medium">Authorised Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
