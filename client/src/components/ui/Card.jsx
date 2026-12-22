import React from 'react';

export function Card({ className = '', children, ...props }) {
  return (
    <div
      className={`bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800/90 rounded-2xl shadow-xs ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, description, action, className = '' }) {
  return (
    <div className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-5 pt-5 pb-3 ${className}`}>
      <div>
        {title && (
          <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tracking-tight">
            {title}
          </h3>
        )}
        {description && (
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">{description}</p>
        )}
      </div>
      {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className = '', children }) {
  return <div className={`p-5 ${className}`}>{children}</div>;
}
