import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Bot,
  Webhook,
  RefreshCw,
  Search,
  ArrowRight,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatRelativeTime } from '../lib/format.js';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Switch from '../components/ui/Switch.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import WhatsAppText from '../components/ui/WhatsAppText.jsx';
import AwayModePanel from '../components/AwayModePanel.jsx';

export default function Automation({ devices, onChanged, notify }) {
  const confirm = useConfirm();
  const [tab, setTab] = useState('rules');
  const [rules, setRules] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [webhookLogs, setWebhookLogs] = useState([]);
  const [search, setSearch] = useState('');
  const [deviceFilter, setDeviceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState(null);
  const [deviceId, setDeviceId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [matchType, setMatchType] = useState('contains');
  const [replyText, setReplyText] = useState('');
  const [saving, setSaving] = useState(false);
  const textareaRef = useRef(null);

  async function loadAll() {
    try {
      const [r, w, t] = await Promise.all([
        apiRequest('/api/auto-replies'),
        apiRequest('/api/webhook-logs?limit=40'),
        apiRequest('/api/templates').catch(() => ({ templates: [] })),
      ]);
      setRules(r.rules || []);
      setWebhookLogs(w.logs || []);
      setTemplates(t.templates || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (deviceFilter === 'global' && r.deviceId) return false;
      if (deviceFilter !== 'all' && deviceFilter !== 'global' && r.deviceId !== deviceFilter) {
        return false;
      }
      if (statusFilter === 'active' && !r.isActive) return false;
      if (statusFilter === 'paused' && r.isActive) return false;
      if (q) {
        const hay = `${r.keyword} ${r.replyText} ${r.deviceName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rules, search, deviceFilter, statusFilter]);

  function openCreate() {
    setEditingRule(null);
    setDeviceId('');
    setKeyword('');
    setMatchType('contains');
    setReplyText('');
    setModalOpen(true);
  }

  function openEdit(rule) {
    setEditingRule(rule);
    setDeviceId(rule.deviceId || '');
    setKeyword(rule.keyword);
    setMatchType(rule.matchType);
    setReplyText(rule.replyText);
    setModalOpen(true);
  }

  function appendFormat(wrapper) {
    const el = textareaRef.current;
    if (!el) {
      setReplyText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${wrapper}text${wrapper}`);
      return;
    }
    const start = el.selectionStart ?? replyText.length;
    const end = el.selectionEnd ?? replyText.length;
    const selected = replyText.slice(start, end) || 'text';
    const next = `${replyText.slice(0, start)}${wrapper}${selected}${wrapper}${replyText.slice(end)}`;
    setReplyText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + wrapper.length, start + wrapper.length + selected.length);
    });
  }

  function insertLinePrefix(prefix, numbered = false) {
    const el = textareaRef.current;
    if (!el) {
      setReplyText((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${prefix}item`);
      return;
    }
    const start = el.selectionStart ?? replyText.length;
    const end = el.selectionEnd ?? replyText.length;
    const lineStart = replyText.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = replyText.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? replyText.length : lineEndIdx;
    const block = replyText.slice(lineStart, lineEnd);
    const updated = block
      .split('\n')
      .map((line, idx) => `${numbered ? `${idx + 1}. ` : prefix}${line || 'item'}`)
      .join('\n');
    const next = `${replyText.slice(0, lineStart)}${updated}${replyText.slice(lineEnd)}`;
    setReplyText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + updated.length);
    });
  }

  async function handleSaveRule(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        deviceId: deviceId || null,
        keyword,
        matchType,
        replyText,
      };
      if (editingRule) {
        await apiRequest(`/api/auto-replies/${editingRule.id}`, {
          method: 'PUT',
          body: payload,
        });
        notify('Bot rule updated.', 'success');
      } else {
        await apiRequest('/api/auto-replies', {
          method: 'POST',
          body: payload,
        });
        notify('Bot rule created.', 'success');
      }
      setModalOpen(false);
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

  async function deleteRule(rule) {
    const ok = await confirm({
      title: `Delete rule "${rule.keyword}"?`,
      description: 'Auto-replies matching this keyword will immediately stop sending.',
      confirmLabel: 'Delete Rule',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/auto-replies/${rule.id}`, { method: 'DELETE' });
      notify('Rule deleted.', 'success');
      loadAll();
      onChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  const activeCount = rules.filter((r) => r.isActive).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Bots
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Manage automated keyword replies ({activeCount} active) and monitor webhook deliveries.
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
              Rules ({rules.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('away')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                tab === 'away'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              Away / OOO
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
            <Button size="sm" onClick={openCreate}>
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
        <>
          {/* Search & Filter Bar */}
          {rules.length > 0 && (
            <Card className="p-3.5 flex flex-col md:flex-row md:items-center gap-3">
              <div className="relative flex-1">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search keyword or reply message..."
                  className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={deviceFilter}
                  onChange={(e) => setDeviceFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">All Scopes</option>
                  <option value="global">Global (All Devices)</option>
                  {devices.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500"
                >
                  <option value="all">All Status</option>
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                </select>
              </div>
            </Card>
          )}

          {!rules.length ? (
            <Card>
              <EmptyState
                icon={Bot}
                title="No bot rules yet"
                description="Automatically answer customer inquiries like 'price', 'menu', or 'support' 24/7."
                action={
                  <Button size="sm" onClick={openCreate}>
                    <Plus size={14} /> Create First Rule
                  </Button>
                }
              />
            </Card>
          ) : !filteredRules.length ? (
            <Card>
              <EmptyState
                icon={Search}
                title="No matching rules"
                description="Try adjusting your search or filter criteria."
              />
            </Card>
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Trigger</th>
                      <th className="py-3 px-4">Scope</th>
                      <th className="py-3 px-4">Reply Preview</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                    {filteredRules.map((r) => (
                      <tr
                        key={r.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-zinc-800/30 transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap align-top">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100">
                              {r.keyword}
                            </span>
                            <ArrowRight size={12} className="text-emerald-500 shrink-0" />
                          </div>
                          <div className="mt-1.5">
                            <Badge status={r.matchType} />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap align-top">
                          <Badge tone="gray" label={r.deviceName || 'All Devices'} />
                        </td>
                        <td className="py-3.5 px-4 max-w-md align-top">
                          <div className="text-xs text-slate-700 dark:text-zinc-300 whitespace-pre-wrap break-words line-clamp-3 leading-relaxed">
                            <WhatsAppText text={r.replyText} />
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap align-top">
                          <Switch
                            checked={r.isActive}
                            onChange={() => toggleRule(r)}
                            label={`Toggle rule ${r.keyword}`}
                          />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap align-top">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="secondary"
                              size="xs"
                              onClick={() => openEdit(r)}
                            >
                              <Pencil size={12} /> Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => deleteRule(r)}
                              className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                              title="Delete rule"
                            >
                              <Trash2 size={14} />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      ) : tab === 'away' ? (
        <AwayModePanel
          devices={devices}
          templates={templates}
          onSaved={onChanged}
          notify={notify}
        />
      ) : !webhookLogs.length ? (
        <Card>
          <EmptyState
            icon={Webhook}
            title="No webhook deliveries yet"
            description="Configure your Account Webhook URL under REST API to forward incoming WhatsApp messages."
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

      {/* Create / Edit Rule Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingRule ? 'Edit Bot Rule' : 'New Bot Rule'}
        subtitle="Trigger an automated WhatsApp reply when an incoming message matches"
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleSaveRule} className="space-y-4">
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
            {templates.length > 0 && (
              <div className="mb-3">
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Reply Template (Optional)
                </label>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const found = templates.find((t) => String(t.id) === e.target.value);
                    if (found) setReplyText(found.body);
                    e.target.value = '';
                  }}
                  className="w-full h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                >
                  <option value="">Select a saved template...</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                Auto-Reply Message
              </label>
              <div className="flex items-center gap-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => appendFormat('*')}
                  title="Bold (*text*)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('_')}
                  title="Italic (_text_)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 italic hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('~')}
                  title="Strikethrough (~text~)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 line-through hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  S
                </button>
                <button
                  type="button"
                  onClick={() => appendFormat('`')}
                  title="Inline Code (`text`)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-mono hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  &lt;/&gt;
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('- ')}
                  title="Bulleted List (- item)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  • List
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('1. ', true)}
                  title="Numbered List (1. item)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  1.
                </button>
                <button
                  type="button"
                  onClick={() => insertLinePrefix('> ')}
                  title="Quote (> text)"
                  className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                >
                  &gt;
                </button>
              </div>
            </div>

            <textarea
              ref={textareaRef}
              rows={4}
              className="w-full p-3 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-y"
              placeholder="Write your automated reply..."
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              required
            />
          </div>

          {replyText.trim() && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-800 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                Preview
              </div>
              <WhatsAppText text={replyText} />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : editingRule ? 'Save Changes' : 'Create Rule'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
