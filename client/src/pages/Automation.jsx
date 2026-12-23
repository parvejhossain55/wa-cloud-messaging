import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Bot, Webhook, ArrowRight, RefreshCw } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatRelativeTime } from '../lib/format.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Switch from '../components/ui/Switch.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';

export default function Automation({ devices, onChanged, notify }) {
  const [tab, setTab] = useState('rules');
  const [rules, setRules] = useState([]);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deviceId, setDeviceId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [matchType, setMatchType] = useState('contains');
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    try {
      const [r, w] = await Promise.all([
        apiRequest('/api/auto-replies'),
        apiRequest('/api/webhook-logs?limit=40'),
      ]);
      setRules(r.rules || []);
      setWebhookLogs(w.logs || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  async function handleAddRule(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/auto-replies', {
        method: 'POST',
        body: {
          deviceId: deviceId || null,
          keyword,
          matchType,
          replyText,
        },
      });
      setKeyword('');
      setReplyText('');
      setDeviceId('');
      setModalOpen(false);
      notify('Auto-reply rule created.', 'success');
      loadAll();
      onChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule) {
    try {
      await apiRequest(`/api/auto-replies/${rule.id}`, {
        method: 'PUT',
        body: { isActive: !rule.isActive },
      });
      loadAll();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function deleteRule(id) {
    try {
      await apiRequest(`/api/auto-replies/${id}`, { method: 'DELETE' });
      notify('Rule deleted.', 'success');
      loadAll();
      onChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Automation & Webhooks
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Instant keyword auto-replies and BullMQ outbound webhook delivery tracking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setTab('rules')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'rules'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Auto-Replies ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('webhooks')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'webhooks'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Webhook Logs ({webhookLogs.length})
            </button>
          </div>

          {tab === 'rules' ? (
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus size={14} /> New Rule
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={loadAll}>
              <RefreshCw size={14} /> Refresh
            </Button>
          )}
        </div>
      </div>

      {tab === 'rules' ? (
        !rules.length ? (
          <Card>
            <EmptyState
              icon={Bot}
              title="No auto-reply rules yet"
              description="Automatically answer customer inquiries like 'price', 'menu', or 'support' 24/7."
              action={
                <Button size="sm" onClick={() => setModalOpen(true)}>
                  <Plus size={14} /> Create First Rule
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rules.map((r) => (
              <Card key={r.id} className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="gray" label={r.deviceName || 'All Devices'} />
                      <Badge status={r.matchType} />
                    </div>
                    <Switch
                      checked={r.isActive}
                      onChange={() => toggleRule(r)}
                      label={`Toggle rule ${r.keyword}`}
                    />
                  </div>

                  {/* Flow Visual */}
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-zinc-400 font-medium">When text</span>
                    <span className="font-mono font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100">
                      "{r.keyword}"
                    </span>
                    <ArrowRight size={13} className="text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                      Reply
                    </span>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-zinc-300 bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800 rounded-xl p-3 leading-relaxed whitespace-pre-wrap">
                    {r.replyText}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-zinc-800/80">
                  <span className="text-[11px] text-slate-400">
                    {r.isActive ? 'Active & listening' : 'Paused'}
                  </span>
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => deleteRule(r.id)}
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 size={13} /> Delete
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )
      ) : !webhookLogs.length ? (
        <Card>
          <EmptyState
            icon={Webhook}
            title="No webhook deliveries yet"
            description="Configure a webhook URL on any device under Devices & QR to forward incoming WhatsApp messages."
          />
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Time</th>
                  <th className="py-3 px-4">Device</th>
                  <th className="py-3 px-4">Endpoint</th>
                  <th className="py-3 px-4">Attempt</th>
                  <th className="py-3 px-4">HTTP</th>
                  <th className="py-3 px-4">Error</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {webhookLogs.map((l) => {
                  const ok = l.responseStatus >= 200 && l.responseStatus < 300;
                  return (
                    <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30">
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {formatRelativeTime(l.createdAt)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-zinc-100">
                        {l.deviceName || l.deviceId}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600 dark:text-zinc-300 max-w-xs truncate">
                        {l.url}
                      </td>
                      <td className="py-3 px-4 tabular-nums">#{l.attempt || 1}</td>
                      <td className="py-3 px-4">
                        <Badge tone={ok ? 'green' : 'red'} label={l.responseStatus || 'ERR'} />
                      </td>
                      <td className="py-3 px-4 text-rose-600 dark:text-rose-400">
                        {l.errorMessage || '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* New Rule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New Auto-Reply Rule"
        subtitle="Trigger an instant automated reply when incoming text matches a keyword"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleAddRule} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Scope
            </label>
            <select
              className={inputClass}
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              <option value="">All My Devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Keyword
              </label>
              <input
                className={inputClass}
                placeholder="e.g. price, menu"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Match Type
              </label>
              <select
                className={inputClass}
                value={matchType}
                onChange={(e) => setMatchType(e.target.value)}
              >
                <option value="contains">Contains</option>
                <option value="exact">Exact Match</option>
                <option value="starts_with">Starts With</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Auto-Reply Message
            </label>
            <textarea
              rows={4}
              className="w-full p-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              placeholder="Thanks for messaging us! Here is our price list..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              required
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              <Plus size={14} /> {saving ? 'Saving...' : 'Save Rule'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
