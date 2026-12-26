import React, { useEffect, useState } from 'react';
import {
  Play,
  Pause,
  Square,
  Trash2,
  UploadCloud,
  Paperclip,
  Eye,
  Plus,
  Megaphone,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatNumber } from '../lib/format.js';
import { useConfirm } from '../context/ConfirmContext.jsx';
import { Card, CardHeader, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Modal from '../components/ui/Modal.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import LocalMediaPreview from '../components/ui/LocalMediaPreview.jsx';
import WhatsAppPreview from '../components/WhatsAppPreview.jsx';

export default function Campaigns({ devices, campaignEvent, onChanged, notify }) {
  const confirm = useConfirm();
  const [tab, setTab] = useState('list');
  const [campaigns, setCampaigns] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [deviceId, setDeviceId] = useState('');
  const [name, setName] = useState('');
  const [messageTemplate, setMessageTemplate] = useState('Hello {{name}}, ');
  const [contactsText, setContactsText] = useState('');
  const [csvFile, setCsvFile] = useState(null);
  const [mediaFile, setMediaFile] = useState(null);
  const [delayMinSec, setDelayMinSec] = useState(6);
  const [delayMaxSec, setDelayMaxSec] = useState(15);
  const [defaultCountry] = useState('BD');
  const [autoStart, setAutoStart] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [viewingMessages, setViewingMessages] = useState([]);

  async function loadCampaigns() {
    try {
      const data = await apiRequest('/api/campaigns');
      setCampaigns(data.campaigns || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    loadCampaigns();
    apiRequest('/api/templates')
      .then((res) => setTemplates(res.templates || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!campaignEvent) return;
    setCampaigns((prev) =>
      prev.map((c) => (c.id === campaignEvent.id ? { ...c, ...campaignEvent } : c)),
    );
  }, [campaignEvent]);

  const targetDeviceId =
    deviceId || devices.find((d) => d.status === 'connected')?.id || devices[0]?.id || '';
  const selectedDevice = devices.find((d) => d.id === targetDeviceId);

  async function handleCreate(e) {
    e.preventDefault();
    if (!targetDeviceId) return notify('Add a WhatsApp device first.', 'error');

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', targetDeviceId);
      fd.append('name', name);
      fd.append('messageTemplate', messageTemplate);
      fd.append('contactsText', contactsText);
      fd.append('delayMinSec', String(delayMinSec));
      fd.append('delayMaxSec', String(delayMaxSec));
      fd.append('defaultCountry', defaultCountry);
      fd.append('autoStart', String(autoStart));
      if (csvFile) fd.append('csv', csvFile);
      if (mediaFile) fd.append('media', mediaFile);

      const data = await apiRequest('/api/campaigns', { method: 'POST', body: fd });
      notify(
        `Campaign created with ${data.importedCount} valid numbers${
          data.invalidCount ? ` (${data.invalidCount} skipped)` : ''
        }.`,
        'success',
      );
      setName('');
      setContactsText('');
      setCsvFile(null);
      setMediaFile(null);
      setTab('list');
      loadCampaigns();
      onChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function runAction(id, action) {
    try {
      await apiRequest(`/api/campaigns/${id}/${action}`, { method: 'POST' });
      notify(`Campaign ${action}ed.`, 'success');
      loadCampaigns();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function handleDelete(id) {
    const ok = await confirm({
      title: 'Delete this campaign?',
      description: 'All pending queued messages for this campaign will be cancelled and removed.',
      confirmLabel: 'Delete Campaign',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await apiRequest(`/api/campaigns/${id}`, { method: 'DELETE' });
      notify('Campaign deleted.', 'success');
      loadCampaigns();
      onChanged?.();
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function openMessages(camp) {
    setViewing(camp);
    setViewingMessages([]);
    try {
      const data = await apiRequest(`/api/campaigns/${camp.id}/messages`);
      setViewingMessages(data.messages || []);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const previewMsg = messageTemplate.replace(/\{\{\s*name\s*\}\}/gi, 'Rahim');
  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <div className="space-y-6">
      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Bulk Campaigns
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Queue personalized CSV broadcasts via Redis + BullMQ with anti-ban random delays.
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 self-start">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              tab === 'list'
                ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            All Campaigns ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              tab === 'create'
                ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-zinc-400'
            }`}
          >
            <Plus size={13} /> New Campaign
          </button>
        </div>
      </div>

      {tab === 'create' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-7">
            <CardHeader
              title="Campaign Builder"
              description="Use {{name}} or any CSV header name for dynamic personalization"
            />
            <CardBody className="pt-2">
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      Campaign Name
                    </label>
                    <input
                      className={inputClass}
                      placeholder="e.g. Eid Flash Sale"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      Sending Device
                    </label>
                    <select
                      className={inputClass}
                      value={targetDeviceId}
                      onChange={(e) => setDeviceId(e.target.value)}
                      required
                    >
                      <option value="">-- Select Device --</option>
                      {devices.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.status})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    Message Template
                  </label>
                  <textarea
                    rows={4}
                    className="w-full p-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    value={messageTemplate}
                    onChange={(e) => setMessageTemplate(e.target.value)}
                    placeholder="Hi {{name}}, your order is ready!"
                  />
                  {templates.length > 0 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const found = templates.find((t) => String(t.id) === e.target.value);
                        if (found) setMessageTemplate(found.body);
                        e.target.value = '';
                      }}
                      className="mt-2 w-full h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    >
                      <option value="">Insert saved template...</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Anti-Ban Timing */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      Min Delay (s)
                    </label>
                    <input
                      className={inputClass}
                      type="number"
                      min="2"
                      value={delayMinSec}
                      onChange={(e) => setDelayMinSec(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                      Max Delay (s)
                    </label>
                    <input
                      className={inputClass}
                      type="number"
                      min="2"
                      value={delayMaxSec}
                      onChange={(e) => setDelayMaxSec(Number(e.target.value))}
                    />
                  </div>
                </div>

                {/* Contacts CSV / Text */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Recipients (Paste CSV or upload file)
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline cursor-pointer">
                      <UploadCloud size={14} />
                      {csvFile ? csvFile.name : 'Upload .csv'}
                      <input
                        type="file"
                        hidden
                        accept=".csv,.txt"
                        onChange={(e) => setCsvFile(e.target.files?.[0] || null)}
                      />
                    </label>
                  </div>
                  {csvFile ? (
                    <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 text-xs">
                      <span className="font-medium text-emerald-800 dark:text-emerald-200 truncate">
                        CSV loaded: {csvFile.name}
                      </span>
                      <Button variant="ghost" size="icon-sm" onClick={() => setCsvFile(null)}>
                        <X size={14} />
                      </Button>
                    </div>
                  ) : (
                    <textarea
                      rows={5}
                      className="w-full p-3.5 rounded-xl text-xs font-mono bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                      placeholder={'phone,name\n+14155552671,Alice\n+447911123456,Bob\n+8801712345678,Rahim\n+971501234567,Omar'}
                      value={contactsText}
                      onChange={(e) => setContactsText(e.target.value)}
                    />
                  )}
                </div>

                {/* Optional Media */}
                <div className="space-y-3 pt-1">
                  {mediaFile && (
                    <LocalMediaPreview
                      file={mediaFile}
                      onRemove={() => setMediaFile(null)}
                    />
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-700 cursor-pointer">
                      <Paperclip size={14} />
                      {mediaFile ? 'Change Attachment' : 'Attach Image / Video / PDF'}
                      <input
                        type="file"
                        className="sr-only"
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                        onClick={(e) => {
                          e.target.value = '';
                        }}
                        onChange={(e) => {
                          const picked = e.target.files?.[0] || null;
                          if (picked) setMediaFile(picked);
                        }}
                      />
                    </label>

                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoStart}
                        onChange={(e) => setAutoStart(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      Start immediately
                    </label>
                  </div>
                </div>

                <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={submitting}>
                  {submitting ? 'Creating Campaign...' : 'Create Campaign'}
                </Button>
              </form>
            </CardBody>
          </Card>

          <div className="lg:col-span-5 lg:sticky lg:top-22">
            <WhatsAppPreview
              recipient="8801712345678"
              deviceName={selectedDevice?.name}
              message={previewMsg}
              file={mediaFile}
              subtitle="Sample Contact Preview (Rahim)"
            />
          </div>
        </div>
      ) : !campaigns.length ? (
        <Card>
          <EmptyState
            icon={Megaphone}
            title="No bulk campaigns yet"
            description="Import a CSV contact list, craft a personalized template, and let BullMQ deliver with safe random delays."
            action={
              <Button onClick={() => setTab('create')}>
                <Plus size={15} /> Create First Campaign
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-3.5">
          {campaigns.map((c) => {
            const done = Number(c.sentCount || 0) + Number(c.failedCount || 0);
            const pct = c.totalCount ? Math.round((done / c.totalCount) * 100) : 0;

            return (
              <Card key={c.id} className="p-5">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h3 className="font-semibold text-base text-slate-900 dark:text-white truncate">
                        {c.name}
                      </h3>
                      <Badge status={c.status} dot pulse={c.status === 'running'} />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-zinc-400">
                      <span>Device: {c.deviceName || c.deviceId}</span>
                      <span>·</span>
                      <span>
                        Delay: {c.delayMinSec}–{c.delayMaxSec}s
                      </span>
                      <span>·</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                        {formatNumber(c.sentCount)} sent
                      </span>
                      {c.failedCount > 0 && (
                        <>
                          <span>·</span>
                          <span className="text-rose-600 dark:text-rose-400 font-medium">
                            {formatNumber(c.failedCount)} failed
                          </span>
                        </>
                      )}
                      <span>·</span>
                      <span>{formatNumber(c.totalCount)} total</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {(c.status === 'pending' || c.status === 'paused') && (
                      <Button size="sm" onClick={() => runAction(c.id, 'start')}>
                        <Play size={13} /> {c.status === 'paused' ? 'Resume' : 'Start'}
                      </Button>
                    )}
                    {c.status === 'running' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => runAction(c.id, 'pause')}
                      >
                        <Pause size={13} /> Pause
                      </Button>
                    )}
                    {['pending', 'running', 'paused'].includes(c.status) && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => runAction(c.id, 'cancel')}
                      >
                        <Square size={12} /> Cancel
                      </Button>
                    )}
                    <Button variant="secondary" size="sm" onClick={() => openMessages(c)}>
                      <Eye size={13} /> Queue
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => handleDelete(c.id)}
                      className="text-slate-400 hover:text-rose-600 dark:hover:text-rose-400"
                    >
                      <Trash2 size={14} />
                    </Button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-4 space-y-1">
                  <div className="flex justify-between text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                    <span>Delivery Progress</span>
                    <span className="tabular-nums">{pct}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Campaign Messages Inspector Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing ? `Campaign Queue — ${viewing.name}` : ''}
        subtitle={viewing ? `${viewing.sentCount} sent · ${viewing.failedCount} failed · ${viewing.totalCount} total` : ''}
        maxWidth="max-w-3xl"
      >
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-zinc-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-4">Recipient</th>
                <th className="py-2.5 pr-4">Message</th>
                <th className="py-2.5 pr-4">Status</th>
                <th className="py-2.5">Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
              {viewingMessages.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-4 whitespace-nowrap">
                    <div className="font-mono font-medium text-slate-900 dark:text-zinc-100">
                      {m.recipient}
                    </div>
                    {m.recipientName && (
                      <div className="text-[11px] text-slate-500">{m.recipientName}</div>
                    )}
                  </td>
                  <td className="py-3 pr-4 max-w-xs text-slate-700 dark:text-zinc-300">
                    {m.body || '—'}
                  </td>
                  <td className="py-3 pr-4">
                    <Badge status={m.status} />
                  </td>
                  <td className="py-3 text-rose-600 dark:text-rose-400">
                    {m.errorMessage || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
