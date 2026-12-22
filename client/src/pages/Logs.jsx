import React, { useEffect, useState } from 'react';
import {
  Search,
  ArrowUpRight,
  ArrowDownLeft,
  Paperclip,
  ScrollText,
  ChevronLeft,
  ChevronRight,
  Download,
  Table2,
  MessagesSquare,
  RotateCcw,
  Copy,
  Image as ImageIcon,
  Lock,
} from 'lucide-react';
import { apiRequest, getExportCsvUrl } from '../lib/api.js';
import { formatContactDisplay, formatNumber, formatRelativeTime } from '../lib/format.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import MessageDetailDrawer from '../components/logs/MessageDetailDrawer.jsx';
import ConversationView from '../components/logs/ConversationView.jsx';

export default function Logs({ devices, messageEvent, notify }) {
  const [viewMode, setViewMode] = useState('table');
  const [messages, setMessages] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [direction, setDirection] = useState('');
  const [deviceId, setDeviceId] = useState('');
  const [status, setStatus] = useState('');
  const [source, setSource] = useState('');
  const [range, setRange] = useState('all');
  const [hasMedia, setHasMedia] = useState(false);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [selectedMessage, setSelectedMessage] = useState(null);
  const [chatTarget, setChatTarget] = useState(null);

  // Instant debounced search (no button click required)
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  async function loadLogs(targetPage = page) {
    try {
      const qs = new URLSearchParams({ page: String(targetPage), limit: '25' });
      if (direction) qs.set('direction', direction);
      if (deviceId) qs.set('deviceId', deviceId);
      if (status) qs.set('status', status);
      if (source) qs.set('source', source);
      if (range && range !== 'all') qs.set('range', range);
      if (hasMedia) qs.set('hasMedia', 'true');
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const data = await apiRequest(`/api/messages?${qs.toString()}`);
      setMessages(data.messages || []);
      setTotal(data.total || 0);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  useEffect(() => {
    if (viewMode !== 'table') return;
    setPage(1);
    loadLogs(1);
  }, [viewMode, direction, deviceId, status, source, range, hasMedia, debouncedSearch]);

  // Real-time SSE auto-updates for Table View & Open Drawer
  useEffect(() => {
    if (!messageEvent?.id) return;

    setSelectedMessage((cur) =>
      cur && cur.id === messageEvent.id ? { ...cur, ...messageEvent } : cur,
    );

    if (viewMode === 'table' && page === 1) {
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

  function handleOpenThread(targetDeviceId, recipient) {
    const dev = devices.find((d) => d.id === targetDeviceId);
    setChatTarget({
      deviceId: targetDeviceId,
      deviceName: dev?.name || null,
      recipient,
    });
    setViewMode('chat');
  }

  const exportUrl = getExportCsvUrl({
    direction,
    deviceId,
    status,
    source,
    range: range !== 'all' ? range : '',
    hasMedia: hasMedia ? 'true' : '',
    search: debouncedSearch,
  });

  const totalPages = Math.max(1, Math.ceil(total / 25));

  const selectClass =
    'h-9 px-3 rounded-xl text-xs font-medium bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  const chipClass = (active) =>
    `px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer whitespace-nowrap ${
      active
        ? 'bg-emerald-50 border-emerald-500 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500 dark:text-emerald-300'
        : 'bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400 hover:border-slate-300 dark:hover:border-zinc-700'
    }`;

  return (
    <div className="space-y-5">
      {/* Header + View Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              Message Logs
            </h2>
            <Badge tone="green" label="Auto-Sync" dot pulse />
            {viewMode === 'table' && (
              <Badge tone="gray" label={`${formatNumber(total)} records`} />
            )}
          </div>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Click any message to preview media or reply, or switch to Chat View for full threads.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Table / Chat View Toggle */}
          <div className="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <Table2 size={13} /> Table View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('chat')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'chat'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              <MessagesSquare size={13} /> Chat View
            </button>
          </div>

          {viewMode === 'table' && (
            <a href={exportUrl} download>
              <Button variant="secondary" size="sm">
                <Download size={14} /> Export CSV
              </Button>
            </a>
          )}
        </div>
      </div>

      {viewMode === 'chat' ? (
        <ConversationView
          devices={devices}
          deviceFilter={deviceId}
          initialSelection={chatTarget}
          messageEvent={messageEvent}
          notify={notify}
        />
      ) : (
        <>
          {/* Smart Filter Toolbar */}
          <Card className="p-4 space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3">
              {/* Direction Tabs */}
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800 self-start">
                {[
                  { id: '', label: 'All' },
                  { id: 'outbound', label: 'Outbound' },
                  { id: 'inbound', label: 'Inbound' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDirection(t.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                      direction === t.id
                        ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-zinc-400'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Instant Search + Selects */}
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    placeholder="Type to search phone, name, text, or file..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <select
                  className={selectClass}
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
                  className={selectClass}
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="">All Sources</option>
                  <option value="single">Single</option>
                  <option value="bulk">Bulk</option>
                  <option value="api">REST API</option>
                  <option value="auto_reply">Auto-Reply</option>
                  <option value="incoming">Incoming</option>
                </select>
              </div>
            </div>

            {/* Quick Filter Chips */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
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
                onClick={() => setStatus((s) => (s === 'failed' ? '' : 'failed'))}
                className={chipClass(status === 'failed')}
              >
                Failed Only
              </button>

              <button
                type="button"
                onClick={() => setHasMedia((v) => !v)}
                className={chipClass(hasMedia)}
              >
                Has Media
              </button>

              {(direction || deviceId || status || source || range !== 'all' || hasMedia || search) && (
                <button
                  type="button"
                  onClick={() => {
                    setDirection('');
                    setDeviceId('');
                    setStatus('');
                    setSource('');
                    setRange('all');
                    setHasMedia(false);
                    setSearch('');
                  }}
                  className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline ml-1 cursor-pointer"
                >
                  Clear filters
                </button>
              )}
            </div>
          </Card>

          {/* Results */}
          {!messages.length ? (
            <Card>
              <EmptyState
                icon={ScrollText}
                title="No messages match these filters"
                description="Try clearing filters or send a message to see live activity."
              />
            </Card>
          ) : (
            <>
              {/* Mobile Card List */}
              <div className="md:hidden space-y-3">
                {messages.map((m) => {
                  const contact = formatContactDisplay(m.recipient);
                  return (
                    <Card
                      key={m.id}
                      onClick={() => setSelectedMessage(m)}
                      className="p-4 space-y-2.5 cursor-pointer hover:border-emerald-500/50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 ${
                              m.direction === 'inbound'
                                ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400'
                                : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                            }`}
                          >
                            {m.direction === 'inbound' ? (
                              <ArrowDownLeft size={15} />
                            ) : (
                              <ArrowUpRight size={15} />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                              {m.recipientName || `${contact.flag} ${contact.display}`}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 truncate">
                              {m.recipientName
                                ? `${contact.flag} ${contact.display}`
                                : m.deviceName || 'Device'}{' '}
                              · {formatRelativeTime(m.createdAt)}
                            </div>
                          </div>
                        </div>
                        <Badge status={m.status} />
                      </div>

                      <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed line-clamp-2">
                        {m.body || '—'}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <Badge tone="gray" label={m.source} />
                        {m.mediaType !== 'none' && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                            {m.mediaType === 'image' ? <ImageIcon size={12} /> : <Paperclip size={12} />}
                            {m.mediaOriginalName || m.mediaType}
                          </span>
                        )}
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Desktop Table */}
              <Card className="hidden md:block overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-950/50 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4">Contact</th>
                        <th className="py-3 px-4">Device</th>
                        <th className="py-3 px-4">Message</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                      {messages.map((m) => {
                        const contact = formatContactDisplay(m.recipient);
                        return (
                          <tr
                            key={m.id}
                            onClick={() => setSelectedMessage(m)}
                            className="group hover:bg-slate-50/90 dark:hover:bg-zinc-800/40 cursor-pointer transition-colors"
                          >
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`h-7 w-7 rounded-lg flex items-center justify-center shrink-0 ${
                                    m.direction === 'inbound'
                                      ? 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400'
                                      : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                                  }`}
                                >
                                  {m.direction === 'inbound' ? (
                                    <ArrowDownLeft size={14} />
                                  ) : (
                                    <ArrowUpRight size={14} />
                                  )}
                                </span>
                                <div>
                                  <div className="font-medium text-slate-700 dark:text-zinc-200">
                                    {formatRelativeTime(m.createdAt)}
                                  </div>
                                  <div className="text-[10px] text-slate-400 capitalize">
                                    {m.source.replace('_', ' ')}
                                  </div>
                                </div>
                              </div>
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              {m.recipientName ? (
                                <>
                                  <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                    {m.recipientName}
                                  </div>
                                  <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 flex items-center gap-1">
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
                                </>
                              ) : (
                                <div className="font-mono font-medium text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                  {contact.isLid ? (
                                    <>
                                      <Lock size={11} className="text-slate-400" /> {contact.display}
                                    </>
                                  ) : (
                                    <>
                                      <span>{contact.flag}</span>
                                      <span>{contact.display}</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-4 font-medium text-slate-700 dark:text-zinc-300 whitespace-nowrap">
                              {m.deviceName || '—'}
                            </td>

                            <td className="py-3.5 px-4 max-w-md">
                              <div className="text-slate-800 dark:text-zinc-200 line-clamp-1">
                                {m.body || '—'}
                              </div>
                              {m.mediaType !== 'none' && (
                                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium mt-0.5">
                                  {m.mediaType === 'image' ? (
                                    <ImageIcon size={11} />
                                  ) : (
                                    <Paperclip size={11} />
                                  )}
                                  {m.mediaOriginalName || m.mediaType}
                                </span>
                              )}
                              {m.errorMessage && (
                                <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5 line-clamp-1">
                                  {m.errorMessage}
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <Badge status={m.status} dot />
                            </td>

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
                                    handleOpenThread(m.deviceId, m.recipient);
                                  }}
                                  className="p-1.5 rounded-lg text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 cursor-pointer"
                                  title="Open chat thread & reply"
                                >
                                  <MessagesSquare size={13} />
                                </button>
                                {m.direction === 'outbound' && m.status === 'failed' && (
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
                  Page <strong>{page}</strong> of <strong>{totalPages}</strong>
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
        </>
      )}

      {/* Message Detail Drawer (Media preview + Quick reply + Retry) */}
      <MessageDetailDrawer
        message={selectedMessage}
        onClose={() => setSelectedMessage(null)}
        onOpenChat={handleOpenThread}
        onSuccess={() => loadLogs(page)}
        notify={notify}
      />
    </div>
  );
}
