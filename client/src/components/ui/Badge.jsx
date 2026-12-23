import React from 'react';

const TONES = {
  green:
    'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/15 dark:text-emerald-300 dark:ring-emerald-500/30',
  amber:
    'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30',
  red:
    'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/15 dark:text-rose-300 dark:ring-rose-500/30',
  blue:
    'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/15 dark:text-sky-300 dark:ring-sky-500/30',
  purple:
    'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-500/15 dark:text-violet-300 dark:ring-violet-500/30',
  gray:
    'bg-slate-100 text-slate-600 ring-slate-500/15 dark:bg-zinc-800 dark:text-zinc-300 dark:ring-zinc-700',
};

const STATUS_TO_TONE = {
  connected: 'green',
  completed: 'green',
  sent: 'green',
  delivered: 'green',
  read: 'blue',
  active: 'green',
  running: 'blue',
  received: 'blue',
  contains: 'blue',
  exact: 'purple',
  starts_with: 'blue',
  qr: 'amber',
  connecting: 'amber',
  pending: 'amber',
  paused: 'amber',
  failed: 'red',
  cancelled: 'red',
  canceled: 'red',
  past_due: 'red',
  admin: 'purple',
  pro: 'purple',
  starter: 'blue',
  free: 'gray',
  disconnected: 'gray',
  user: 'gray',
};

const DOT_COLORS = {
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  blue: 'bg-sky-500',
  purple: 'bg-violet-500',
  gray: 'bg-slate-400 dark:bg-zinc-500',
};

export default function Badge({ status, tone, label, dot = false, pulse = false, className = '' }) {
  const resolvedTone = tone || STATUS_TO_TONE[String(status || '').toLowerCase()] || 'gray';
  const text = label ?? String(status || '—').replace(/_/g, ' ');

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ring-1 ring-inset whitespace-nowrap ${TONES[resolvedTone] || TONES.gray} ${className}`}
    >
      {dot && (
        <span className="relative flex h-1.5 w-1.5">
          {pulse && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${DOT_COLORS[resolvedTone]}`}
            />
          )}
          <span className={`relative inline-flex rounded-full h-1.5 w-1.5 ${DOT_COLORS[resolvedTone]}`} />
        </span>
      )}
      {text}
    </span>
  );
}
