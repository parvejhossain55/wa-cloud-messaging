import React, { useState } from 'react';
import {
  BarChart3,
  Users,
  CreditCard,
  Smartphone,
  Layers,
  Settings,
} from 'lucide-react';
import AdminOverviewTab from '../components/admin/AdminOverviewTab.jsx';
import AdminTenantsTab from '../components/admin/AdminTenantsTab.jsx';
import AdminPlansTab from '../components/admin/AdminPlansTab.jsx';
import AdminDevicesTab from '../components/admin/AdminDevicesTab.jsx';
import AdminQueuesTab from '../components/admin/AdminQueuesTab.jsx';
import AdminSettingsTab from '../components/admin/AdminSettingsTab.jsx';

const ADMIN_TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'tenants', label: 'Tenants', icon: Users },
  { id: 'plans', label: 'Plans & Pricing', icon: CreditCard },
  { id: 'devices', label: 'Live Devices', icon: Smartphone },
  { id: 'queues', label: 'BullMQ Queues', icon: Layers },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function Admin({ onImpersonate, onPlatformConfigChange, notify }) {
  const [tab, setTab] = useState('overview');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          SaaS Control Center
        </h2>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
          Full platform analytics, tenant provisioning, dynamic plans, live WhatsApp devices, and BullMQ queues.
        </p>
      </div>

      {/* Responsive Scrollable Tab Bar */}
      <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex items-center gap-1 p-1 rounded-2xl bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 min-w-max">
          {ADMIN_TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200'
                }`}
              >
                <Icon
                  size={14}
                  className={active ? 'text-emerald-600 dark:text-emerald-400' : ''}
                />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {tab === 'overview' && <AdminOverviewTab notify={notify} onJumpTab={setTab} />}
      {tab === 'tenants' && <AdminTenantsTab onImpersonate={onImpersonate} notify={notify} />}
      {tab === 'plans' && <AdminPlansTab notify={notify} />}
      {tab === 'devices' && <AdminDevicesTab notify={notify} />}
      {tab === 'queues' && <AdminQueuesTab notify={notify} />}
      {tab === 'settings' && (
        <AdminSettingsTab
          onPlatformConfigChange={onPlatformConfigChange}
          notify={notify}
        />
      )}
    </div>
  );
}
