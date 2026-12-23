import React, { useEffect, useState } from 'react';
import {
  Search,
  ArrowRight,
  Paperclip,
  ScrollText,
  ChevronLeft,
  ChevronRight,
  Download,
  MessagesSquare,
  RotateCcw,
  Copy,
  Image as ImageIcon,
  Mic,
  Video,
  Lock,
} from 'lucide-react';
import { apiRequest, getExportCsvUrl } from '../lib/api.js';
import { formatContactDisplay, formatNumber, formatRelativeTime } from '../lib/format.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import MessageDetailDrawer from '../components/logs/MessageDetailDrawer.jsx';
import DeliveryTicks from '../components/logs/DeliveryTicks.jsx';

function MediaPill({ mediaType, fileName }) {
  if (!mediaType || mediaType === 'none') return null;
  const Icon =
    mediaType === 'image' || mediaType === 'sticker'
      ? ImageIcon
      : mediaType === 'audio'
      ? Mic
      : mediaType === 'video'
      ? Video
      : Paperclip;

  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
      <Icon size={11} className="shrink-0" />
      <span className="truncate max-w-[180px]">{fileName || mediaType}</span>
    </span>
  );
}

export default function Logs({ devices, messageEvent, onOpenInbox, notify }) {
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState({
    all: 0,
    sent: 0,
    delivered: 0,
    read: 0,
    received: 0,
    failed: 0,
  });
  const [page, setPage] = useState(1);
  const [deviceId, setDeviceId] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [range, setRange] = useState('all');
  const [hasMedia, setHasMedia] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedMessage, setSelectedMessage] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => clearTimeout(t);
  }, [search]);

  async function loadLogs(targetPage = page) {
    try {
      const qs = new URLSearchParams({ page: String(targetPage), limit: '25' });
      if (deviceId) qs.set('deviceId', deviceId);
      if (status) qs.set('status', status);
      if (source) qs.set('source', source);
      if (range && range !== 'all') qs.set('range', range);
      if (hasMedia) qs.set('hasMedia', 'true');
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const data = await apiRequest(`/api/messages?${qs.toString()}`);
      setMessages(data.messages || []);
      setTotal(data.total || 0);
      if (data.summary) setSummary(data.summary);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    setPage(1);
    loadLogs(1);
  }, [deviceId, status, source, range, hasMedia, debouncedSearch]);

  // Real-time SSE auto-updates for Logs & open Detail Drawer
  useEffect(() => {
    if (!messageEvent?.id) return;

    setSelectedMessage((cur) =>
      cur && cur.id === messageEvent.id ? { ...cur, ...messageEvent } : cur,
    );

    if (page === 1) {
      loadLogs(1);
    }
  }, [messageEvent]);

  async function handleQuickRetry(e, msg) {
    e.stopPropagation();
    try {
      await apiRequest(`/api/messages/${msg.id}/retry`, { method: 'POST' });
      notify('Message retried and sent!', 'success');
      loadLogs(page);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  function handleCopyPhone(e, recipient) {
    e.stopPropagation();
    navigator.clipboard.writeText(recipient);
    notify('Contact copied.', 'success');
  }

  const exportUrl = getExportCsvUrl({
    deviceId,
    status,
    source,
    range: range !== 'all' ? range : '',
    hasMedia: hasMedia ? 'true' : '',
    search: debouncedSearch,
  });

  const totalPages = Math.max(1, Math.ceil(total / 25));

  const kpiFilters = [
    { id: '', label: 'All Messages', count: summary.all, tone: 'text-slate-900 dark:text-white' },
    { id: 'sent', label: 'Sent ✓', count: summary.sent, tone: 'text-slate-700 dark:text-zinc-200' },
    { id: 'delivered', label: 'Delivered ✓✓', count: summary.delivered, tone: 'text-emerald-600 dark:text-emerald-400' },
    { id: 'read', label: 'Read ✓✓', count: summary.read, tone: 'text-sky-600 dark:text-sky-400' },
    { id: 'received', label: 'Inbound', count: summary.received, tone: 'text-violet-600 dark:text-violet-400' },
    { id: 'failed', label: 'Failed', count: summary.failed, tone: 'text-rose-600 dark:text-rose-400' },
  ];

  const chipClass = (active) =>
    `px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500 dark:text-emerald-300'
        : 'bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700'
    }`;

  return (
    <div className="space-y-5">
      {/* Clickable Delivery Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {kpiFilters.map((item) => {
          const active = status === item.id;
          return (
            <button
              key={item.id || 'all'}
              type="button"
              onClick={() => setStatus(active && item.id !== '' ? '' : item.id)}
              className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-500 ring-1 ring-emerald-500/30'
                  : 'bg-white dark:bg-zinc-900/90 border-slate-200/80 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                {item.label}
              </div>
              <div className={`font-display text-xl font-bold mt-1 tabular-nums ${item.tone}`}>
                {formatNumber(item.count)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Toolbar */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          {/* Search */}
          <div className="relative flex-1">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
              placeholder="Search phone, contact name, message text, or attachment..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              className="h-9 px-3 rounded-xl text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
            >
              <option value="">All Devices</option>
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              className="h-9 px-3 rounded-xl text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500"
              value={source}
              onChange={(e) => setSource(e.target.value)}
            >
              <option value="">All Sources</option>
              <option value="single">Quick Send</option>
              <option value="bulk">Bulk Campaign</option>
              <option value="api">REST API</option>
              <option value="auto_reply">Auto-Reply</option>
              <option value="incoming">Incoming</option>
            </select>

            <a href={exportUrl} download>
              <Button variant="secondary" size="sm">
                <Download size={13} /> Export CSV
              </Button>
            </a>
          </div>
        </div>

        {/* Date & Media Chips */}
        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'all', label: 'All Time' },
            { id: 'today', label: 'Today' },
            { id: '7d', label: 'Last 7 Days' },
            { id: '30d', label: 'Last 30 Days' },
          ].map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={chipClass(range === r.id)}
            >
              {r.label}
            </button>
          ))}

          <span className="h-4 w-px bg-slate-200 dark:bg-zinc-800 mx-0.5 hidden sm:inline-block" />

          <button
            type="button"
            onClick={() => setHasMedia((v) => !v)}
            className={chipClass(hasMedia)}
          >
            Has Media
          </button>

          {(deviceId || status || source || range !== 'all' || hasMedia || search) && (
            <button
              type="button"
              onClick={() => {
                setDeviceId('');
                setStatus('');
                setSource('');
                setRange('all');
                setHasMedia(false);
                setSearch('');
              }}
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline ml-1 cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>
      </Card>

      {/* Delivery Feed */}
      {!messages.length ? (
        <Card>
          <EmptyState
            icon={ScrollText}
            title="No messages found"
            description="Adjust your filters or send a test message to track real-time delivery & read receipts."
          />
        </Card>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {messages.map((m) => {
              const contact = formatContactDisplay(m.recipient);
              const isInbound = m.direction === 'inbound';
              const contactLabel = m.recipientName || `${contact.flag} ${contact.display}`;
              return (
                <Card
                  key={m.id}
                  onClick={() => setSelectedMessage(m)}
                  className="p-4 space-y-2.5 cursor-pointer hover:border-emerald-500/50 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold min-w-0">
                      <Badge
                        tone={isInbound ? 'blue' : 'green'}
                        label={isInbound ? 'IN' : 'OUT'}
                      />
                      <span className="text-slate-800 dark:text-zinc-200 truncate">
                        {isInbound ? contactLabel : m.deviceName || 'Device'}
                      </span>
                      <ArrowRight size={11} className="text-slate-400 shrink-0" />
                      <span className="text-slate-800 dark:text-zinc-200 truncate">
                        {isInbound ? m.deviceName || 'Device' : contactLabel}
                      </span>
                    </div>
                    <Badge status={m.status} />
                  </div>

                  <p className="text-xs text-slate-700 dark:text-zinc-300 line-clamp-2">
                    {m.body || (m.mediaType !== 'none' ? '' : '—')}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <MediaPill mediaType={m.mediaType} fileName={m.mediaOriginalName} />
                      <span>{formatRelativeTime(m.createdAt)}</span>
                    </div>
                    {!isInbound && <DeliveryTicks status={m.status} showLabel />}
                  </div>
                </Card>
              );
            })}
          </div>

          {/* Desktop Delivery Table */}
          <Card className="hidden md:block overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Flow (From → To)</th>
                    <th className="py-3 px-4">Message & Attachment</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Delivery Status</th>
                    <th className="py-3 px-4">Time</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {messages.map((m) => {
                    const contact = formatContactDisplay(m.recipient);
                    const isInbound = m.direction === 'inbound';

                    const contactBlock = (
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-zinc-100 truncate">
                          {m.recipientName || (
                            <span className="font-mono">
                              {contact.isLid ? contact.display : `${contact.flag} ${contact.display}`}
                            </span>
                          )}
                        </div>
                        {m.recipientName && (
                          <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 flex items-center gap-1 truncate">
                            {contact.isLid ? (
                              <>
                                <Lock size={10} /> {contact.display}
                              </>
                            ) : (
                              <>
                                {contact.flag} {contact.display}
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );

                    const deviceBlock = (
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-zinc-200 truncate">
                          {m.deviceName || 'Device'}
                        </div>
                        <div className="text-[10px] text-slate-400">Your WhatsApp</div>
                      </div>
                    );

                    return (
                      <tr
                        key={m.id}
                        onClick={() => setSelectedMessage(m)}
                        className="group hover:bg-slate-50/90 dark:hover:bg-zinc-800/40 cursor-pointer transition-colors"
                      >
                        {/* Crystal-clear From -> To column */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5 min-w-[260px] max-w-[360px]">
                            <Badge
                              tone={isInbound ? 'blue' : 'green'}
                              label={isInbound ? 'IN' : 'OUT'}
                              className="shrink-0"
                            />
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <div className="min-w-0 max-w-[155px]">
                                {isInbound ? contactBlock : deviceBlock}
                              </div>
                              <ArrowRight size={13} className="text-slate-400 shrink-0" />
                              <div className="min-w-0 max-w-[165px]">
                                {isInbound ? deviceBlock : contactBlock}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Message + Attachment */}
                        <td className="py-3.5 px-4 max-w-md">
                          {m.body && (
                            <div className="text-slate-800 dark:text-zinc-200 line-clamp-1">
                              {m.body}
                            </div>
                          )}
                          <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <MediaPill mediaType={m.mediaType} fileName={m.mediaOriginalName} />
                            {!m.body && m.mediaType === 'none' && (
                              <span className="text-slate-400">—</span>
                            )}
                          </div>
                          {m.errorMessage && (
                            <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 line-clamp-1">
                              {m.errorMessage}
                            </div>
                          )}
                        </td>

                        {/* Source / Campaign */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {m.campaignName ? (
                            <Badge tone="purple" label={`Bulk: ${m.campaignName}`} />
                          ) : (
                            <Badge
                              tone={m.direction === 'inbound' ? 'blue' : 'gray'}
                              label={m.source}
                            />
                          )}
                        </td>

                        {/* Status with real ticks */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {isInbound ? (
                            <Badge status="received" dot />
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <DeliveryTicks status={m.status} showLabel />
                            </div>
                          )}
                        </td>

                        {/* Time */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-slate-500 dark:text-zinc-400">
                          {formatRelativeTime(m.createdAt)}
                        </td>

                        {/* Actions */}
                        <td className="py-3.5 px-4 whitespace-nowrap text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => handleCopyPhone(e, m.recipient)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-200/70 dark:hover:bg-zinc-700 cursor-pointer"
                              title="Copy contact"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenInbox?.(m.deviceId, m.recipient, m.recipientName);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 cursor-pointer"
                              title="Open in Live Inbox"
                            >
                              <MessagesSquare size={13} />
                            </button>
                            {!isInbound && m.status === 'failed' && (
                              <button
                                type="button"
                                onClick={(e) => handleQuickRetry(e, m)}
                                className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/60 cursor-pointer"
                                title="Retry sending"
                              >
                                <RotateCcw size={13} />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Pagination */}
          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Page <strong>{page}</strong> of <strong>{totalPages}</strong> ·{' '}
              {formatNumber(total)} matching
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => {
                  const next = page - 1;
                  setPage(next);
                  loadLogs(next);
                }}
              >
                <ChevronLeft size={14} /> Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => {
                  const next = page + 1;
                  setPage(next);
                  loadLogs(next);
                }}
              >
                Next <ChevronRight size={14} />
              </Button>
            </div>
          </div>
        </>
      )}

      {/* Detail Drawer with Delivery Timeline & Media Viewer */}
      <MessageDetailDrawer
        message={selectedMessage}
        onClose={() => setSelectedMessage(null)}
        onOpenInbox={onOpenInbox}
        onSuccess={() => loadLogs(page)}
        notify={notify}
      />
    </div>
  );
}
