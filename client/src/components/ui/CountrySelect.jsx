import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Globe, Search, Check } from 'lucide-react';
import { ALL_COUNTRIES, COUNTRY_BY_ISO } from '../../lib/countries.js';

export default function CountrySelect({
  value = '',
  onChange,
  allowAuto = false,
  compact = false,
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const searchRef = useRef(null);

  const selected = value ? COUNTRY_BY_ISO.get(value) : null;

  useEffect(() => {
    if (!open) return;
    setTimeout(() => searchRef.current?.focus(), 20);
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\+/, '');
    if (!q) return ALL_COUNTRIES;
    return ALL_COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q) ||
        c.dial.includes(q),
    );
  }, [query]);

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`h-10 px-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 inline-flex items-center justify-between gap-2 transition-all cursor-pointer ${
          compact ? 'min-w-[106px]' : 'w-full'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          {selected ? (
            <>
              <span className="text-base leading-none">{selected.flag}</span>
              {compact ? (
                <span className="font-mono text-xs font-semibold">+{selected.dial}</span>
              ) : (
                <span className="truncate text-xs font-medium">
                  {selected.name}{' '}
                  <span className="font-mono text-slate-400">+{selected.dial}</span>
                </span>
              )}
            </>
          ) : (
            <>
              <Globe size={15} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate text-xs font-medium">
                {compact ? 'Auto' : 'Auto (International +)'}
              </span>
            </>
          )}
        </span>
        <ChevronDown size={14} className="text-slate-400 shrink-0" />
      </button>

      {open && (
        <div className="absolute left-0 mt-1.5 w-72 max-w-[85vw] rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-xl z-40 overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-zinc-800">
            <div className="relative">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search country or +code..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto p-1">
            {allowAuto && !query.trim() && (
              <button
                type="button"
                onClick={() => {
                  onChange?.('');
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer ${
                  !value
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200 font-semibold'
                    : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Globe size={14} className="text-emerald-600 dark:text-emerald-400" />
                  Auto-detect (International +)
                </span>
                {!value && <Check size={13} />}
              </button>
            )}

            {!filtered.length ? (
              <div className="py-6 text-center text-xs text-slate-400">No country found</div>
            ) : (
              filtered.map((c) => {
                const isSelected = value === c.iso;
                return (
                  <button
                    key={c.iso}
                    type="button"
                    onClick={() => {
                      onChange?.(c.iso);
                      setOpen(false);
                      setQuery('');
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-left cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200 font-semibold'
                        : 'text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0 truncate">
                      <span className="text-base leading-none">{c.flag}</span>
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] text-slate-400">
                      +{c.dial}
                      {isSelected && <Check size={13} className="text-emerald-500" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
