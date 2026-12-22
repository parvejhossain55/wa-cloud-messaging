import React, { useEffect, useState } from 'react';
import { RefreshCw, Users, Smartphone, Send } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatNumber, getInitials } from '../lib/format.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Switch from '../components/ui/Switch.jsx';

export default function Admin({ notify }) {
  const [users, setUsers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);

  async function loadAll() {
    setLoading(true);
    try {
      const [u, p] = await Promise.all([
        apiRequest('/api/admin/users'),
        apiRequest('/api/plans'),
      ]);
      setUsers(u.users || []);
      setPlans(p.plans || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function updateUser(userId, patch) {
    try {
      await apiRequest(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: patch,
      });
      notify('Account updated.', 'success');
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const totalDevices = users.reduce((acc, u) => acc + Number(u._count?.devices || 0), 0);
  const totalMsgsMonth = users.reduce((acc, u) => acc + Number(u.messagesThisMonth || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            SaaS Platform Admin
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Manage registered tenant accounts, subscription plans, and platform throughput.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadAll}>
          <RefreshCw size={14} /> Refresh
        </Button>
      </div>

      {/* Platform Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: 'Total Accounts', value: formatNumber(users.length), icon: Users },
          { label: 'Total Devices', value: formatNumber(totalDevices), icon: Smartphone },
          { label: 'Monthly Messages', value: formatNumber(totalMsgsMonth), icon: Send },
        ].map(({ label, value, icon: Icon }) => (
          <Card key={label} className="p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</div>
              <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1 tabular-nums">
                {value}
              </div>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Icon size={18} />
            </div>
          </Card>
        ))}
      </div>

      {/* Tenant Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading accounts...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Tenant</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Subscription Plan</th>
                  <th className="py-3 px-4">Devices</th>
                  <th className="py-3 px-4">Msgs / Mo</th>
                  <th className="py-3 px-4">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {users.map((u) => {
                  const currentSlug = u.subscription?.plan?.slug || 'free';
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                            {getInitials(u.name)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-zinc-100">
                              {u.name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge status={u.role} />
                      </td>
                      <td className="py-3.5 px-4">
                        <select
                          className="h-8 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                          value={currentSlug}
                          onChange={(e) => updateUser(u.id, { planSlug: e.target.value })}
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.slug}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-medium">
                        {u._count?.devices || 0}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-medium">
                        {formatNumber(u.messagesThisMonth)}
                      </td>
                      <td className="py-3.5 px-4">
                        {u.role === 'admin' ? (
                          <Badge tone="green" label="Protected" />
                        ) : (
                          <Switch
                            checked={u.isActive}
                            onChange={(val) => updateUser(u.id, { isActive: val })}
                            label={`Toggle account ${u.email}`}
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
