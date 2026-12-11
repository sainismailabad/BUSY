import React, { useMemo, useState } from 'react';
import { Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  Company,
  GST_RATES,
  Item,
  ITEM_UNITS,
  ItemUnit,
  Voucher,
} from '../../types/accounting';
import { deleteItem, ItemInput, saveItem } from '../../services/accountingService';
import { computeStockSummary } from '../../utils/accountingEngine';
import { formatINR, formatNum, round2 } from '../../utils/indianAccounting';

interface Props {
  uid: string;
  company: Company;
  items: Item[];
  vouchers: Voucher[];
  onRefresh: () => Promise<void>;
  notify: (msg: string, tone?: 'success' | 'error') => void;
}

const DEFAULT_ITEM: ItemInput = {
  name: '',
  sku: '',
  group: 'General',
  hsnCode: '',
  unit: 'PCS',
  gstRate: 18,
  salePrice: 0,
  purchasePrice: 0,
  mrp: 0,
  openingQty: 0,
  openingValue: 0,
  minStockLevel: 5,
};

export const ItemMaster: React.FC<Props> = ({
  uid,
  company,
  items,
  vouchers,
  onRefresh,
  notify,
}) => {
  const [form, setForm] = useState<ItemInput>(DEFAULT_ITEM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const stockMap = useMemo(() => {
    const rows = computeStockSummary(items, vouchers);
    return new Map(rows.map((r) => [r.item.id, r]));
  }, [items, vouchers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q) ||
        i.hsnCode.toLowerCase().includes(q) ||
        i.group.toLowerCase().includes(q)
    );
  }, [items, search]);

  const handleEdit = (item: Item) => {
    setEditingId(item.id);
    setError(null);
    setForm({
      name: item.name,
      sku: item.sku,
      group: item.group,
      hsnCode: item.hsnCode,
      unit: item.unit,
      gstRate: item.gstRate,
      salePrice: item.salePrice,
      purchasePrice: item.purchasePrice,
      mrp: item.mrp,
      openingQty: item.openingQty,
      openingValue: item.openingValue,
      minStockLevel: item.minStockLevel,
    });
  };

  const handleReset = () => {
    setEditingId(null);
    setForm(DEFAULT_ITEM);
    setError(null);
  };

  const handleOpeningQtyChange = (qty: number) => {
    setForm((prev) => ({
      ...prev,
      openingQty: qty,
      openingValue: round2(qty * prev.purchasePrice),
    }));
  };

  const handlePurchasePriceChange = (price: number) => {
    setForm((prev) => ({
      ...prev,
      purchasePrice: price,
      openingValue:
        prev.openingQty > 0 ? round2(prev.openingQty * price) : prev.openingValue,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveItem(uid, company.id, form, editingId ?? undefined);
      await onRefresh();
      notify(editingId ? `Item "${form.name}" updated.` : `Item "${form.name}" created.`);
      handleReset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item: Item) => {
    const used = vouchers.some((v) =>
      v.items.some((line) => line.itemId === item.id)
    );
    if (used) {
      notify('Cannot delete an item that is referenced on posted vouchers.', 'error');
      setConfirmDeleteId(null);
      return;
    }
    try {
      await deleteItem(company.id, item.id);
      setConfirmDeleteId(null);
      await onRefresh();
      notify(`Item "${item.name}" deleted.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  return (
    <div className="h-full flex flex-col bg-white border border-slate-300">
      <div className="px-4 py-2.5 bg-[#F1F5F9] border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Package className="w-4 h-4 text-[#1B3A6B]" />
          <h2 className="font-display text-sm font-bold text-slate-900">
            Item Master (Inventory, HSN &amp; GST Tax Slabs)
          </h2>
        </div>
        <div className="relative text-xs">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search item, SKU, HSN..."
            className="pl-8 pr-3 py-1 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none w-56"
          />
        </div>
      </div>

      <div className="flex-1 overflow-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Left: Items Table */}
        <div className="lg:col-span-7 overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="sticky top-0 bg-[#E8EEF5] border-b border-slate-300 text-slate-700 font-semibold z-10">
              <tr>
                <th className="py-2 px-3">Item Name</th>
                <th className="py-2 px-3">HSN</th>
                <th className="py-2 px-3 text-right">GST</th>
                <th className="py-2 px-3 text-right">Sale Rate</th>
                <th className="py-2 px-3 text-right">Stock</th>
                <th className="py-2 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((item) => {
                const st = stockMap.get(item.id);
                return (
                  <tr
                    key={item.id}
                    className={`hover:bg-blue-50/50 ${
                      editingId === item.id ? 'bg-amber-50/70' : ''
                    }`}
                  >
                    <td className="py-2 px-3">
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {item.group}
                        {item.sku ? ` · ${item.sku}` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-3 font-mono text-slate-600">
                      {item.hsnCode || '—'}
                    </td>
                    <td className="py-2 px-3 text-right font-mono">{item.gstRate}%</td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      {formatINR(item.salePrice, company.currencySymbol)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono tabular-nums">
                      <span
                        className={
                          st?.isLowStock ? 'text-red-700 font-semibold' : 'text-slate-900'
                        }
                      >
                        {formatNum(st?.closingQty ?? item.openingQty, 0)} {item.unit}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleEdit(item)}
                          title="Modify Item"
                          className="p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            className="px-2 py-0.5 bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Delete?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(item.id)}
                            title="Delete Item"
                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No inventory items yet. Add your first stock item on the right.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Right: Add / Modify Item Form */}
        <div className="lg:col-span-5 p-4 bg-[#FAFBFD] overflow-auto">
          <div className="flex items-center justify-between pb-2.5 mb-3 border-b border-slate-200">
            <h3 className="font-display text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-[#1B3A6B]" />
              {editingId ? 'Modify Item Master' : 'Add Item Master'}
            </h3>
            {editingId && (
              <button
                type="button"
                onClick={handleReset}
                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                New Item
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
              <label className="block font-semibold text-slate-700 mb-1">Item Name *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Havells 1.5mm Copper Wire (90m)"
                className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">SKU / Alias</label>
                <input
                  type="text"
                  maxLength={40}
                  value={form.sku}
                  onChange={(e) => setForm({ ...form, sku: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Item Group</label>
                <input
                  type="text"
                  maxLength={60}
                  value={form.group}
                  onChange={(e) => setForm({ ...form, group: e.target.value })}
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">HSN / SAC</label>
                <input
                  type="text"
                  maxLength={12}
                  value={form.hsnCode}
                  onChange={(e) =>
                    setForm({ ...form, hsnCode: e.target.value.replace(/[^0-9]/g, '') })
                  }
                  placeholder="84713010"
                  className="w-full px-2.5 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit *</label>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value as ItemUnit })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 focus:border-[#1B3A6B] focus:outline-none"
                >
                  {ITEM_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  GST Tax Category *
                </label>
                <select
                  value={form.gstRate}
                  onChange={(e) => setForm({ ...form, gstRate: Number(e.target.value) })}
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono focus:border-[#1B3A6B] focus:outline-none"
                >
                  {GST_RATES.map((r) => (
                    <option key={r} value={r}>
                      GST {r}% {r > 0 ? `(CGST ${r / 2}% + SGST ${r / 2}%)` : '(Exempt)'}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Sale Price</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.salePrice}
                  onChange={(e) =>
                    setForm({ ...form, salePrice: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Purchase Price</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.purchasePrice}
                  onChange={(e) =>
                    handlePurchasePriceChange(parseFloat(e.target.value) || 0)
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">M.R.P.</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.mrp}
                  onChange={(e) =>
                    setForm({ ...form, mrp: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Opening Qty</label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  value={form.openingQty}
                  onChange={(e) =>
                    handleOpeningQtyChange(parseFloat(e.target.value) || 0)
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Opening Value</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={form.openingValue}
                  onChange={(e) =>
                    setForm({ ...form, openingValue: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Min Reorder</label>
                <input
                  type="number"
                  step="1"
                  min={0}
                  value={form.minStockLevel}
                  onChange={(e) =>
                    setForm({ ...form, minStockLevel: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full px-2 py-1.5 bg-white border border-slate-300 font-mono text-right focus:border-[#1B3A6B] focus:outline-none"
                />
              </div>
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
                {saving ? 'Saving...' : editingId ? 'Update Item' : 'Save Item'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
