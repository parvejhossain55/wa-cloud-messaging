import React from 'react';
import { formatNumber } from '../../lib/format.js';

export default function QuotaBar({ label, used, limit, compact = false }) {
  const isUnlimited = Number(limit) < 0;
  const safeLimit = Math.max(1, Number(limit || 1));
  const safeUsed = Number(used || 0);
  const pct = isUnlimited ? 100 : Math.min(100, Math.round((safeUsed / safeLimit) * 100));

  const barColor = isUnlimited
    ? 'bg-emerald-500'
    : pct >= 95
    ? 'bg-rose-500'
    : pct >= 80
    ? 'bg-amber-500'
    : 'bg-emerald-500';

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-700 dark:text-zinc-300">{label}</span>
        <span className="text-slate-500 dark:text-zinc-400 tabular-nums">
          <strong className="font-semibold text-slate-900 dark:text-zinc-100">
            {formatNumber(safeUsed)}
          </strong>{' '}
          / {isUnlimited ? 'Unlimited' : formatNumber(limit)}
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
