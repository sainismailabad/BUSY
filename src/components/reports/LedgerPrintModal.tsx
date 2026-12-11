import React, { useEffect } from 'react';
import { Printer, X } from 'lucide-react';
import { Account, Company } from '../../types/accounting';
import { LedgerStatementResult } from '../../utils/accountingEngine';
import {
  amountToIndianWords,
  formatDisplayDate,
  formatINR,
} from '../../utils/indianAccounting';

interface Props {
  company: Company;
  account: Account;
  statement: LedgerStatementResult;
  fromDate: string;
  toDate: string;
  searchFilter?: string;
  onClose: () => void;
}

export const LedgerPrintModal: React.FC<Props> = ({
  company,
  account,
  statement,
  fromDate,
  toDate,
  searchFilter,
  onClose,
}) => {
  useEffect(() => {
    document.body.classList.add('printing-modal');
    return () => {
      document.body.classList.remove('printing-modal');
    };
  }, []);

  return (
    <div className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 overflow-auto">
      <div className="print-modal-frame bg-white w-full max-w-4xl border border-slate-400 shadow-xl flex flex-col max-h-[92vh]">
        {/* Modal Action Header */}
        <div className="no-print px-4 py-2.5 bg-[#16325C] text-white flex items-center justify-between">
          <div>
            <span className="font-display text-sm font-bold">
              A4 Print Preview — Account Ledger ({account.name})
            </span>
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
            {/* Company Title Header */}
            <div className="border-b border-slate-900 p-3.5 text-center">
              <div className="font-display text-lg font-bold tracking-tight uppercase">
                {company.name}
              </div>
              {company.address && <div className="text-[11px] mt-0.5">{company.address}</div>}
              <div className="text-[11px] font-mono mt-0.5">
                GSTIN: {company.gstin || 'Unregistered'} | State: {company.state} ({company.stateCode})
                {company.phone ? ` | Ph: ${company.phone}` : ''}
              </div>
              <div className="mt-2 pt-1.5 border-t border-slate-300 font-display text-sm font-bold">
                ACCOUNT LEDGER STATEMENT
              </div>
              <div className="text-[11px] text-slate-700 font-mono">
                Period: {formatDisplayDate(fromDate)} to {formatDisplayDate(toDate)} (F.Y. {company.financialYear})
                {searchFilter ? ` | Filter: "${searchFilter}"` : ''}
              </div>
            </div>

            {/* Party Details Strip */}
            <div className="border-b border-slate-900 px-3.5 py-2.5 bg-slate-50 flex flex-wrap justify-between gap-2">
              <div className="space-y-0.5">
                <div className="font-bold text-sm">{account.name}</div>
                <div className="text-[11px] text-slate-700">
                  Group: {account.group}
                  {account.address ? ` · ${account.address}` : ''}
                </div>
              </div>
              <div className="text-right font-mono text-[11px] space-y-0.5">
                <div>GSTIN: {account.gstin || 'Unregistered'}</div>
                {account.phone && <div>Phone: {account.phone}</div>}
              </div>
            </div>

            {/* Statement Table */}
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-slate-100 border-b border-slate-900 font-bold">
                  <th className="py-1.5 px-2 border-r border-slate-400 w-20">Date</th>
                  <th className="py-1.5 px-2 border-r border-slate-400 w-20">Type</th>
                  <th className="py-1.5 px-2 border-r border-slate-400 w-28">Vch / Bill No.</th>
                  <th className="py-1.5 px-2 border-r border-slate-400">Particulars &amp; Narration</th>
                  <th className="py-1.5 px-2 border-r border-slate-400 w-24 text-right">Debit ({company.currencySymbol})</th>
                  <th className="py-1.5 px-2 border-r border-slate-400 w-24 text-right">Credit ({company.currencySymbol})</th>
                  <th className="py-1.5 px-2 w-28 text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300">
                <tr className="font-semibold bg-slate-50/70">
                  <td className="py-1.5 px-2 border-r border-slate-300 font-mono">
                    {formatDisplayDate(fromDate)}
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-300">Op. Bal</td>
                  <td className="py-1.5 px-2 border-r border-slate-300">—</td>
                  <td className="py-1.5 px-2 border-r border-slate-300">Opening Balance b/f</td>
                  <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono">
                    {statement.openingType === 'Dr' ? formatINR(statement.openingBalance, '') : ''}
                  </td>
                  <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono">
                    {statement.openingType === 'Cr' ? formatINR(statement.openingBalance, '') : ''}
                  </td>
                  <td className="py-1.5 px-2 text-right font-mono">
                    {formatINR(statement.openingBalance, '')} {statement.openingType}
                  </td>
                </tr>

                {statement.rows.map((r, i) => (
                  <tr key={`${r.voucherId}_${i}`}>
                    <td className="py-1.5 px-2 border-r border-slate-300 font-mono">
                      {formatDisplayDate(r.date)}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300">{r.voucherType}</td>
                    <td className="py-1.5 px-2 border-r border-slate-300 font-mono font-medium">
                      {r.voucherNo}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300">
                      <div className="font-medium">{r.particulars}</div>
                      {r.narration && (
                        <div className="text-[10px] text-slate-600">{r.narration}</div>
                      )}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono">
                      {r.debit > 0 ? formatINR(r.debit, '') : ''}
                    </td>
                    <td className="py-1.5 px-2 border-r border-slate-300 text-right font-mono">
                      {r.credit > 0 ? formatINR(r.credit, '') : ''}
                    </td>
                    <td className="py-1.5 px-2 text-right font-mono font-semibold">
                      {formatINR(r.runningBalance, '')} {r.runningType}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-900 bg-slate-100 font-bold font-mono">
                  <td colSpan={4} className="py-2 px-2 border-r border-slate-400 font-sans">
                    Period Totals &amp; Closing Balance
                  </td>
                  <td className="py-2 px-2 border-r border-slate-400 text-right">
                    {formatINR(statement.totalDebit, '')}
                  </td>
                  <td className="py-2 px-2 border-r border-slate-400 text-right">
                    {formatINR(statement.totalCredit, '')}
                  </td>
                  <td className="py-2 px-2 text-right">
                    {formatINR(statement.closingBalance, company.currencySymbol)}{' '}
                    {statement.closingType}
                  </td>
                </tr>
              </tfoot>
            </table>

            {/* Closing Balance in Words & Signatory */}
            <div className="border-t border-slate-900 p-3 flex items-end justify-between gap-4">
              <div className="space-y-1">
                <div className="text-[11px]">
                  <span className="text-slate-600">Closing Balance in Words: </span>
                  <span className="font-bold">
                    {amountToIndianWords(statement.closingBalance)} ({statement.closingType})
                  </span>
                </div>
                <div className="text-[10px] text-slate-500">
                  E. &amp; O.E. · Subject to realization of cheques · Computer generated statement.
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-semibold text-[11px]">For {company.name}</div>
                <div className="pt-8 text-[10px] text-slate-600">Authorised Signatory</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
