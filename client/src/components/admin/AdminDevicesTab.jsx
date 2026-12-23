import React, { useEffect, useState } from 'react';
import { Search, RefreshCw, Power, LogOut, Smartphone, Webhook } from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { formatNumber, formatPhone } from '../../lib/format.js';
import { useConfirm } from '../../context/ConfirmContext.jsx';
import { Card } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import EmptyState from '../ui/EmptyState.jsx';

export default function AdminDevicesTab({ notify }) {
  const confirm = useConfirm();
  const [devices, setDevices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  async function loadDevices() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (status !== 'all') qs.set('status', status);
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await apiRequest(`/api/admin/devices?${qs.toString()}`);
      setDevices(res.devices || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadDevices();
  }, [status, debouncedSearch]);

  async function handleForceDisconnect(device, logout) {
    if (logout) {
      const ok = await confirm({
        title: `Force logout "${device.name}"?`,
        description: `${device.owner.email} will be disconnected and must scan a new QR code to reconnect.`,
        confirmLabel: 'Force Logout',
        variant: 'danger',
      });
      if (!ok) return;
    }
    try {
      await apiRequest(`/api/admin/devices/${device.id}/disconnect`, {
        method: 'POST',
        body: { logout },
      });
      notify(logout ? 'Device session wiped & logged out.' : 'Device disconnected.', 'success');
      loadDevices();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  return (
    <div className="space-y-4">
      <Card className="p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800 self-start">
          {[
            { id: 'all', label: 'All' },
            { id: 'connected', label: 'Online' },
            { id: 'qr', label: 'Pairing' },
            { id: 'disconnected', label: 'Offline' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatus(t.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                status === t.id
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 flex-1">
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search device name, phone, or owner email..."
              className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
          <Button variant="secondary" size="sm" onClick={loadDevices}>
            <RefreshCw size={13} />
          </Button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading platform devices...</div>
        ) : !devices.length ? (
          <EmptyState
            icon={Smartphone}
            title="No devices found"
            description="No WhatsApp sessions match your current filter."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Device & Number</th>
                  <th className="py-3 px-4">Tenant Owner</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Messages</th>
                  <th className="py-3 px-4">Webhook</th>
                  <th className="py-3 px-4 text-right">Control</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {devices.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-slate-900 dark:text-zinc-100">{d.name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {formatPhone(d.phone)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-800 dark:text-zinc-200">
                        {d.owner.name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">{d.owner.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge status={d.status} dot pulse={d.status === 'connected'} />
                    </td>
                    <td className="py-3.5 px-4 tabular-nums font-medium">
                      {formatNumber(d.messageCount)}
                    </td>
                    <td className="py-3.5 px-4">
                      {d.webhookUrl ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Webhook size={12} /> Active
                        </span>
                      ) : (
                        <span className="text-slate-400">None</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {d.status !== 'disconnected' ? (
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => handleForceDisconnect(d, false)}
                          >
                            <Power size={12} /> Pause
                          </Button>
                          <Button
                            variant="danger"
                            size="xs"
                            onClick={() => handleForceDisconnect(d, true)}
                          >
                            <LogOut size={12} /> Logout
                          </Button>
                        </div>
                      ) : (
                        <span className="text-slate-400 text-[11px]">Offline</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
