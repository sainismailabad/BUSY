import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  ArrowLeftRight,
  BookOpen,
  BookUser,
  Boxes,
  Building2,
  ChevronDown,
  ChevronRight,
  FileCheck2,
  FileSpreadsheet,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Package,
  Printer,
  ReceiptText,
  Scale,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { auth } from './firebase';
import {
  Account,
  ActiveScreen,
  Company,
  Item,
  Voucher,
} from './types/accounting';
import {
  fetchAccounts,
  fetchCompanies,
  fetchItems,
  fetchVouchers,
} from './services/accountingService';
import { computeLedgerBalances } from './utils/accountingEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { SearchableLedgerSelect } from './components/common/SearchableLedgerSelect';
import { CompanyManager } from './components/masters/CompanyManager';
import { AccountMaster } from './components/masters/AccountMaster';
import { ItemMaster } from './components/masters/ItemMaster';
import { InventoryVoucherForm } from './components/vouchers/InventoryVoucherForm';
import { AccountingVoucherForm } from './components/vouchers/AccountingVoucherForm';
import { GstInvoicePrintModal } from './components/vouchers/GstInvoicePrintModal';
import { DashboardSummary } from './components/reports/DashboardSummary';
import {
  DayBookReport,
  LedgerStatementReport,
  OutstandingReport,
} from './components/reports/BooksReports';
import {
  BalanceSheetReport,
  TradingPLReport,
  TrialBalanceReport,
} from './components/reports/FinalAccountsReports';
import {
  GstReportsView,
  StockStatusReport,
} from './components/reports/InventoryGstReports';

type TopMenuKey = 'company' | 'masters' | 'transactions' | 'display' | 'gst' | null;

function BusyDeskWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [screen, setScreen] = useState<ActiveScreen>('dashboard');
  const [openMenu, setOpenMenu] = useState<TopMenuKey>(null);
  const [ledgerAccountId, setLedgerAccountId] = useState<string | null>(null);
  const [editingVoucher, setEditingVoucher] = useState<Voucher | null>(null);
  const [printVoucher, setPrintVoucher] = useState<Voucher | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    company: true,
    masters: true,
    transactions: true,
    display: true,
  });

  const menuBarRef = useRef<HTMLDivElement | null>(null);

  const notify = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const activeCompany = useMemo(
    () => companies.find((c) => c.id === activeCompanyId) || null,
    [companies, activeCompanyId]
  );

  const balancesMap = useMemo(() => {
    const rows = computeLedgerBalances(accounts, vouchers);
    return new Map(rows.map((r) => [r.account.id, r]));
  }, [accounts, vouchers]);

  const loadCompanies = useCallback(
    async (selectId?: string) => {
      if (!user) return;
      setLoadingData(true);
      try {
        const list = await fetchCompanies(user.uid);
        setCompanies(list);
        if (selectId && list.some((c) => c.id === selectId)) {
          setActiveCompanyId(selectId);
        } else if (list.length > 0) {
          setActiveCompanyId((prev) =>
            prev && list.some((c) => c.id === prev) ? prev : list[0].id
          );
        } else {
          setActiveCompanyId(null);
          setScreen('companies');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [user]
  );

  const loadCompanyData = useCallback(async () => {
    if (!user || !activeCompanyId) {
      setAccounts([]);
      setItems([]);
      setVouchers([]);
      return;
    }
    setLoadingData(true);
    try {
      const [accs, itms, vchs] = await Promise.all([
        fetchAccounts(user.uid, activeCompanyId),
        fetchItems(user.uid, activeCompanyId),
        fetchVouchers(user.uid, activeCompanyId),
      ]);
      setAccounts(accs);
      setItems(itms);
      setVouchers(vchs);
    } finally {
      setLoadingData(false);
    }
  }, [user, activeCompanyId]);

  useEffect(() => {
    if (authReady && user) {
      void loadCompanies();
    }
  }, [authReady, user, loadCompanies]);

  useEffect(() => {
    if (authReady && user && activeCompanyId) {
      void loadCompanyData();
    }
  }, [authReady, user, activeCompanyId, loadCompanyData]);

  const navigate = useCallback((next: ActiveScreen) => {
    setScreen(next);
    setOpenMenu(null);
    if (!next.startsWith('voucher-')) {
      setEditingVoucher(null);
    }
  }, []);

  const openLedgerForAccount = useCallback((accountId: string) => {
    if (!accountId) return;
    setLedgerAccountId(accountId);
    setScreen('report-ledger');
    setOpenMenu(null);
  }, []);

  // Global BUSY Windows Function-Key Shortcuts (F4–F11, Alt+A, Alt+I, Alt+L, Esc)
  useEffect(() => {
    if (!activeCompany) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (printVoucher) {
          setPrintVoucher(null);
        } else if (openMenu) {
          setOpenMenu(null);
        } else {
          navigate('dashboard');
        }
        return;
      }
      if (e.key === 'F4') {
        e.preventDefault();
        navigate('voucher-contra');
      } else if (e.key === 'F5') {
        e.preventDefault();
        navigate('voucher-payment');
      } else if (e.key === 'F6') {
        e.preventDefault();
        navigate('voucher-receipt');
      } else if (e.key === 'F7') {
        e.preventDefault();
        navigate('voucher-journal');
      } else if (e.key === 'F8') {
        e.preventDefault();
        navigate('voucher-sales');
      } else if (e.key === 'F9') {
        e.preventDefault();
        navigate('voucher-purchase');
      } else if (e.key === 'F10' || (e.altKey && e.key.toLowerCase() === 'l')) {
        e.preventDefault();
        navigate('report-ledger');
      } else if (e.key === 'F11') {
        e.preventDefault();
        navigate('report-stock');
      } else if (e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        navigate('accounts');
      } else if (e.altKey && e.key.toLowerCase() === 'i') {
        e.preventDefault();
        navigate('items');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeCompany, navigate, printVoucher, openMenu]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#D9E2EC] flex items-center justify-center text-sm text-slate-700">
        Loading BusyDesk Accounting...
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const handleSignOut = async () => {
    await signOut(auth);
    setCompanies([]);
    setActiveCompanyId(null);
  };

  const toggleGroup = (key: string) => {
    setExpandedGroups((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const navItemClass = (target: ActiveScreen) =>
    `w-full pl-6 pr-3 py-1.5 text-left text-xs flex items-center justify-between transition-colors cursor-pointer whitespace-nowrap border-l-2 ${
      screen === target
        ? 'bg-[#FFF3CD] text-[#0F172A] font-bold border-[#16325C]'
        : 'text-slate-700 hover:bg-[#E2EAF4] border-transparent'
    }`;

  const fnKeyClass = (target: ActiveScreen) =>
    `w-full px-2.5 py-2 text-left border-b border-slate-300 text-xs transition-colors cursor-pointer flex items-center justify-between ${
      screen === target
        ? 'bg-[#16325C] text-white font-bold'
        : 'bg-[#F8FAFC] text-slate-800 hover:bg-[#FFF3CD]'
    }`;

  const printPartyAccount = printVoucher
    ? accounts.find((a) => a.id === printVoucher.partyAccountId)
    : undefined;

  return (
    <div className="print-scroll-reset h-screen w-screen flex flex-col overflow-hidden bg-[#D9E2EC] text-slate-900">
      {/* Main App Shell — hidden automatically when an A4 print modal is open */}
      <div className="app-shell-print-hide print-scroll-reset flex-1 flex flex-col overflow-hidden">
        {/* Top Bar — Authentic 3-Zone Windows Menu Bar Contract */}
        <header
          ref={menuBarRef}
          className="no-print h-11 bg-[#16325C] text-white px-4 flex items-center justify-between gap-8 border-b border-[#0B1D38] shrink-0 relative z-40"
        >
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => navigate(activeCompany ? 'dashboard' : 'companies')}
            className="font-display font-bold text-sm tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            BusyDesk Accounting
          </button>

          {/* Zone 2: Classic BUSY Windows Drop-Down Menus */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-100">
            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu(openMenu === 'company' ? null : 'company')}
                className="hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <span>
                  <span className="underline underline-offset-2">C</span>ompany
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {openMenu === 'company' && (
                <div className="absolute left-0 top-8 w-56 bg-white text-slate-900 border border-slate-400 shadow-lg py-1 z-50">
                  <button
                    type="button"
                    onClick={() => navigate('companies')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Open / Create Company
                  </button>
                  {activeCompany && (
                    <button
                      type="button"
                      onClick={() => navigate('dashboard')}
                      className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                    >
                      <span>Company Dashboard</span>
                      <span className="font-mono opacity-70">Esc</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                disabled={!activeCompany}
                onClick={() => setOpenMenu(openMenu === 'masters' ? null : 'masters')}
                className="hover:text-amber-300 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <span>
                  <span className="underline underline-offset-2">A</span>dministration
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {openMenu === 'masters' && activeCompany && (
                <div className="absolute left-0 top-8 w-60 bg-white text-slate-900 border border-slate-400 shadow-lg py-1 z-50">
                  <div className="px-3 py-1 text-[10px] font-bold text-slate-500 bg-slate-50 border-b border-slate-200">
                    Masters
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('accounts')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Account Master (Ledgers)</span>
                    <span className="font-mono opacity-70">Alt+A</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('items')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Item Master (Inventory)</span>
                    <span className="font-mono opacity-70">Alt+I</span>
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                disabled={!activeCompany}
                onClick={() =>
                  setOpenMenu(openMenu === 'transactions' ? null : 'transactions')
                }
                className="hover:text-amber-300 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <span>
                  <span className="underline underline-offset-2">T</span>ransactions
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {openMenu === 'transactions' && activeCompany && (
                <div className="absolute left-0 top-8 w-60 bg-white text-slate-900 border border-slate-400 shadow-lg py-1 z-50">
                  <button
                    type="button"
                    onClick={() => navigate('voucher-sales')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Sales (GST Invoice)</span>
                    <span className="font-mono opacity-70">F8</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('voucher-purchase')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Purchase Voucher</span>
                    <span className="font-mono opacity-70">F9</span>
                  </button>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => navigate('voucher-payment')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Payment</span>
                    <span className="font-mono opacity-70">F5</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('voucher-receipt')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Receipt</span>
                    <span className="font-mono opacity-70">F6</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('voucher-contra')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Contra</span>
                    <span className="font-mono opacity-70">F4</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('voucher-journal')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Journal</span>
                    <span className="font-mono opacity-70">F7</span>
                  </button>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => navigate('voucher-sales-return')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Sales Return (Credit Note)
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('voucher-purchase-return')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Purchase Return (Debit Note)
                  </button>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                disabled={!activeCompany}
                onClick={() => setOpenMenu(openMenu === 'display' ? null : 'display')}
                className="hover:text-amber-300 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 cursor-pointer"
              >
                <span>
                  <span className="underline underline-offset-2">D</span>isplay
                </span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </button>
              {openMenu === 'display' && activeCompany && (
                <div className="absolute left-0 top-8 w-60 bg-white text-slate-900 border border-slate-400 shadow-lg py-1 z-50">
                  <button
                    type="button"
                    onClick={() => navigate('report-ledger')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Account Books — Ledger</span>
                    <span className="font-mono opacity-70">F10</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('report-daybook')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Day Book Register
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('report-outstanding')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Outstanding Analysis
                  </button>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => navigate('report-trial-balance')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Trial Balance
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('report-pl')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Trading &amp; Profit &amp; Loss A/c
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('report-balance-sheet')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white cursor-pointer"
                  >
                    Balance Sheet
                  </button>
                  <div className="my-1 border-t border-slate-200" />
                  <button
                    type="button"
                    onClick={() => navigate('report-stock')}
                    className="w-full px-3 py-1.5 text-left hover:bg-[#16325C] hover:text-white flex justify-between cursor-pointer"
                  >
                    <span>Closing Stock Status</span>
                    <span className="font-mono opacity-70">F11</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!activeCompany}
              onClick={() => navigate('report-gst')}
              className="hover:text-amber-300 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="underline underline-offset-2">G</span>ST Returns
            </button>
          </nav>

          {/* Zone 3: Sign Out */}
          <button
            type="button"
            onClick={handleSignOut}
            className="px-3 py-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </header>

        {/* BUSY 21 Classic Workspace Toolbar Ribbon + Global Instant Ledger Search */}
        {activeCompany && (
          <div className="no-print bg-[#EDF2F7] border-b border-slate-300 px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0 relative z-30">
            <div className="flex items-center gap-1 overflow-x-auto text-xs">
              <button
                type="button"
                onClick={() => navigate('voucher-sales')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'voucher-sales'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <ReceiptText className="w-3.5 h-3.5" /> Sales
              </button>
              <button
                type="button"
                onClick={() => navigate('voucher-purchase')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'voucher-purchase'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <ReceiptText className="w-3.5 h-3.5" /> Purchase
              </button>
              <button
                type="button"
                onClick={() => navigate('voucher-payment')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'voucher-payment'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" /> Payment
              </button>
              <button
                type="button"
                onClick={() => navigate('voucher-receipt')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'voucher-receipt'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" /> Receipt
              </button>
              <div className="w-px h-5 bg-slate-300 mx-1" />
              <button
                type="button"
                onClick={() => navigate('report-ledger')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'report-ledger'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" /> Ledger
              </button>
              <button
                type="button"
                onClick={() => navigate('report-trial-balance')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'report-trial-balance'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" /> Trial Bal.
              </button>
              <button
                type="button"
                onClick={() => navigate('report-balance-sheet')}
                className={`px-2.5 py-1 border font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  screen === 'report-balance-sheet'
                    ? 'bg-[#16325C] text-white border-[#16325C]'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-[#FFF3CD]'
                }`}
              >
                <TrendingUp className="w-3.5 h-3.5" /> Bal. Sheet
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-2.5 py-1 border border-amber-500 bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print A4
              </button>
            </div>

            {/* Instant Global Ledger Search Box */}
            <div className="flex items-center gap-2 min-w-[280px] lg:w-80">
              <span className="text-[11px] font-bold text-[#16325C] whitespace-nowrap">
                Ledger Search:
              </span>
              <SearchableLedgerSelect
                accounts={accounts}
                balancesMap={balancesMap}
                value={screen === 'report-ledger' && ledgerAccountId ? ledgerAccountId : ''}
                onChange={(id) => openLedgerForAccount(id)}
                currencySymbol={activeCompany.currencySymbol}
                placeholder="Quick search any party / ledger..."
                compact
                className="flex-1"
              />
            </div>
          </div>
        )}

        {/* Main Desktop MDI Workspace */}
        <div className="print-scroll-reset flex-1 flex overflow-hidden">
          {/* Left Navigation Explorer (Collapsible BUSY Tree) */}
          <aside className="no-print w-60 bg-[#F4F7FA] border-r border-slate-300 flex flex-col shrink-0 overflow-y-auto">
            {/* Active Company Header */}
            <div className="p-2.5 bg-[#DCE5F0] border-b border-slate-300 space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600">
                Open Company Book
              </div>
              {companies.length > 0 ? (
                <select
                  value={activeCompanyId || ''}
                  onChange={(e) => {
                    setActiveCompanyId(e.target.value);
                    setScreen('dashboard');
                  }}
                  className="busy-input w-full px-2 py-1 text-xs font-bold bg-white border border-slate-400 text-slate-900"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.financialYear})
                    </option>
                  ))}
                </select>
              ) : (
                <div className="text-xs text-slate-600">No company open</div>
              )}
              {activeCompany && (
                <div className="text-[10px] font-mono text-slate-600 truncate">
                  GSTIN: {activeCompany.gstin || 'Unregistered'} · {activeCompany.state}
                </div>
              )}
            </div>

            {/* Classic Collapsible Folder Tree */}
            <div className="flex-1 py-1.5 space-y-1">
              {/* Company Folder */}
              <div>
                <button
                  type="button"
                  onClick={() => toggleGroup('company')}
                  className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[#16325C] hover:bg-slate-200/70 flex items-center gap-1.5 cursor-pointer"
                >
                  {expandedGroups.company ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                  <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                  <span>Company</span>
                </button>
                {expandedGroups.company && (
                  <div>
                    {activeCompany && (
                      <button
                        type="button"
                        onClick={() => navigate('dashboard')}
                        className={navItemClass('dashboard')}
                      >
                        <span className="flex items-center gap-2">
                          <LayoutDashboard className="w-3.5 h-3.5" /> Dashboard
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigate('companies')}
                      className={navItemClass('companies')}
                    >
                      <span className="flex items-center gap-2">
                        <Building2 className="w-3.5 h-3.5" /> Company Manager
                      </span>
                    </button>
                  </div>
                )}
              </div>

              {activeCompany && (
                <>
                  {/* Administration / Masters Folder */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleGroup('masters')}
                      className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[#16325C] hover:bg-slate-200/70 flex items-center gap-1.5 cursor-pointer"
                    >
                      {expandedGroups.masters ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Administration (Masters)</span>
                    </button>
                    {expandedGroups.masters && (
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate('accounts')}
                          className={navItemClass('accounts')}
                        >
                          <span className="flex items-center gap-2">
                            <BookUser className="w-3.5 h-3.5" /> Account Master
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">Alt+A</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('items')}
                          className={navItemClass('items')}
                        >
                          <span className="flex items-center gap-2">
                            <Package className="w-3.5 h-3.5" /> Item Master
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">Alt+I</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Transactions Folder */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleGroup('transactions')}
                      className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[#16325C] hover:bg-slate-200/70 flex items-center gap-1.5 cursor-pointer"
                    >
                      {expandedGroups.transactions ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Transactions</span>
                    </button>
                    {expandedGroups.transactions && (
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-sales')}
                          className={navItemClass('voucher-sales')}
                        >
                          <span className="flex items-center gap-2">
                            <ReceiptText className="w-3.5 h-3.5" /> Sales (GST)
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F8</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-purchase')}
                          className={navItemClass('voucher-purchase')}
                        >
                          <span className="flex items-center gap-2">
                            <ReceiptText className="w-3.5 h-3.5" /> Purchase
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F9</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-payment')}
                          className={navItemClass('voucher-payment')}
                        >
                          <span className="flex items-center gap-2">
                            <Wallet className="w-3.5 h-3.5" /> Payment
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F5</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-receipt')}
                          className={navItemClass('voucher-receipt')}
                        >
                          <span className="flex items-center gap-2">
                            <Wallet className="w-3.5 h-3.5" /> Receipt
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F6</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-contra')}
                          className={navItemClass('voucher-contra')}
                        >
                          <span className="flex items-center gap-2">
                            <ArrowLeftRight className="w-3.5 h-3.5" /> Contra
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F4</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-journal')}
                          className={navItemClass('voucher-journal')}
                        >
                          <span className="flex items-center gap-2">
                            <ArrowLeftRight className="w-3.5 h-3.5" /> Journal
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F7</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-sales-return')}
                          className={navItemClass('voucher-sales-return')}
                        >
                          <span className="flex items-center gap-2">
                            <ReceiptText className="w-3.5 h-3.5" /> Credit Note
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('voucher-purchase-return')}
                          className={navItemClass('voucher-purchase-return')}
                        >
                          <span className="flex items-center gap-2">
                            <ReceiptText className="w-3.5 h-3.5" /> Debit Note
                          </span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Display / Reports Folder */}
                  <div>
                    <button
                      type="button"
                      onClick={() => toggleGroup('display')}
                      className="w-full px-2.5 py-1.5 text-left text-xs font-bold text-[#16325C] hover:bg-slate-200/70 flex items-center gap-1.5 cursor-pointer"
                    >
                      {expandedGroups.display ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )}
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Display &amp; Reports</span>
                    </button>
                    {expandedGroups.display && (
                      <div>
                        <button
                          type="button"
                          onClick={() => navigate('report-ledger')}
                          className={navItemClass('report-ledger')}
                        >
                          <span className="flex items-center gap-2">
                            <BookOpen className="w-3.5 h-3.5" /> Account Ledger
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F10</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-daybook')}
                          className={navItemClass('report-daybook')}
                        >
                          <span className="flex items-center gap-2">
                            <FileSpreadsheet className="w-3.5 h-3.5" /> Day Book
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-trial-balance')}
                          className={navItemClass('report-trial-balance')}
                        >
                          <span className="flex items-center gap-2">
                            <Scale className="w-3.5 h-3.5" /> Trial Balance
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-pl')}
                          className={navItemClass('report-pl')}
                        >
                          <span className="flex items-center gap-2">
                            <TrendingUp className="w-3.5 h-3.5" /> Trading &amp; P&amp;L
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-balance-sheet')}
                          className={navItemClass('report-balance-sheet')}
                        >
                          <span className="flex items-center gap-2">
                            <Scale className="w-3.5 h-3.5" /> Balance Sheet
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-stock')}
                          className={navItemClass('report-stock')}
                        >
                          <span className="flex items-center gap-2">
                            <Boxes className="w-3.5 h-3.5" /> Stock Status
                          </span>
                          <span className="font-mono text-[10px] text-slate-500">F11</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-gst')}
                          className={navItemClass('report-gst')}
                        >
                          <span className="flex items-center gap-2">
                            <FileCheck2 className="w-3.5 h-3.5" /> GSTR-1 / 3B
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate('report-outstanding')}
                          className={navItemClass('report-outstanding')}
                        >
                          <span className="flex items-center gap-2">
                            <Wallet className="w-3.5 h-3.5" /> Outstanding
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <div className="p-2.5 border-t border-slate-300 bg-[#DCE5F0] text-[11px] text-slate-700 truncate">
              User: {user.email}
            </div>
          </aside>

          {/* Center Active Module Viewport */}
          <main className="print-scroll-reset flex-1 overflow-hidden p-2.5 flex flex-col min-w-0">
            {loadingData && companies.length === 0 ? (
              <div className="h-full bg-white border border-slate-300 flex items-center justify-center text-xs text-slate-500">
                Loading your company books...
              </div>
            ) : !activeCompany || screen === 'companies' ? (
              <CompanyManager
                uid={user.uid}
                companies={companies}
                activeCompany={activeCompany}
                onSelectCompany={(c) => {
                  setActiveCompanyId(c.id);
                  setScreen('dashboard');
                  notify(`Opened "${c.name}" (FY ${c.financialYear}).`);
                }}
                onRefreshCompanies={loadCompanies}
                onRefreshCompanyData={loadCompanyData}
                notify={notify}
              />
            ) : screen === 'dashboard' ? (
              <DashboardSummary
                uid={user.uid}
                company={activeCompany}
                accounts={accounts}
                items={items}
                vouchers={vouchers}
                onNavigate={navigate}
                onOpenLedger={openLedgerForAccount}
                onPrintVoucher={setPrintVoucher}
                onRefreshAll={async () => {
                  await loadCompanies(activeCompany.id);
                  await loadCompanyData();
                }}
                notify={notify}
              />
            ) : screen === 'accounts' ? (
              <AccountMaster
                uid={user.uid}
                company={activeCompany}
                accounts={accounts}
                vouchers={vouchers}
                onRefresh={loadCompanyData}
                onOpenLedger={openLedgerForAccount}
                notify={notify}
              />
            ) : screen === 'items' ? (
              <ItemMaster
                uid={user.uid}
                company={activeCompany}
                items={items}
                vouchers={vouchers}
                onRefresh={loadCompanyData}
                notify={notify}
              />
            ) : screen === 'voucher-sales' ||
              screen === 'voucher-purchase' ||
              screen === 'voucher-sales-return' ||
              screen === 'voucher-purchase-return' ? (
              <InventoryVoucherForm
                uid={user.uid}
                company={activeCompany}
                voucherType={
                  screen === 'voucher-sales'
                    ? 'Sales'
                    : screen === 'voucher-purchase'
                    ? 'Purchase'
                    : screen === 'voucher-sales-return'
                    ? 'SalesReturn'
                    : 'PurchaseReturn'
                }
                accounts={accounts}
                items={items}
                vouchers={vouchers}
                editingVoucher={editingVoucher}
                onClearEditing={() => setEditingVoucher(null)}
                onRefresh={loadCompanyData}
                onPrintVoucher={setPrintVoucher}
                notify={notify}
              />
            ) : screen === 'voucher-payment' ||
              screen === 'voucher-receipt' ||
              screen === 'voucher-contra' ||
              screen === 'voucher-journal' ? (
              <AccountingVoucherForm
                uid={user.uid}
                company={activeCompany}
                voucherType={
                  screen === 'voucher-payment'
                    ? 'Payment'
                    : screen === 'voucher-receipt'
                    ? 'Receipt'
                    : screen === 'voucher-contra'
                    ? 'Contra'
                    : 'Journal'
                }
                accounts={accounts}
                vouchers={vouchers}
                editingVoucher={editingVoucher}
                onClearEditing={() => setEditingVoucher(null)}
                onRefresh={loadCompanyData}
                notify={notify}
              />
            ) : screen === 'report-daybook' ? (
              <DayBookReport
                company={activeCompany}
                vouchers={vouchers}
                onPrintVoucher={setPrintVoucher}
                onRefresh={loadCompanyData}
                notify={notify}
              />
            ) : screen === 'report-ledger' ? (
              <LedgerStatementReport
                company={activeCompany}
                accounts={accounts}
                vouchers={vouchers}
                initialAccountId={ledgerAccountId}
                onPrintVoucher={setPrintVoucher}
              />
            ) : screen === 'report-outstanding' ? (
              <OutstandingReport
                company={activeCompany}
                accounts={accounts}
                vouchers={vouchers}
                onOpenLedger={openLedgerForAccount}
              />
            ) : screen === 'report-trial-balance' ? (
              <TrialBalanceReport
                company={activeCompany}
                accounts={accounts}
                vouchers={vouchers}
                onOpenLedger={openLedgerForAccount}
              />
            ) : screen === 'report-pl' ? (
              <TradingPLReport
                company={activeCompany}
                accounts={accounts}
                items={items}
                vouchers={vouchers}
              />
            ) : screen === 'report-balance-sheet' ? (
              <BalanceSheetReport
                company={activeCompany}
                accounts={accounts}
                items={items}
                vouchers={vouchers}
              />
            ) : screen === 'report-stock' ? (
              <StockStatusReport
                company={activeCompany}
                items={items}
                vouchers={vouchers}
              />
            ) : (
              <GstReportsView company={activeCompany} vouchers={vouchers} />
            )}
          </main>

          {/* Right Iconic BUSY Function-Key Shortcut Panel */}
          {activeCompany && (
            <aside className="no-print hidden xl:flex w-36 bg-[#DCE5F0] border-l border-slate-300 flex-col shrink-0">
              <div className="px-2.5 py-2 text-[11px] font-bold text-[#16325C] border-b border-slate-300 bg-[#CFDCEB]">
                Shortcut Keys
              </div>
              <div className="flex-1 overflow-y-auto">
                <button
                  type="button"
                  onClick={() => navigate('voucher-sales')}
                  className={fnKeyClass('voucher-sales')}
                >
                  <span className="font-mono font-bold">F8</span>
                  <span>Sales</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('voucher-purchase')}
                  className={fnKeyClass('voucher-purchase')}
                >
                  <span className="font-mono font-bold">F9</span>
                  <span>Purchase</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('voucher-payment')}
                  className={fnKeyClass('voucher-payment')}
                >
                  <span className="font-mono font-bold">F5</span>
                  <span>Payment</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('voucher-receipt')}
                  className={fnKeyClass('voucher-receipt')}
                >
                  <span className="font-mono font-bold">F6</span>
                  <span>Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('voucher-contra')}
                  className={fnKeyClass('voucher-contra')}
                >
                  <span className="font-mono font-bold">F4</span>
                  <span>Contra</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('voucher-journal')}
                  className={fnKeyClass('voucher-journal')}
                >
                  <span className="font-mono font-bold">F7</span>
                  <span>Journal</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('report-ledger')}
                  className={fnKeyClass('report-ledger')}
                >
                  <span className="font-mono font-bold">Alt+L</span>
                  <span>Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('report-stock')}
                  className={fnKeyClass('report-stock')}
                >
                  <span className="font-mono font-bold">F11</span>
                  <span>Stock</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('accounts')}
                  className={fnKeyClass('accounts')}
                >
                  <span className="font-mono font-bold">Alt+A</span>
                  <span>Accounts</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('items')}
                  className={fnKeyClass('items')}
                >
                  <span className="font-mono font-bold">Alt+I</span>
                  <span>Items</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="w-full px-2.5 py-2 text-left border-b border-slate-300 text-xs bg-amber-100 hover:bg-amber-200 text-slate-900 font-bold flex items-center justify-between cursor-pointer"
                >
                  <span className="font-mono">Ctrl+P</span>
                  <span>Print A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigate('dashboard')}
                  className={fnKeyClass('dashboard')}
                >
                  <span className="font-mono font-bold">Esc</span>
                  <span>Home</span>
                </button>
              </div>
            </aside>
          )}
        </div>
      </div>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`no-print fixed bottom-4 right-4 z-50 px-4 py-2.5 text-xs font-semibold shadow-md border ${
            toast.tone === 'error'
              ? 'bg-red-700 text-white border-red-800'
              : 'bg-[#16325C] text-white border-[#0B1D38]'
          }`}
        >
          {toast.msg}
        </div>
      )}

      {/* GST Invoice A4 Print Preview Modal */}
      {activeCompany && printVoucher && (
        <GstInvoicePrintModal
          company={activeCompany}
          voucher={printVoucher}
          partyAccount={printPartyAccount}
          onClose={() => setPrintVoucher(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BusyDeskWorkspace />
    </ErrorBoundary>
  );
}
