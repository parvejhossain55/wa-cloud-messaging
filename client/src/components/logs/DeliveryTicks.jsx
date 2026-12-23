import React from 'react';
import { Clock, AlertCircle } from 'lucide-react';

function SingleTickIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 16 11"
      width="15"
      height="11"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M11.5 1.25L5.25 7.75L2.5 5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function DoubleTickIcon({ className = '' }) {
  return (
    <svg
      viewBox="0 0 16 11"
      width="16"
      height="11"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M11.05 1.25L4.8 7.75L2.05 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14.55 1.25L8.3 7.75L7.05 6.45"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function DeliveryTicks({ status, showLabel = false, onOverlay = false }) {
  if (status === 'read') {
    return (
      <span
        className="inline-flex items-center gap-1 text-sky-400"
        title="Read by recipient"
      >
        <DoubleTickIcon />
        {showLabel && <span className="text-[11px] font-semibold">Read</span>}
      </span>
    );
  }

  if (status === 'delivered') {
    return (
      <span
        className={`inline-flex items-center gap-1 ${
          showLabel
            ? 'text-emerald-600 dark:text-emerald-400'
            : onOverlay
            ? 'text-white/90'
            : 'text-slate-500 dark:text-emerald-200/75'
        }`}
        title="Delivered to phone"
      >
        <DoubleTickIcon />
        {showLabel && <span className="text-[11px] font-semibold">Delivered</span>}
      </span>
    );
  }

  if (status === 'sent') {
    return (
      <span
        className={`inline-flex items-center gap-1 ${
          onOverlay ? 'text-white/90' : 'text-slate-500 dark:text-zinc-400'
        }`}
        title="Sent to WhatsApp"
      >
        <SingleTickIcon />
        {showLabel && <span className="text-[11px] font-medium">Sent</span>}
      </span>
    );
  }

  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 text-rose-500" title="Delivery failed">
        <AlertCircle size={13} />
        {showLabel && <span className="text-[11px] font-semibold">Failed</span>}
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1 ${
        onOverlay ? 'text-white/85' : 'text-slate-400 dark:text-zinc-400'
      }`}
      title="Sending..."
    >
      <Clock size={11} />
      {showLabel && <span className="text-[11px] font-medium">Pending</span>}
    </span>
  );
}
