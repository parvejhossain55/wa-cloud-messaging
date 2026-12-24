import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { isoToFlag, parseClientPhone } from '../../lib/countries.js';

export default function CountryPhoneInput({
  country,
  onCountryChange,
  value,
  onChange,
  placeholder = 'Enter phone number (e.g. +1 415 555 2671, 88017..., or 017...)',
  required = false,
}) {
  const parsed = parseClientPhone(value, country);

  function handleInputChange(e) {
    const nextVal = e.target.value;
    onChange?.(nextVal);

    // Auto-detect country when user types/pastes any international number
    const trimmed = nextVal.trim();
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const detected = parseClientPhone(trimmed, '');
      if (detected?.country && detected.country !== country) {
        onCountryChange?.(detected.country);
      }
    }
  }

  return (
    <div className="space-y-1.5">
      <input
        type="tel"
        value={value}
        onChange={handleInputChange}
        placeholder={placeholder}
        required={required}
        className="w-full h-10 px-3.5 rounded-xl text-sm font-mono bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
      />

      {value?.trim() && (
        <div className="flex items-center gap-1.5 text-[11px] pl-0.5">
          {parsed?.valid ? (
            <>
              <CheckCircle2 size={13} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="text-slate-600 dark:text-zinc-300">
                {parsed.country ? `${isoToFlag(parsed.country)} ` : ''}
                <span className="font-mono font-medium">{parsed.international}</span>
                {parsed.country ? ` (${parsed.country})` : ''}
              </span>
            </>
          ) : parsed?.possible ? (
            <>
              <CheckCircle2 size={13} className="text-amber-500 shrink-0" />
              <span className="text-slate-500 dark:text-zinc-400 font-mono">
                {parsed.international}
              </span>
            </>
          ) : (
            <>
              <AlertCircle size={13} className="text-rose-500 shrink-0" />
              <span className="text-rose-600 dark:text-rose-400">
                Enter a valid phone number (with country code or local number)
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}
