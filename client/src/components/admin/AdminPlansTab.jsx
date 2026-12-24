import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Check, Users } from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { formatCurrencyCents, formatNumber } from '../../lib/format.js';
import { useConfirm } from '../../context/ConfirmContext.jsx';
import { Card } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import Switch from '../ui/Switch.jsx';
import Modal from '../ui/Modal.jsx';

const EMPTY_FORM = {
  slug: '',
  name: '',
  description: '',
  priceDollars: '0',
  maxDevices: 1,
  maxMessagesPerMonth: 1000,
  maxCampaignsPerMonth: 10,
  maxAutoReplies: 10,
  webhooksEnabled: true,
  apiEnabled: true,
  isActive: true,
};

export default function AdminPlansTab({ notify }) {
  const confirm = useConfirm();
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  async function loadPlans() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/plans');
      setPlans(res.plans || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPlans();
  }, []);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(p) {
    setEditingId(p.id);
    setForm({
      slug: p.slug,
      name: p.name,
      description: p.description,
      priceDollars: String((p.priceMonthlyCents || 0) / 100),
      maxDevices: p.maxDevices,
      maxMessagesPerMonth: p.maxMessagesPerMonth,
      maxCampaignsPerMonth: p.maxCampaignsPerMonth,
      maxAutoReplies: p.maxAutoReplies,
      webhooksEnabled: p.webhooksEnabled,
      apiEnabled: p.apiEnabled,
      isActive: p.isActive,
    });
    setModalOpen(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...(editingId ? {} : { slug: form.slug.trim().toLowerCase() }),
        name: form.name.trim(),
        description: form.description.trim(),
        priceMonthlyCents: Math.max(0, Math.round(Number(form.priceDollars || 0) * 100)),
        maxDevices: Number(form.maxDevices) < 0 ? -1 : Math.max(1, Number(form.maxDevices) || 1),
        maxMessagesPerMonth:
          Number(form.maxMessagesPerMonth) < 0
            ? -1
            : Math.max(1, Number(form.maxMessagesPerMonth) || 100),
        maxCampaignsPerMonth:
          Number(form.maxCampaignsPerMonth) < 0
            ? -1
            : Math.max(0, Number(form.maxCampaignsPerMonth) || 0),
        maxAutoReplies:
          Number(form.maxAutoReplies) < 0
            ? -1
            : Math.max(0, Number(form.maxAutoReplies) || 0),
        webhooksEnabled: Boolean(form.webhooksEnabled),
        apiEnabled: Boolean(form.apiEnabled),
        isActive: Boolean(form.isActive),
      };

      if (editingId) {
        await apiRequest(`/api/admin/plans/${editingId}`, {
          method: 'PATCH',
          body: payload,
        });
        notify('Plan updated! Live immediately on customer Billing page.', 'success');
      } else {
        await apiRequest('/api/admin/plans', {
          method: 'POST',
          body: payload,
        });
        notify('New SaaS plan created!', 'success');
      }
      setModalOpen(false);
      loadPlans();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(plan) {
    try {
      await apiRequest(`/api/admin/plans/${plan.id}`, {
        method: 'PATCH',
        body: { isActive: !plan.isActive },
      });
      notify(plan.isActive ? 'Plan archived from signup/billing.' : 'Plan activated.', 'success');
      loadPlans();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDelete(plan) {
    const ok = await confirm({
      title: `Delete plan "${plan.name}"?`,
      description: 'This plan will be permanently removed from the system.',
      confirmLabel: 'Delete Plan',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/admin/plans/${plan.id}`, { method: 'DELETE' });
      notify('Plan deleted.', 'success');
      loadPlans();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Dynamic Subscription Plans ({plans.length})
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Create or edit pricing and limits live without touching database seeds.
          </p>
        </div>
        <Button size="sm" onClick={openCreate}>
          <Plus size={14} /> Create Plan
        </Button>
      </div>

      {loading ? (
        <Card className="p-8 text-center text-xs text-slate-500">Loading plans...</Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {plans.map((p) => (
            <Card
              key={p.id}
              className={`p-5 flex flex-col justify-between gap-4 ${
                !p.isActive ? 'opacity-65' : ''
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {p.name}
                      </h4>
                      <Badge
                        tone={p.isActive ? 'green' : 'gray'}
                        label={p.isActive ? 'Active' : 'Archived'}
                      />
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 mt-0.5">slug: {p.slug}</div>
                  </div>
                  <Switch
                    checked={p.isActive}
                    onChange={() => handleToggleActive(p)}
                    label={`Toggle plan ${p.name}`}
                  />
                </div>

                <div className="mt-3 flex items-baseline justify-between">
                  <div>
                    <span className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                      {formatCurrencyCents(p.priceMonthlyCents)}
                    </span>
                    <span className="text-xs text-slate-400"> / mo</span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-zinc-400">
                    <Users size={13} /> {p._count?.subscriptions || 0} active
                  </span>
                </div>

                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2 leading-relaxed">
                  {p.description}
                </p>

                <ul className="mt-4 space-y-1.5 text-xs text-slate-700 dark:text-zinc-300">
                  {[
                    p.maxDevices < 0
                      ? 'Unlimited WhatsApp devices'
                      : `${formatNumber(p.maxDevices)} WhatsApp device(s)`,
                    p.maxMessagesPerMonth < 0
                      ? 'Unlimited messages / month'
                      : `${formatNumber(p.maxMessagesPerMonth)} messages / month`,
                    p.maxCampaignsPerMonth < 0
                      ? 'Unlimited campaigns / month'
                      : `${formatNumber(p.maxCampaignsPerMonth)} campaigns / month`,
                    p.maxAutoReplies < 0
                      ? 'Unlimited auto-reply rules'
                      : `${formatNumber(p.maxAutoReplies)} auto-reply rules`,
                    `REST API: ${p.apiEnabled ? 'Enabled' : 'Disabled'} · Webhooks: ${p.webhooksEnabled ? 'Enabled' : 'Disabled'}`,
                  ].map((line) => (
                    <li key={line} className="flex items-center gap-2">
                      <Check size={13} className="text-emerald-500 shrink-0" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-2">
                <Button variant="secondary" size="xs" onClick={() => openEdit(p)}>
                  <Pencil size={12} /> Edit Limits & Price
                </Button>
                {p.slug !== 'free' && (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(p)}
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    title="Delete plan"
                  >
                    <Trash2 size={14} />
                  </Button>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Plan Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? `Edit Plan — ${form.name}` : 'Create New SaaS Plan'}
        subtitle="Changes apply instantly to quota enforcement and the customer pricing page"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Plan Name
              </label>
              <input
                className={inputClass}
                placeholder="e.g. Agency"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Slug (Unique ID)
              </label>
              <input
                className={`${inputClass} font-mono`}
                placeholder="e.g. agency"
                value={form.slug}
                disabled={Boolean(editingId)}
                onChange={(e) => setForm({ ...form, slug: e.target.value })}
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Description
            </label>
            <input
              className={inputClass}
              placeholder="Short pitch shown on pricing cards..."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Price (USD / mo)
              </label>
              <input
                className={inputClass}
                type="number"
                step="0.01"
                min="0"
                value={form.priceDollars}
                onChange={(e) => setForm({ ...form, priceDollars: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Max Devices (-1 = Unlimited)
              </label>
              <input
                className={inputClass}
                type="number"
                min="-1"
                value={form.maxDevices}
                onChange={(e) => setForm({ ...form, maxDevices: e.target.value })}
                required
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Msgs / Mo (-1 = Unlim.)
              </label>
              <input
                className={inputClass}
                type="number"
                min="-1"
                value={form.maxMessagesPerMonth}
                onChange={(e) => setForm({ ...form, maxMessagesPerMonth: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Campaigns / Month (-1 = Unlimited)
              </label>
              <input
                className={inputClass}
                type="number"
                min="-1"
                value={form.maxCampaignsPerMonth}
                onChange={(e) => setForm({ ...form, maxCampaignsPerMonth: e.target.value })}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Auto-Reply Rules (-1 = Unlimited)
              </label>
              <input
                className={inputClass}
                type="number"
                min="-1"
                value={form.maxAutoReplies}
                onChange={(e) => setForm({ ...form, maxAutoReplies: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">REST API</span>
              <Switch
                checked={form.apiEnabled}
                onChange={(v) => setForm({ ...form, apiEnabled: v })}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Webhooks</span>
              <Switch
                checked={form.webhooksEnabled}
                onChange={(v) => setForm({ ...form, webhooksEnabled: v })}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">Active</span>
              <Switch
                checked={form.isActive}
                onChange={(v) => setForm({ ...form, isActive: v })}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Create Plan'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
