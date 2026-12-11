import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { BookOpen, Calculator, FileSpreadsheet, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

export const AuthScreen: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setLoading(true);
    setError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#DDE6F0] flex flex-col justify-between">
      {/* Classic Windows Top Title Strip */}
      <div className="bg-[#16325C] text-white px-5 py-2.5 flex items-center justify-between border-b border-[#0E2240]">
        <div className="flex items-center gap-2.5">
          <div className="w-6 h-6 bg-[#F59E0B] text-[#0F172A] font-display font-bold text-xs flex items-center justify-center">
            BD
          </div>
          <span className="font-display font-semibold text-sm tracking-tight">
            BusyDesk Accounting
          </span>
        </div>
        <span className="text-xs text-slate-300">Indian GST &amp; Financial Accounting Suite</span>
      </div>

      {/* Centered Desktop Window Login Dialog */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-4xl bg-white border border-slate-300 shadow-sm grid grid-cols-1 md:grid-cols-12">
          {/* Left Desktop Software Overview Panel */}
          <div className="md:col-span-7 bg-[#1B3A6B] text-white p-8 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="text-xs font-medium text-amber-300 tracking-wide">
                Desktop-Grade Business Accounting
              </div>
              <h1 className="font-display text-3xl font-bold leading-tight text-balance">
                Complete GST Billing, Inventory &amp; Double-Entry Books
              </h1>
              <p className="text-sm text-slate-200 leading-relaxed">
                Designed for Indian traders, wholesalers, and accountants who rely on fast
                keyboard-driven voucher entry, instant Trial Balance, Profit &amp; Loss, Balance
                Sheet, and GSTR-1 / GSTR-3B reporting.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-8 border-t border-white/15 mt-8">
              <div className="space-y-1">
                <Calculator className="w-4 h-4 text-amber-300" />
                <div className="text-xs font-semibold">GST Invoicing</div>
                <p className="text-xs text-slate-300">Auto CGST, SGST, IGST &amp; A4 Tax Invoice print</p>
              </div>
              <div className="space-y-1">
                <BookOpen className="w-4 h-4 text-amber-300" />
                <div className="text-xs font-semibold">Final Accounts</div>
                <p className="text-xs text-slate-300">Live Ledger, Trial Balance, P&amp;L &amp; Balance Sheet</p>
              </div>
              <div className="space-y-1">
                <FileSpreadsheet className="w-4 h-4 text-amber-300" />
                <div className="text-xs font-semibold">Cloud Synced</div>
                <p className="text-xs text-slate-300">Multi-company books backed up securely per user</p>
              </div>
            </div>
          </div>

          {/* Right Authentication Pane */}
          <div className="md:col-span-5 p-8 flex flex-col justify-between bg-[#F8FAFC]">
            <div className="space-y-6">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Open Accounting Workspace
                </h2>
                <p className="text-xs text-slate-600 mt-1">
                  Sign in with your Google account to access your private company books and vouchers.
                </p>
              </div>

              {error && (
                <div className="p-3 bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-2.5 px-4 bg-[#1B3A6B] hover:bg-[#142D54] disabled:opacity-60 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2.5 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>{loading ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              <div className="text-xs text-slate-500 space-y-1.5 pt-2 border-t border-slate-200">
                <div className="font-semibold text-slate-700">Keyboard Shortcuts Included</div>
                <div className="flex justify-between">
                  <span>Sales / Purchase Voucher</span>
                  <span className="font-mono text-slate-700">F8 / F9</span>
                </div>
                <div className="flex justify-between">
                  <span>Payment / Receipt / Contra</span>
                  <span className="font-mono text-slate-700">F5 / F6 / F4</span>
                </div>
                <div className="flex justify-between">
                  <span>Ledger / Stock Status</span>
                  <span className="font-mono text-slate-700">F10 / F11</span>
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-400 pt-6">
              Your company data is isolated strictly to your verified account.
            </div>
          </div>
        </div>
      </div>

      {/* Clean Footer */}
      <div className="px-5 py-2 text-xs text-slate-600 border-t border-slate-300 bg-[#E8EEF5] flex items-center justify-between">
        <span>BusyDesk Accounting</span>
        <span>Double-Entry Financial &amp; GST Accounting</span>
      </div>
    </div>
  );
};
