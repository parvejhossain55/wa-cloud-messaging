import React, { useState } from 'react';
import {
  Plus,
  QrCode,
  Power,
  Trash2,
  Copy,
  RefreshCw,
  Webhook,
  Eye,
  EyeOff,
  Smartphone,
  LogOut,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatPhone } from '../lib/format.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';

export default function Devices({ devices, billing, onReload, onOpenQr, onNavigate, notify }) {
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState({});
  const [editingWebhook, setEditingWebhook] = useState(null);
  const [webhookUrl, setWebhookUrl] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [savingWebhook, setSavingWebhook] = useState(false);

  const maxDevices = billing?.plan?.maxDevices;
  const atLimit = typeof maxDevices === 'number' && devices.length >= maxDevices;

  async function handleCreate(e) {
    e.preventDefault();
    if (!name.trim()) return;
    setCreating(true);
    try {
      const data = await apiRequest('/api/devices', { method: 'POST', body: { name } });
      setName('');
      setAddOpen(false);
      notify('Device created! Scan the QR code to link WhatsApp.', 'success');
      onReload();
      if (data.device) {
        await apiRequest(`/api/devices/${data.device.id}/connect`, { method: 'POST' }).catch(() => {});
        onOpenQr(data.device);
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleConnect(device) {
    try {
      await apiRequest(`/api/devices/${device.id}/connect`, { method: 'POST' });
      onOpenQr(device);
      onReload();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDisconnect(device, logout) {
    try {
      await apiRequest(`/api/devices/${device.id}/disconnect`, {
        method: 'POST',
        body: { logout },
      });
      notify(logout ? 'Device logged out & session cleared.' : 'Device disconnected.', 'success');
      onReload();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleRotateKey(device) {
    if (!window.confirm(`Rotate API key for "${device.name}"? Old integrations will stop working.`)) {
      return;
    }
    try {
      await apiRequest(`/api/devices/${device.id}/rotate-key`, { method: 'POST' });
      notify('API key rotated.', 'success');
      onReload();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDelete(device) {
    if (!window.confirm(`Delete "${device.name}" and wipe its PostgreSQL WhatsApp session?`)) return;
    try {
      await apiRequest(`/api/devices/${device.id}`, { method: 'DELETE' });
      notify('Device deleted.', 'success');
      onReload();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function openWebhookEditor(device) {
    setEditingWebhook(device);
    setWebhookUrl(device.webhookUrl || '');
    setWebhookSecret(device.webhookSecret || '');
  }

  async function saveWebhook(e) {
    e.preventDefault();
    setSavingWebhook(true);
    try {
      await apiRequest(`/api/devices/${editingWebhook.id}/webhook`, {
        method: 'PUT',
        body: { webhookUrl, webhookSecret },
      });
      notify('Webhook configuration saved.', 'success');
      setEditingWebhook(null);
      onReload();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSavingWebhook(false);
    }
  }

  function copyText(text, label) {
    navigator.clipboard.writeText(text);
    notify(`${label} copied to clipboard.`, 'success');
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              WhatsApp Devices
            </h2>
            {typeof maxDevices === 'number' && (
              <Badge
                tone={atLimit ? 'amber' : 'gray'}
                label={`${devices.length} / ${maxDevices} slots`}
              />
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Pair multiple WhatsApp numbers via QR code, manage per-device API keys, and configure webhooks.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          {atLimit ? (
            <Button onClick={() => onNavigate('billing')}>
              <Sparkles size={15} /> Upgrade Plan
            </Button>
          ) : (
            <Button onClick={() => setAddOpen(true)}>
              <Plus size={16} /> Add Device
            </Button>
          )}
        </div>
      </div>

      {/* Devices Grid */}
      {!devices.length ? (
        <Card>
          <EmptyState
            icon={Smartphone}
            title="No WhatsApp devices linked yet"
            description="Create your first device slot, scan the QR code from WhatsApp, and start automating messages."
            action={
              <Button onClick={() => setAddOpen(true)}>
                <Plus size={15} /> Add First Device
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {devices.map((d) => {
            const isRevealed = Boolean(revealedKeys[d.id]);
            const maskedKey = `${d.apiKey.slice(0, 12)}••••••••${d.apiKey.slice(-4)}`;

            return (
              <Card
                key={d.id}
                className="flex flex-col justify-between p-5 hover:border-slate-300 dark:hover:border-zinc-700 transition-all"
              >
                <div>
                  {/* Card Top */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 ${
                          d.status === 'connected'
                            ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                            : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
                        }`}
                      >
                        <Smartphone size={20} />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                          {d.name}
                        </h3>
                        <p className="text-xs font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                          {formatPhone(d.phone)}
                        </p>
                      </div>
                    </div>
                    <Badge status={d.status} dot pulse={d.status === 'connected'} />
                  </div>

                  {/* API Key Box */}
                  <div className="mt-4 p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                      <span>REST API Key</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedKeys((prev) => ({ ...prev, [d.id]: !prev[d.id] }))
                          }
                          className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                          title={isRevealed ? 'Hide key' : 'Reveal key'}
                        >
                          {isRevealed ? <EyeOff size={13} /> : <Eye size={13} />}
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(d.apiKey, 'API Key')}
                          className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                          title="Copy API key"
                        >
                          <Copy size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRotateKey(d)}
                          className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-800 text-slate-500 dark:text-zinc-400 cursor-pointer"
                          title="Rotate API key"
                        >
                          <RefreshCw size={13} />
                        </button>
                      </div>
                    </div>
                    <div className="font-mono text-xs text-slate-700 dark:text-zinc-300 truncate">
                      {isRevealed ? d.apiKey : maskedKey}
                    </div>
                  </div>

                  {/* Webhook Row */}
                  <div className="mt-3 flex items-center justify-between gap-2 text-xs px-1">
                    <div className="flex items-center gap-1.5 text-slate-500 dark:text-zinc-400 min-w-0">
                      <Webhook size={13} className="shrink-0" />
                      <span className="truncate font-mono text-[11px]">
                        {d.webhookUrl || 'No webhook configured'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openWebhookEditor(d)}
                      className="text-emerald-600 dark:text-emerald-400 font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      {d.webhookUrl ? 'Edit' : 'Setup'}
                    </button>
                  </div>
                </div>

                {/* Actions Footer */}
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {d.status !== 'connected' ? (
                      <Button size="sm" onClick={() => handleConnect(d)}>
                        <QrCode size={14} />
                        {d.status === 'qr' ? 'View QR' : 'Connect QR'}
                      </Button>
                    ) : (
                      <>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => handleDisconnect(d, false)}
                        >
                          <Power size={13} /> Pause
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleDisconnect(d, true)}
                        >
                          <LogOut size={13} /> Logout
                        </Button>
                      </>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => handleDelete(d)}
                    title="Delete device"
                    className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                  >
                    <Trash2 size={15} />
                  </Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Device Modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add WhatsApp Device"
        subtitle="Give this line a recognizable label (e.g. Support Line, Sales, OTP Gateway)"
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Device Name
            </label>
            <input
              className={inputClass}
              placeholder="e.g. Support Line"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={100}
              autoFocus
              required
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={creating}>
              <Plus size={15} />
              {creating ? 'Creating...' : 'Create & Show QR'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Webhook Editor Modal */}
      <Modal
        open={Boolean(editingWebhook)}
        onClose={() => setEditingWebhook(null)}
        title={editingWebhook ? `Webhook — ${editingWebhook.name}` : ''}
        subtitle="Incoming messages are delivered via BullMQ with 3 automatic exponential retries"
        maxWidth="max-w-md"
      >
        <form onSubmit={saveWebhook} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Webhook Endpoint URL
            </label>
            <input
              className={inputClass}
              type="url"
              placeholder="https://your-app.com/webhooks/whatsapp"
              value={webhookUrl}
              onChange={(e) => setWebhookUrl(e.target.value)}
            />
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              Leave blank to disable incoming webhooks for this device.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Signing Secret (Optional)
            </label>
            <input
              className={inputClass}
              placeholder="Sent as HMAC-SHA256 in X-Webhook-Signature"
              value={webhookSecret}
              onChange={(e) => setWebhookSecret(e.target.value)}
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEditingWebhook(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={savingWebhook}>
              {savingWebhook ? 'Saving...' : 'Save Webhook'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
