import React, { useMemo, useState } from 'react';
import { BookUser, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  Account,
  ACCOUNT_GROUPS,
  AccountGroup,
  Company,
  Voucher,
} from '../../types/accounting';
import {
  AccountInput,
  deleteAccount,
  saveAccount,
} from '../../services/accountingService';
import { computeLedgerBalances } from '../../utils/accountingEngine';
import { formatINR, INDIAN_STATES } from '../../utils/indianAccounting';

interface Props {
  uid: string;
  company: Company;
  accounts: Account[];
  vouchers: Voucher[];
  onRefresh: () => Promise<void>;
  onOpenLedger: (accountId: string) => void;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

const CORE_IDS = new Set([
  'acc_cash',
  'acc_sales',
  'acc_purchase',
  'acc_cgst',
  'acc_sgst',
  'acc_igst',
  'acc_roundoff',
  'acc_capital',
]);

export const AccountMaster: React.FC<Props> = ({
  uid,
  company,
  accounts,
  vouchers,
  onRefresh,
  onOpenLedger,
  notify,
}) => {
  const emptyForm = (): AccountInput => ({
    name: '',
    alias: '',
    group: 'Sundry Debtors',
    openingBalance: 0,
    openingType: 'Dr',
    gstin: '',
    state: company.state,
    stateCode: company.stateCode,
    phone: '',
    address: '',
    creditLimit: 0,
  });

  const [form, setForm] = useState<AccountInput>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [groupFilter, setGroupFilter] = useState<string>('ALL');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const balances = useMemo(() => {
    const rows = computeLedgerBalances(accounts, vouchers);
    return new Map(rows.map((r) => [r.account.id, r]));
  }, [accounts, vouchers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((a) => {
      if (groupFilter !== 'ALL' && a.group !== groupFilter) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.alias.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.gstin.toLowerCase().includes(q)
      );
    });
  }, [accounts, search, groupFilter]);

  const handleGroupChange = (group: AccountGroup) => {
    const defaultCr: AccountGroup[] = [
      'Sundry Creditors',
      'Sales Accounts',
      'Direct Incomes',
      'Indirect Incomes',
      'Duties & Taxes',
      'Capital Account',
      'Current Liabilities',
      'Loans (Liability)',
    ];
    setForm((prev) => ({
      ...prev,
      group,
      openingType: defaultCr.includes(group) ? 'Cr' : 'Dr',
    }));
  };

  const handleStateChange = (stateCode: string) => {
    const st = INDIAN_STATES.find((s) => s.code === stateCode);
    setForm((prev) => ({
      ...prev,
      stateCode,
      state: st ? st.name : '',
    }));
  };

  const handleEdit = (acc: Account) => {
    setEditingId(acc.id);
    setError(null);
    setForm({
      name: acc.name,
      alias: acc.alias,
      group: acc.group,
      openingBalance: acc.openingBalance,
      openingType: acc.openingType,
      gstin: acc.gstin,
      state: acc.state,
      stateCode: acc.stateCode,
      phone: acc.phone,
      address: acc.address,
      creditLimit: acc.creditLimit,
    });
  };

  const handleReset = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveAccount(uid, company.id, form, editingId ?? undefined);
      await onRefresh();
      notify(editingId ? `Account "${form.name}" modified.` : `Account "${form.name}" created.`);
      handleReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save account.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (acc: Account) => {
    if (CORE_IDS.has(acc.id)) {
      notify('System core ledgers cannot be deleted.', 'error');
      return;
    }
    const used = vouchers.some((v) =>
      v.entries.some((e) => e.accountId === acc.id)
    );
    if (used) {
      notify('Cannot delete an account that has posted voucher entries.', 'error');
      setConfirmDeleteId(null);
      return;
    }
    try {
      await deleteAccount(company.id, acc.id);
      setConfirmDeleteId(null);
      await onRefresh();
      notify(`Account "${acc.name}" deleted.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300">
      <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookUser className="w-4 h-4 text-[#1B3A6B]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Account Master (Ledgers &amp; Parties)
          </h2>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ledger, alias, GSTIN..."
              className="pl-8 pr-3 py-1 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none w-52"
            />
          </div>
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="px-2 py-1 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
          >
            <option value="ALL">All Groups ({accounts.length})</option>
            {ACCOUNT_GROUPS.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex-1 overflow-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Accounts Grid */}
        <div className="lg:col-span-7 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold z-10">
              <tr>
                <th className="py-2 px-3">Account Name</th>
                <th className="py-2 px-3">Group</th>
                <th className="py-2 px-3">GSTIN</th>
                <th className="py-2 px-3 text-right">Closing Bal.</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((acc) => {
                const bal = balances.get(acc.id);
                return (
                  <tr
                    key={acc.id}
                    className={`hover:bg-blue-50/50 ${
                      editingId === acc.id ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <td className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => onOpenLedger(acc.id)}
                        className="font-semibold text-[#1B3A6B] hover:underline text-left cursor-pointer"
                      >
                        {acc.name}
                      </button>
                      {acc.alias && (
                        <span className="ml-1.5 text-[11px] text-slate-500 font-mono">
                          ({acc.alias})
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-slate-600">{acc.group}</td>
                    <td className="py-2 px-3 font-mono text-slate-600">
                      {acc.gstin || '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums font-medium">
                      {bal && bal.closingAmount > 0 ? (
                        <span
                          className={
                            bal.closingType === 'Dr' ? 'text-slate-900' : 'text-emerald-700'
                          }
                        >
                          {formatINR(bal.closingAmount, company.currencySymbol)} {bal.closingType}
                        </span>
                      ) : (
                        <span className="text-slate-400">0.00</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(acc)}
                          title="Modify Account"
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {!CORE_IDS.has(acc.id) &&
                          (confirmDeleteId === acc.id ? (
                            <button
                              type="button"
                              onClick={() => handleDelete(acc)}
                              className="px-2 py-0.5 bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Delete?
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(acc.id)}
                              title="Delete Account"
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          ))}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    No matching accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Right: Add / Modify Account Form */}
        <div className="lg:col-span-5 p-4 bg-[#FAFBFD] overflow-auto">
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-200">
            <h3 className="font-display text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#1B3A6B]" />
              {editingId ? 'Modify Account Master' : 'Add Account Master'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                New Account
              </button>
            )}
          </div>

          {error && (
            <div className="mb-3 p-2.5 bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Account Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Gupta Hardware Traders"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Alias / Code</label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.alias}
                  onChange={(e) => setForm({ ...form, alias: e.target.value })}
                  placeholder="GUPTA"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Under Group *</label>
              <select
                value={form.group}
                onChange={(e) => handleGroupChange(e.target.value as AccountGroup)}
                className="w-full px-2 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
              >
                {ACCOUNT_GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">
                  Opening Balance ({company.currencySymbol})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.openingBalance}
                  onChange={(e) =>
                    setForm({ ...form, openingBalance: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Dr / Cr</label>
                <select
                  value={form.openingType}
                  onChange={(e) =>
                    setForm({ ...form, openingType: e.target.value as 'Dr' | 'Cr' })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                >
                  <option value="Dr">Dr</option>
                  <option value="Cr">Cr</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Party GSTIN (Optional)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) =>
                    setForm({ ...form, gstin: e.target.value.toUpperCase() })
                  }
                  placeholder="07AABCS1429B1Z5"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono uppercase focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State</label>
                <select
                  value={form.stateCode}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                >
                  <option value="">-- Select State --</option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} - {st.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mobile / Phone</label>
                <input
                  type="text"
                  maxLength={25}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Credit Limit ({company.currencySymbol})
                </label>
                <input
                  type="number"
                  min={0}
                  step="100"
                  value={form.creditLimit}
                  onChange={(e) =>
                    setForm({ ...form, creditLimit: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Billing Address</label>
              <textarea
                rows={2}
                maxLength={300}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-[#1B3A6B] hover:bg-[#142D54] disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : editingId ? 'Update Account' : 'Save Account'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
