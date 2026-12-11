import React, { useState } from 'react';
import { Building2, Check, Database, Pencil, Plus, Trash2 } from 'lucide-react';
import { Company } from '../../types/accounting';
import {
  CompanyInput,
  createCompany,
  deleteCompany,
  seedDemoCompanyData,
  updateCompany,
} from '../../services/accountingService';
import { INDIAN_STATES } from '../../utils/indianAccounting';

interface Props {
  uid: string;
  companies: Company[];
  activeCompany: Company | null;
  onSelectCompany: (company: Company) => void;
  onRefreshCompanies: (selectId?: string) => Promise<void>;
  onRefreshCompanyData: () => Promise<void>;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

const DEFAULT_FORM: CompanyInput = {
  name: '',
  financialYear: '2026-27',
  fyStartDate: '2026-04-01',
  fyEndDate: '2027-03-31',
  gstin: '',
  state: 'Delhi',
  stateCode: '07',
  address: '',
  phone: '',
  email: '',
  currencySymbol: '₹',
};

export const CompanyManager: React.FC<Props> = ({
  uid,
  companies,
  activeCompany,
  onSelectCompany,
  onRefreshCompanies,
  onRefreshCompanyData,
  notify,
}) => {
  const [form, setForm] = useState<CompanyInput>(DEFAULT_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleStateChange = (stateCode: string) => {
    const found = INDIAN_STATES.find((s) => s.code === stateCode);
    setForm((prev) => ({
      ...prev,
      stateCode,
      state: found ? found.name : prev.state,
    }));
  };

  const handleEdit = (comp: Company) => {
    setEditingId(comp.id);
    setError(null);
    setForm({
      name: comp.name,
      financialYear: comp.financialYear,
      fyStartDate: comp.fyStartDate,
      fyEndDate: comp.fyEndDate,
      gstin: comp.gstin,
      state: comp.state,
      stateCode: comp.stateCode,
      address: comp.address,
      phone: comp.phone,
      email: comp.email,
      currencySymbol: comp.currencySymbol,
    });
  };

  const handleReset = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editingId) {
        await updateCompany(editingId, form);
        await onRefreshCompanies(editingId);
        notify(`Company "${form.name}" updated.`);
      } else {
        const created = await createCompany(uid, form);
        await onRefreshCompanies(created.id);
        notify(`Company "${created.name}" created with standard Indian GST ledgers.`);
      }
      handleReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save company.');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDemo = async (comp: Company) => {
    setSeeding(true);
    setError(null);
    try {
      await seedDemoCompanyData(uid, comp);
      await onRefreshCompanies(comp.id);
      await onRefreshCompanyData();
      notify('Sample Indian GST parties, stock items, and vouchers loaded.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteCompany(id);
      setConfirmDeleteId(null);
      await onRefreshCompanies();
      notify('Company removed.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete company.', 'error');
    }
  };

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300">
      {/* Window Subheader */}
      <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-slate-300 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-[#1B3A6B]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Company Management — Create / Open / Edit
          </h2>
        </div>
        <span className="text-xs text-slate-600">
          {companies.length} {companies.length === 1 ? 'Company' : 'Companies'} Available
        </span>
      </div>

      <div className="flex-1 overflow-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Company List */}
        <div className="lg:col-span-7 flex flex-col">
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700">Select Company to Open</span>
            {activeCompany && !activeCompany.seededDemo && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => handleSeedDemo(activeCompany)}
                className="px-3 py-1 text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{seeding ? 'Loading Sample Data...' : 'Load Sample GST Data'}</span>
              </button>
            )}
          </div>

          {companies.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">No Company Created Yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Create your first company on the right to start GST billing, double-entry voucher
                posting, and real-time financial statements.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold">
                    <th className="py-2 px-3">Company Name</th>
                    <th className="py-2 px-3">F.Y.</th>
                    <th className="py-2 px-3">GSTIN</th>
                    <th className="py-2 px-3">State</th>
                    <th className="py-2 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {companies.map((c) => {
                    const isActive = activeCompany?.id === c.id;
                    return (
                      <tr
                        key={c.id}
                        className={
                          isActive
                            ? 'bg-blue-50/80 font-medium text-slate-900'
                            : 'hover:bg-slate-50 text-slate-700'
                        }
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-semibold text-slate-900">{c.name}</div>
                          <div className="text-[11px] text-slate-500">
                            {c.fyStartDate} to {c.fyEndDate}
                            {isActive ? ' · Currently Open' : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-mono">{c.financialYear}</td>
                        <td className="py-2.5 px-3 font-mono">{c.gstin || 'Unregistered'}</td>
                        <td className="py-2.5 px-3">
                          {c.state} ({c.stateCode})
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isActive && (
                              <button
                                type="button"
                                onClick={() => onSelectCompany(c)}
                                className="px-2.5 py-1 bg-[#1B3A6B] text-white hover:bg-[#142D54] font-semibold cursor-pointer whitespace-nowrap"
                              >
                                Open
                              </button>
                            )}
                            {isActive && (
                              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold px-2 py-1">
                                <Check className="w-3.5 h-3.5" /> Active
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleEdit(c)}
                              title="Edit Company"
                              className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {confirmDeleteId === c.id ? (
                              <button
                                type="button"
                                onClick={() => handleDelete(c.id)}
                                className="px-2 py-1 bg-red-600 text-white font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(c.id)}
                                title="Delete Company"
                                className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right: Create / Edit Company Form */}
        <div className="lg:col-span-5 p-4 bg-[#FAFBFD]">
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200">
            <h3 className="font-display text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#1B3A6B]" />
              {editingId ? 'Modify Company Details' : 'Create New Company'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {error && (
            <div className="mb-3 p-2.5 bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Company Name *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Bharat Tech Enterprises Pvt Ltd"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Financial Year *
                </label>
                <input
                  type="text"
                  required
                  maxLength={7}
                  value={form.financialYear}
                  onChange={(e) => setForm({ ...form, financialYear: e.target.value })}
                  placeholder="2026-27"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">FY Start *</label>
                <input
                  type="date"
                  required
                  value={form.fyStartDate}
                  onChange={(e) => setForm({ ...form, fyStartDate: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">FY End *</label>
                <input
                  type="date"
                  required
                  value={form.fyEndDate}
                  onChange={(e) => setForm({ ...form, fyEndDate: e.target.value })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  State (Place of Supply) *
                </label>
                <select
                  value={form.stateCode}
                  onChange={(e) => handleStateChange(e.target.value)}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} - {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  GSTIN (15 chars, optional)
                </label>
                <input
                  type="text"
                  maxLength={15}
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder="07AABCU9603R1ZM"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono uppercase focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  maxLength={25}
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+91 98100 00000"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  maxLength={120}
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  placeholder="accounts@company.in"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Registered Address</label>
              <textarea
                rows={2}
                maxLength={300}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Building, Street, City, PIN Code"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none resize-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={handleReset}
                className="px-3 py-1.5 border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-1.5 bg-[#1B3A6B] hover:bg-[#142D54] disabled:opacity-60 text-white font-semibold cursor-pointer"
              >
                {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Company'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
