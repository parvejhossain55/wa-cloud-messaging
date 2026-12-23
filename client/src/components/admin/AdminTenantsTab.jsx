import React, { useEffect, useState } from 'react';
import {
  Search,
  UserPlus,
  RefreshCw,
  LogIn,
  KeyRound,
  CalendarPlus,
  Trash2,
  X,
  Power,
  Smartphone,
  Shield,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { formatNumber, formatPhone, getInitials } from '../../lib/format.js';
import { useConfirm } from '../../context/ConfirmContext.jsx';
import { Card } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import Switch from '../ui/Switch.jsx';
import Modal from '../ui/Modal.jsx';
import QuotaBar from '../ui/QuotaBar.jsx';

export default function AdminTenantsTab({ onImpersonate, notify }) {
  const confirm = useConfirm();
  const [users, setUsers] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [planFilter, setPlanFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  // Create User Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPlanSlug, setNewPlanSlug] = useState('free');
  const [newRole, setNewRole] = useState('user');
  const [creating, setCreating] = useState(false);

  // Inspect Tenant Drawer
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [resetPasswordVal, setResetPasswordVal] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);

  async function loadPlans() {
    try {
      const p = await apiRequest('/api/admin/plans');
      setPlans(p.plans || []);
    } catch {
      // ignore
    }
  }

  async function loadUsers() {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (planFilter) qs.set('planSlug', planFilter);
      if (statusFilter) qs.set('status', statusFilter);
      if (roleFilter) qs.set('role', roleFilter);

      const res = await apiRequest(`/api/admin/users?${qs.toString()}`);
      setUsers(res.users || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  useEffect(() => {
    loadUsers();
  }, [debouncedSearch, planFilter, statusFilter, roleFilter]);

  async function openDetail(userId) {
    setLoadingDetail(true);
    setResetPasswordVal('');
    try {
      const res = await apiRequest(`/api/admin/users/${userId}`);
      setDetail(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCreateUser(e) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiRequest('/api/admin/users', {
        method: 'POST',
        body: {
          name: newName,
          email: newEmail,
          password: newPassword,
          planSlug: newPlanSlug,
          role: newRole,
        },
      });
      notify('Tenant account created!', 'success');
      setCreateOpen(false);
      setNewName('');
      setNewEmail('');
      setNewPassword('');
      loadUsers();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateUser(userId, patch, successMsg = 'Account updated.') {
    try {
      const updated = await apiRequest(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: patch,
      });
      notify(successMsg, 'success');
      loadUsers();
      if (detail?.user?.id === userId) {
        setDetail(updated);
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleResetPassword(e) {
    e.preventDefault();
    if (!detail?.user?.id || resetPasswordVal.length < 6) return;
    setResettingPw(true);
    try {
      await apiRequest(`/api/admin/users/${detail.user.id}/reset-password`, {
        method: 'POST',
        body: { password: resetPasswordVal },
      });
      setResetPasswordVal('');
      notify('Password updated successfully.', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setResettingPw(false);
    }
  }

  async function handleImpersonate(userId) {
    try {
      const data = await apiRequest(`/api/admin/users/${userId}/impersonate`, {
        method: 'POST',
      });
      setDetail(null);
      onImpersonate?.(data);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDeleteUser(user) {
    const ok = await confirm({
      title: `Delete tenant "${user.name}"?`,
      description: `Permanently deletes ${user.email} along with all their devices, WhatsApp sessions, campaigns, and logs.`,
      confirmLabel: 'Delete Tenant',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/admin/users/${user.id}`, { method: 'DELETE' });
      notify('Tenant deleted.', 'success');
      setDetail(null);
      loadUsers();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleForceDisconnect(deviceId, logout = false) {
    try {
      await apiRequest(`/api/admin/devices/${deviceId}/disconnect`, {
        method: 'POST',
        body: { logout },
      });
      notify(logout ? 'Device logged out.' : 'Device disconnected.', 'success');
      if (detail?.user?.id) openDetail(detail.user.id);
      loadUsers();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';
  const selectClass =
    'h-9 px-3 rounded-xl text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500';

  return (
    <div className="space-y-4">
      {/* Filter & Actions Bar */}
      <Card className="p-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tenant name or email..."
              className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              className={selectClass}
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value)}
            >
              <option value="">All Plans</option>
              {plans.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              className={selectClass}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Status</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>

            <select
              className={selectClass}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
            >
              <option value="">All Roles</option>
              <option value="user">User</option>
              <option value="admin">Admin</option>
            </select>

            <Button variant="secondary" size="sm" onClick={loadUsers}>
              <RefreshCw size={13} />
            </Button>

            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <UserPlus size={14} /> Add Tenant
            </Button>
          </div>
        </div>
      </Card>

      {/* Tenant List */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-500">Loading tenants...</div>
        ) : !users.length ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No tenant accounts match your filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Tenant</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Devices</th>
                  <th className="py-3 px-4">Msgs (Mo)</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Quick Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {users.map((u) => {
                  const currentSlug = u.subscription?.plan?.slug || 'free';
                  return (
                    <tr
                      key={u.id}
                      onClick={() => openDetail(u.id)}
                      className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 cursor-pointer transition-colors"
                    >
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
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <select
                          className="h-8 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-800 dark:text-zinc-200"
                          value={currentSlug}
                          onChange={(e) => handleUpdateUser(u.id, { planSlug: e.target.value })}
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.slug}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums">
                        <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                          {u.connectedDevices || 0}
                        </span>
                        <span className="text-slate-400"> / {u._count?.devices || 0}</span>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums font-medium">
                        {formatNumber(u.messagesThisMonth)}
                      </td>
                      <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                        <Switch
                          checked={u.isActive}
                          onChange={(val) =>
                            handleUpdateUser(
                              u.id,
                              { isActive: val },
                              val ? 'Account activated.' : 'Account suspended.',
                            )
                          }
                          label={`Toggle ${u.email}`}
                        />
                      </td>
                      <td
                        className="py-3.5 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => openDetail(u.id)}
                          >
                            Inspect
                          </Button>
                          {u.isActive && (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title="Login as this user"
                              onClick={() => handleImpersonate(u.id)}
                            >
                              <LogIn size={14} />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Add Tenant Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Provision New Tenant Account"
        subtitle="Manually create a client account and assign any subscription plan"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateUser} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Full Name
            </label>
            <input
              className={inputClass}
              placeholder="e.g. Rahim Store"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Email Address
            </label>
            <input
              className={inputClass}
              type="email"
              placeholder="client@business.com"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Temporary Password
            </label>
            <input
              className={inputClass}
              type="password"
              minLength={6}
              placeholder="Minimum 6 characters"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Subscription Plan
              </label>
              <select
                className={inputClass}
                value={newPlanSlug}
                onChange={(e) => setNewPlanSlug(e.target.value)}
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.slug}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Role
              </label>
              <select
                className={inputClass}
                value={newRole}
                onChange={(e) => setNewRole(e.target.value)}
              >
                <option value="user">User (Tenant)</option>
                <option value="admin">Admin</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              <UserPlus size={14} /> {creating ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Deep Tenant Inspection Drawer */}
      {(detail || loadingDetail) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
          onClick={() => setDetail(null)}
        >
          <div
            className="w-full max-w-lg bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-zinc-800 h-full shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingDetail && !detail ? (
              <div className="p-10 text-center text-xs text-slate-500">Loading tenant profile...</div>
            ) : (
              <>
                {/* Drawer Header */}
                <div className="px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="h-10 w-10 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {getInitials(detail.user.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                          {detail.user.name}
                        </h3>
                        <Badge status={detail.user.role} />
                      </div>
                      <div className="text-xs font-mono text-slate-500 truncate">
                        {detail.user.email}
                      </div>
                    </div>
                  </div>
                  <Button variant="ghost" size="icon-sm" onClick={() => setDetail(null)}>
                    <X size={16} />
                  </Button>
                </div>

                {/* Drawer Body */}
                <div className="flex-1 overflow-y-auto p-5 space-y-5">
                  {/* Action Strip */}
                  <div className="flex flex-wrap items-center gap-2">
                    {detail.user.isActive && (
                      <Button size="xs" onClick={() => handleImpersonate(detail.user.id)}>
                        <LogIn size={13} /> Login as User
                      </Button>
                    )}
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() =>
                        handleUpdateUser(
                          detail.user.id,
                          { extendDays: 30, subscriptionStatus: 'active' },
                          'Subscription extended by 30 days!',
                        )
                      }
                    >
                      <CalendarPlus size={13} /> Extend +30 Days
                    </Button>
                    <Button
                      variant="secondary"
                      size="xs"
                      onClick={() =>
                        handleUpdateUser(
                          detail.user.id,
                          { role: detail.user.role === 'admin' ? 'user' : 'admin' },
                          'Role updated.',
                        )
                      }
                    >
                      <Shield size={13} />
                      {detail.user.role === 'admin' ? 'Demote to User' : 'Make Admin'}
                    </Button>
                  </div>

                  {/* Subscription & Quota Usage */}
                  {detail.billing?.plan && (
                    <div className="p-4 rounded-2xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {detail.billing.plan.name} Plan
                          </div>
                          <div className="text-[11px] text-slate-500">
                            Expires{' '}
                            {new Date(
                              detail.billing.subscription.currentPeriodEnd,
                            ).toLocaleDateString()}
                          </div>
                        </div>
                        <select
                          className="h-8 px-2.5 rounded-lg text-xs font-medium bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800"
                          value={detail.billing.plan.slug}
                          onChange={(e) =>
                            handleUpdateUser(detail.user.id, { planSlug: e.target.value })
                          }
                        >
                          {plans.map((p) => (
                            <option key={p.id} value={p.slug}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        <QuotaBar
                          label="Messages (Month)"
                          used={detail.billing.usage.messagesThisMonth}
                          limit={detail.billing.plan.maxMessagesPerMonth}
                          compact
                        />
                        <QuotaBar
                          label="Devices"
                          used={detail.billing.usage.devicesUsed}
                          limit={detail.billing.plan.maxDevices}
                          compact
                        />
                        <QuotaBar
                          label="Campaigns (Month)"
                          used={detail.billing.usage.campaignsThisMonth}
                          limit={detail.billing.plan.maxCampaignsPerMonth}
                          compact
                        />
                      </div>
                    </div>
                  )}

                  {/* Tenant's Devices */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      WhatsApp Devices ({detail.devices.length})
                    </h4>
                    {!detail.devices.length ? (
                      <p className="text-xs text-slate-400">No devices configured.</p>
                    ) : (
                      <div className="space-y-2">
                        {detail.devices.map((d) => (
                          <div
                            key={d.id}
                            className="p-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between gap-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Smartphone size={15} className="text-slate-400 shrink-0" />
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                                  {d.name}
                                </div>
                                <div className="text-[11px] font-mono text-slate-500 truncate">
                                  {formatPhone(d.phone)} · {d._count.messages} msgs
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <Badge status={d.status} dot />
                              {d.status === 'connected' && (
                                <Button
                                  variant="danger"
                                  size="xs"
                                  onClick={() => handleForceDisconnect(d.id, false)}
                                  title="Force disconnect"
                                >
                                  <Power size={11} />
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Reset Password */}
                  <form
                    onSubmit={handleResetPassword}
                    className="p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-2.5"
                  >
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 flex items-center gap-1.5">
                      <KeyRound size={13} /> Reset User Password
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        minLength={6}
                        value={resetPasswordVal}
                        onChange={(e) => setResetPasswordVal(e.target.value)}
                        placeholder="New password (min 6 chars)"
                        className="flex-1 h-9 px-3 rounded-xl text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus:outline-none focus:border-emerald-500"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        disabled={resettingPw || resetPasswordVal.length < 6}
                      >
                        Update
                      </Button>
                    </div>
                  </form>

                  {/* Danger Zone */}
                  <div className="p-4 rounded-2xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                        Delete Tenant Account
                      </div>
                      <div className="text-[11px] text-rose-600/80 dark:text-rose-400/80">
                        Removes all devices, sessions, campaigns, and logs.
                      </div>
                    </div>
                    <Button
                      variant="danger"
                      size="xs"
                      onClick={() => handleDeleteUser(detail.user)}
                    >
                      <Trash2 size={12} /> Delete
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
