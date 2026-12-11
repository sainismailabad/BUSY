import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { Account } from '../../types/accounting';
import { LedgerBalanceRow } from '../../utils/accountingEngine';
import { formatINR } from '../../utils/indianAccounting';

interface Props {
  accounts: Account[];
  balancesMap?: Map<string, LedgerBalanceRow>;
  value: string;
  onChange: (accountId: string) => void;
  placeholder?: string;
  currencySymbol?: string;
  compact?: boolean;
  className?: string;
  autoFocus?: boolean;
}

export const SearchableLedgerSelect: React.FC<Props> = ({
  accounts,
  balancesMap,
  value,
  onChange,
  placeholder = 'Type ledger name, alias, group or GSTIN...',
  currencySymbol = '₹',
  compact = false,
  className = '',
  autoFocus = false,
}) => {
  const selected = useMemo(
    () => accounts.find((a) => a.id === value) || null,
    [accounts, value]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.name.toLowerCase().includes(q) ||
        a.alias.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        a.gstin.toLowerCase().includes(q) ||
        a.phone.toLowerCase().includes(q)
    );
  }, [accounts, query]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  const handleSelect = (acc: Account) => {
    onChange(acc.id);
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(filtered.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightIdx]) {
        handleSelect(filtered[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          autoFocus={autoFocus}
          value={open ? query : selected ? `${selected.name} (${selected.group})` : ''}
          placeholder={selected ? selected.name : placeholder}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={`busy-input w-full pl-7 pr-12 bg-white border border-slate-300 text-xs text-slate-900 font-medium ${
            compact ? 'py-1' : 'py-1.5'
          }`}
        />
        {value && !open && (
          <button
            type="button"
            tabIndex={-1}
            title="Clear selection"
            onClick={() => {
              onChange('');
              setQuery('');
              setOpen(true);
              inputRef.current?.focus();
            }}
            className="absolute right-6 p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setOpen((o) => !o);
            inputRef.current?.focus();
          }}
          className="absolute right-1.5 p-0.5 text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full mt-0.5 bg-white border border-[#16325C] shadow-lg max-h-64 overflow-y-auto z-50">
          <div className="px-2.5 py-1 bg-[#E8EEF5] border-b border-slate-300 text-[10px] font-semibold text-slate-600 flex justify-between">
            <span>Select Account ({filtered.length} found)</span>
            <span>Closing Bal.</span>
          </div>
          {filtered.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              No ledger matches &ldquo;{query}&rdquo;
            </div>
          ) : (
            filtered.map((acc, idx) => {
              const bal = balancesMap?.get(acc.id);
              const isHighlighted = idx === highlightIdx;
              const isSelected = acc.id === value;
              return (
                <button
                  key={acc.id}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    handleSelect(acc);
                  }}
                  className={`w-full px-2.5 py-1.5 text-left text-xs border-b border-slate-100 flex items-center justify-between gap-2 cursor-pointer ${
                    isHighlighted
                      ? 'bg-[#16325C] text-white'
                      : isSelected
                      ? 'bg-amber-50 text-slate-900 font-semibold'
                      : 'text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {acc.name}
                      {acc.alias ? (
                        <span
                          className={`ml-1.5 font-mono text-[10px] ${
                            isHighlighted ? 'text-amber-300' : 'text-slate-500'
                          }`}
                        >
                          [{acc.alias}]
                        </span>
                      ) : null}
                    </div>
                    <div
                      className={`text-[10px] truncate ${
                        isHighlighted ? 'text-slate-200' : 'text-slate-500'
                      }`}
                    >
                      {acc.group}
                      {acc.gstin ? ` · ${acc.gstin}` : ''}
                      {acc.phone ? ` · ${acc.phone}` : ''}
                    </div>
                  </div>
                  {bal && (
                    <span
                      className={`font-mono text-[11px] shrink-0 ${
                        isHighlighted
                          ? 'text-amber-200'
                          : bal.closingType === 'Dr'
                          ? 'text-slate-800'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatINR(bal.closingAmount, currencySymbol)} {bal.closingType}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
