import React, { useMemo, useState } from 'react';
import { Boxes, Download, FileCheck2, Printer } from 'lucide-react';
import { Company, Item, Voucher } from '../../types/accounting';
import { computeGSTSummary, computeStockSummary } from '../../utils/accountingEngine';
import {
  exportToCsv,
  formatDisplayDate,
  formatINR,
  formatNum,
  round2,
} from '../../utils/indianAccounting';

/* ============================================================================
 * 1. STOCK STATUS & VALUATION REPORT (F11)
 * ========================================================================== */
interface StockProps {
  company: Company;
  items: Item[];
  vouchers: Voucher[];
}

export const StockStatusReport: React.FC<StockProps> = ({
  company,
  items,
  vouchers,
}) => {
  const rows = useMemo(() => computeStockSummary(items, vouchers), [items, vouchers]);
  const totalValue = useMemo(
    () => round2(rows.reduce((s, r) => s + r.closingValue, 0)),
    [rows]
  );

  const handleExport = () => {
    exportToCsv(
      `stock_status_${company.financialYear}.csv`,
      ['Item', 'HSN', 'Unit', 'Opening Qty', 'Inward Qty', 'Outward Qty', 'Closing Qty', 'Avg Rate', 'Closing Value'],
      rows.map((r) => [
        r.item.name,
        r.item.hsnCode,
        r.item.unit,
        r.openingQty,
        r.inwardQty,
        r.outwardQty,
        r.closingQty,
        r.avgRate,
        r.closingValue,
      ])
    );
  };

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Boxes className="w-4 h-4 text-[#16325C]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Closing Stock Status &amp; Valuation (F11)
          </h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print A4
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="px-2.5 py-1 bg-[#16325C] text-white hover:bg-[#102647] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> CSV
          </button>
        </div>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold">
          CLOSING STOCK STATUS &amp; VALUATION — F.Y. {company.financialYear}
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="sticky top-0 bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
            <tr>
              <th className="py-2 px-3">Item Name</th>
              <th className="py-2 px-3">HSN</th>
              <th className="py-2 px-3 text-right">Opening Qty</th>
              <th className="py-2 px-3 text-right">Inward Qty</th>
              <th className="py-2 px-3 text-right">Outward Qty</th>
              <th className="py-2 px-3 text-right">Closing Qty</th>
              <th className="py-2 px-3 text-right">Avg Rate</th>
              <th className="py-2 px-3 text-right">Closing Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {rows.map((r) => (
              <tr key={r.item.id} className="hover:bg-slate-50">
                <td className="py-2 px-3">
                  <div className="font-semibold text-slate-900">{r.item.name}</div>
                  <div className="text-[11px] text-slate-500">
                    {r.item.group} · GST {r.item.gstRate}%
                    {r.isLowStock ? ' · Low Stock' : ''}
                  </div>
                </td>
                <td className="py-2 px-3 font-mono text-slate-600">
                  {r.item.hsnCode || '—'}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatNum(r.openingQty, 0)} {r.item.unit}
                </td>
                <td className="py-2 px-3 text-right font-mono text-emerald-700">
                  {r.inwardQty > 0 ? `+${formatNum(r.inwardQty, 0)}` : '0'}
                </td>
                <td className="py-2 px-3 text-right font-mono text-amber-700">
                  {r.outwardQty > 0 ? `-${formatNum(r.outwardQty, 0)}` : '0'}
                </td>
                <td
                  className={`py-2 px-3 text-right font-mono font-bold ${
                    r.isLowStock ? 'text-red-700' : 'text-slate-900'
                  }`}
                >
                  {formatNum(r.closingQty, 0)} {r.item.unit}
                </td>
                <td className="py-2 px-3 text-right font-mono">
                  {formatINR(r.avgRate, company.currencySymbol)}
                </td>
                <td className="py-2 px-3 text-right font-mono font-semibold text-slate-900">
                  {formatINR(r.closingValue, company.currencySymbol)}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-slate-500">
                  No inventory items configured yet.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr className="bg-[#F8FAFC] border-t-2 border-slate-400 font-bold text-slate-900">
              <td colSpan={7} className="py-2.5 px-3">
                Total Closing Inventory Valuation ({rows.length} items)
              </td>
              <td className="py-2.5 px-3 text-right font-mono text-[#1B3A6B]">
                {formatINR(totalValue, company.currencySymbol)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. GST RETURNS — GSTR-1 & GSTR-3B SUMMARY
 * ========================================================================== */
interface GstProps {
  company: Company;
  vouchers: Voucher[];
}

export const GstReportsView: React.FC<GstProps> = ({ company, vouchers }) => {
  const [tab, setTab] = useState<'gstr1' | 'gstr3b' | 'hsn'>('gstr1');
  const gst = useMemo(() => computeGSTSummary(vouchers), [vouchers]);

  const handleExportGstr1 = () => {
    exportToCsv(
      `gstr1_${company.financialYear}.csv`,
      ['Type', 'Invoice No', 'Date', 'Party Name', 'Party GSTIN', 'Supply Type', 'Taxable Value', 'CGST', 'SGST', 'IGST', 'Invoice Total'],
      [...gst.b2bInvoices, ...gst.b2cInvoices].map((v) => [
        v.partyGstin ? 'B2B' : 'B2C',
        v.voucherNo,
        v.date,
        v.partyName,
        v.partyGstin || 'Unregistered',
        v.supplyType,
        v.subTotal,
        v.cgstTotal,
        v.sgstTotal,
        v.igstTotal,
        v.grandTotal,
      ])
    );
  };

  return (
    <div className="print-scroll-reset h-full flex flex-col bg-white border border-slate-300 overflow-hidden">
      <div className="no-print px-4 py-2.5 bg-[#E8EEF5] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileCheck2 className="w-4 h-4 text-[#16325C]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            GST Statutory Returns — GSTR-1 &amp; GSTR-3B
          </h2>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center gap-1 p-0.5 bg-slate-300/60">
            <button
              type="button"
              onClick={() => setTab('gstr1')}
              className={`px-3 py-1 font-semibold cursor-pointer ${
                tab === 'gstr1' ? 'bg-white text-[#16325C]' : 'text-slate-700'
              }`}
            >
              GSTR-1 (Sales)
            </button>
            <button
              type="button"
              onClick={() => setTab('gstr3b')}
              className={`px-3 py-1 font-semibold cursor-pointer ${
                tab === 'gstr3b' ? 'bg-white text-[#16325C]' : 'text-slate-700'
              }`}
            >
              GSTR-3B Summary
            </button>
            <button
              type="button"
              onClick={() => setTab('hsn')}
              className={`px-3 py-1 font-semibold cursor-pointer ${
                tab === 'hsn' ? 'bg-white text-[#16325C]' : 'text-slate-700'
              }`}
            >
              HSN Summary
            </button>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" /> Print A4
          </button>
          <button
            type="button"
            onClick={handleExportGstr1}
            className="px-2.5 py-1 bg-[#16325C] text-white hover:bg-[#102647] font-semibold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
        </div>
      </div>

      <div className="hidden print:block text-center border-b border-slate-900 pb-2 mb-2">
        <div className="font-display text-base font-bold uppercase">{company.name}</div>
        <div className="text-xs font-bold uppercase">
          GST REPORT ({tab.toUpperCase()}) — GSTIN: {company.gstin || 'Unregistered'} — F.Y. {company.financialYear}
        </div>
      </div>

      <div className="print-scroll-reset flex-1 overflow-auto p-4 space-y-4">
        {tab === 'gstr1' && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-4 border border-slate-300 divide-y sm:divide-y-0 sm:divide-x divide-slate-300 bg-[#FAFBFD] text-xs">
              <div className="p-3">
                <div className="text-slate-500">B2B Registered Invoices</div>
                <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
                  {gst.b2bInvoices.length}
                </div>
              </div>
              <div className="p-3">
                <div className="text-slate-500">B2C Unregistered Invoices</div>
                <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
                  {gst.b2cInvoices.length}
                </div>
              </div>
              <div className="p-3">
                <div className="text-slate-500">Credit Notes (Returns)</div>
                <div className="font-mono text-base font-bold text-slate-900 mt-0.5">
                  {gst.creditNotes.length}
                </div>
              </div>
              <div className="p-3">
                <div className="text-slate-500">Total Outward Tax</div>
                <div className="font-mono text-base font-bold text-[#1B3A6B] mt-0.5">
                  {formatINR(
                    round2(gst.outwardCgst + gst.outwardSgst + gst.outwardIgst),
                    company.currencySymbol
                  )}
                </div>
              </div>
            </div>

            <div className="border border-slate-300 overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                    <th className="py-2 px-3">Category</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Invoice No.</th>
                    <th className="py-2 px-3">Customer</th>
                    <th className="py-2 px-3">GSTIN</th>
                    <th className="py-2 px-3 text-right">Taxable</th>
                    <th className="py-2 px-3 text-right">CGST</th>
                    <th className="py-2 px-3 text-right">SGST</th>
                    <th className="py-2 px-3 text-right">IGST</th>
                    <th className="py-2 px-3 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {[...gst.b2bInvoices, ...gst.b2cInvoices].map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-semibold text-[#1B3A6B]">
                        {v.partyGstin ? 'B2B' : 'B2C'}
                      </td>
                      <td className="py-2 px-3 font-mono">{formatDisplayDate(v.date)}</td>
                      <td className="py-2 px-3 font-mono font-semibold">{v.voucherNo}</td>
                      <td className="py-2 px-3">{v.partyName}</td>
                      <td className="py-2 px-3 font-mono text-slate-600">
                        {v.partyGstin || 'Unregistered'}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatINR(v.subTotal, '')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatINR(v.cgstTotal, '')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatINR(v.sgstTotal, '')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono">
                        {formatINR(v.igstTotal, '')}
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-semibold">
                        {formatINR(v.grandTotal, '')}
                      </td>
                    </tr>
                  ))}
                  {gst.b2bInvoices.length + gst.b2cInvoices.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-500">
                        No outward GST invoices posted yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'gstr3b' && (
          <div className="border border-slate-300 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                  <th className="py-2.5 px-3">GSTR-3B Section / Nature of Supply</th>
                  <th className="py-2.5 px-3 text-right">Taxable Value</th>
                  <th className="py-2.5 px-3 text-right">IGST</th>
                  <th className="py-2.5 px-3 text-right">CGST</th>
                  <th className="py-2.5 px-3 text-right">SGST</th>
                  <th className="py-2.5 px-3 text-right">Total Tax</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                <tr className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-sans font-semibold text-slate-900">
                    3.1(a) Outward Taxable Supplies (Net of Credit Notes)
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(gst.outwardTaxable, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(gst.outwardIgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(gst.outwardCgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(gst.outwardSgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold">
                    {formatINR(
                      round2(gst.outwardIgst + gst.outwardCgst + gst.outwardSgst),
                      company.currencySymbol
                    )}
                  </td>
                </tr>
                <tr className="hover:bg-slate-50">
                  <td className="py-2.5 px-3 font-sans font-semibold text-emerald-800">
                    4(A) Eligible Input Tax Credit (Purchases Net of Debit Notes)
                  </td>
                  <td className="py-2.5 px-3 text-right">
                    {formatINR(gst.itcTaxable, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {formatINR(gst.itcIgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {formatINR(gst.itcCgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right text-emerald-700">
                    {formatINR(gst.itcSgst, company.currencySymbol)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-700">
                    {formatINR(
                      round2(gst.itcIgst + gst.itcCgst + gst.itcSgst),
                      company.currencySymbol
                    )}
                  </td>
                </tr>
                <tr className="bg-[#F8FAFC] border-t-2 border-slate-400 font-bold text-slate-900">
                  <td className="py-3 px-3 font-sans">
                    Net GST Payable / (Excess ITC Carryforward)
                  </td>
                  <td className="py-3 px-3 text-right">—</td>
                  <td className="py-3 px-3 text-right">
                    {formatINR(gst.netIgstPayable, company.currencySymbol)}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatINR(gst.netCgstPayable, company.currencySymbol)}
                  </td>
                  <td className="py-3 px-3 text-right">
                    {formatINR(gst.netSgstPayable, company.currencySymbol)}
                  </td>
                  <td className="py-3 px-3 text-right text-[#1B3A6B]">
                    {formatINR(gst.totalNetPayable, company.currencySymbol)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {tab === 'hsn' && (
          <div className="border border-slate-300 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                  <th className="py-2 px-3">HSN / SAC Code</th>
                  <th className="py-2 px-3 text-right">Total Qty</th>
                  <th className="py-2 px-3 text-right">Taxable Value</th>
                  <th className="py-2 px-3 text-right">CGST</th>
                  <th className="py-2 px-3 text-right">SGST</th>
                  <th className="py-2 px-3 text-right">IGST</th>
                  <th className="py-2 px-3 text-right">Total GST</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-mono">
                {gst.hsnSummary.map((h) => (
                  <tr key={h.hsnCode} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-semibold text-slate-900">{h.hsnCode}</td>
                    <td className="py-2 px-3 text-right">{formatNum(h.qty, 0)}</td>
                    <td className="py-2 px-3 text-right">
                      {formatINR(h.taxableValue, company.currencySymbol)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {formatINR(h.cgst, company.currencySymbol)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {formatINR(h.sgst, company.currencySymbol)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      {formatINR(h.igst, company.currencySymbol)}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-[#1B3A6B]">
                      {formatINR(h.totalTax, company.currencySymbol)}
                    </td>
                  </tr>
                ))}
                {gst.hsnSummary.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center font-sans text-slate-500">
                      No HSN-coded sales recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
