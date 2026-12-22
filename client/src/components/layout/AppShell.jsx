import React, { useState } from 'react';
import {
  LayoutDashboard,
  Smartphone,
  Send,
  Megaphone,
  Bot,
  ScrollText,
  CreditCard,
  ShieldCheck,
  Code2,
  LogOut,
  MessageSquare,
  Menu,
  X,
  Sun,
  Moon,
  Sparkles,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext.jsx';
import { getInitials } from '../../lib/format.js';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import QuotaBar from '../ui/QuotaBar.jsx';

const NAV_GROUPS = [
  {
    title: 'Workspace',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'devices', label: 'Devices & QR', icon: Smartphone },
    ],
  },
  {
    title: 'Messaging',
    items: [
      { id: 'single', label: 'Quick Send', icon: Send },
      { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
      { id: 'automation', label: 'Automation', icon: Bot },
      { id: 'logs', label: 'Message Logs', icon: ScrollText },
    ],
  },
  {
    title: 'Developers & Plan',
    items: [
      { id: 'api', label: 'REST API', icon: Code2 },
      { id: 'billing', label: 'Plan & Billing', icon: CreditCard },
    ],
  },
];

const MOBILE_BOTTOM_TABS = [
  { id: 'overview', label: 'Home', icon: LayoutDashboard },
  { id: 'devices', label: 'Devices', icon: Smartphone },
  { id: 'single', label: 'Send', icon: Send },
  { id: 'campaigns', label: 'Bulk', icon: Megaphone },
];

const PAGE_META = {
  overview: 'Overview',
  devices: 'Devices & QR',
  single: 'Quick Send',
  campaigns: 'Bulk Campaigns',
  automation: 'Auto-Reply & Webhooks',
  logs: 'Message Logs',
  api: 'Developer REST API',
  billing: 'Plan & Billing',
  admin: 'SaaS Platform Admin',
};

export default function AppShell({
  user,
  billing,
  devices,
  page,
  onNavigate,
  onLogout,
  sseConnected,
  apiError,
  children,
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();

  const connectedCount = devices.filter((d) => d.status === 'connected').length;

  function go(id) {
    onNavigate(id);
    setDrawerOpen(false);
  }

  const groups =
    user?.role === 'admin'
      ? [
          ...NAV_GROUPS,
          {
            title: 'Platform',
            items: [{ id: 'admin', label: 'SaaS Admin', icon: ShieldCheck }],
          },
        ]
      : NAV_GROUPS;

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-slate-200/80 dark:border-zinc-800/90 shrink-0">
        <button
          type="button"
          onClick={() => go('overview')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shadow-emerald-600/25">
            <MessageSquare size={18} strokeWidth={2.2} />
          </div>
          <div>
            <div className="font-display font-bold text-sm text-slate-900 dark:text-white leading-tight">
              WA Cloud
            </div>
            <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
              Gateway SaaS
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          aria-label="Close navigation"
        >
          <X size={18} />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="px-3 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              {group.title}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ id, label, icon: Icon }) => {
                const active = page === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => go(id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 shadow-2xs'
                        : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon
                        size={17}
                        className={
                          active
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-zinc-500'
                        }
                      />
                      {label}
                    </span>
                    {id === 'devices' && devices.length > 0 && (
                      <span
                        className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums ${
                          connectedCount > 0
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        {connectedCount}/{devices.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Quota Mini Card + Account */}
      <div className="p-3 border-t border-slate-200/80 dark:border-zinc-800/90 space-y-3 shrink-0">
        {billing?.plan && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                <Sparkles size={13} className="text-emerald-500" />
                {billing.plan.name} Plan
              </span>
              {billing.plan.slug !== 'pro' && (
                <button
                  type="button"
                  onClick={() => go('billing')}
                  className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Upgrade
                </button>
              )}
            </div>
            <QuotaBar
              label="Messages"
              used={billing.usage?.messagesThisMonth}
              limit={billing.plan.maxMessagesPerMonth}
              compact
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-full bg-slate-900 dark:bg-emerald-500/20 text-white dark:text-emerald-300 font-semibold text-xs flex items-center justify-center shrink-0">
              {getInitials(user?.name)}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                {user?.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                {user?.email}
              </div>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={onLogout}
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut size={15} />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-zinc-950">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-slate-200/80 dark:border-zinc-800/90 bg-white dark:bg-zinc-900 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          onClick={() => setDrawerOpen(false)}
        >
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" />
          <aside
            className="relative w-72 max-w-[85vw] bg-white dark:bg-zinc-900 h-full shadow-2xl z-10"
            onClick={(e) => e.stopPropagation()}
          >
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Utility Header (Mobile + Desktop) */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 flex items-center justify-between gap-3 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800/90">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-zinc-300 dark:hover:bg-zinc-800 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <h1 className="font-display text-base lg:text-lg font-bold text-slate-900 dark:text-white truncate">
              {PAGE_META[page] || 'Dashboard'}
            </h1>
            <Badge
              tone={sseConnected ? 'green' : 'amber'}
              label={sseConnected ? 'Live' : 'Reconnecting'}
              dot
              pulse={sseConnected}
              className="hidden sm:inline-flex"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => go('devices')}
              className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100/80 hover:bg-slate-200/70 text-slate-700 dark:bg-zinc-900 dark:hover:bg-zinc-800 dark:text-zinc-300 border border-slate-200/70 dark:border-zinc-800 transition-colors cursor-pointer"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  connectedCount > 0 ? 'bg-emerald-500' : 'bg-slate-400'
                }`}
              />
              {connectedCount} online
            </button>

            <Button
              variant="secondary"
              size="icon-sm"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
            </Button>

            {page !== 'single' && (
              <Button size="sm" onClick={() => go('single')} className="hidden sm:inline-flex">
                <Send size={13} />
                Quick Send
              </Button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 pb-24 lg:pb-10">
          {apiError && (
            <div className="mb-5 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 text-sm">
              <strong>Connection Notice:</strong> {apiError}. Ensure Docker services (PostgreSQL, Redis, MinIO, NestJS API) are running.
            </div>
          )}
          {children}
        </main>
      </div>

      {/* Mobile-First Bottom Quick Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-slate-200 dark:border-zinc-800 pb-safe">
        <div className="grid grid-cols-5 h-15">
          {MOBILE_BOTTOM_TABS.map(({ id, label, icon: Icon }) => {
            const active = page === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => go(id)}
                className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium cursor-pointer ${
                  active
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-zinc-400'
                }`}
              >
                <Icon size={18} strokeWidth={active ? 2.3 : 1.9} />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 cursor-pointer"
          >
            <Menu size={18} />
            <span>More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
