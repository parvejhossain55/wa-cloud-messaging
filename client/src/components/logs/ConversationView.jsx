import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Send,
  Paperclip,
  X,
  ArrowLeft,
  CheckCheck,
  AlertCircle,
  FileText,
  Download,
  RotateCcw,
  MessageSquare,
  Lock,
} from 'lucide-react';
import { apiRequest, getMediaUrl } from '../../lib/api.js';
import { formatContactDisplay, formatRelativeTime, getInitials } from '../../lib/format.js';
import { Card } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import EmptyState from '../ui/EmptyState.jsx';

export default function ConversationView({
  devices,
  deviceFilter,
  initialSelection,
  messageEvent,
  notify,
}) {
  const [conversations, setConversations] = useState([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(initialSelection || null);
  const [thread, setThread] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replyFile, setReplyFile] = useState(null);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);

  async function loadConversations(term = search) {
    try {
      const qs = new URLSearchParams();
      if (deviceFilter) qs.set('deviceId', deviceFilter);
      if (term.trim()) qs.set('search', term.trim());
      const data = await apiRequest(`/api/messages/conversations?${qs.toString()}`);
      const list = data.conversations || [];
      setConversations(list);

      if (!selected && list.length > 0 && window.innerWidth >= 768) {
        setSelected({
          deviceId: list[0].deviceId,
          deviceName: list[0].deviceName,
          recipient: list[0].recipient,
          recipientName: list[0].recipientName,
        });
      }
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  async function loadThread(target) {
    if (!target?.deviceId || !target?.recipient) return;
    setLoadingThread(true);
    try {
      const qs = new URLSearchParams({
        deviceId: target.deviceId,
        recipient: target.recipient,
        limit: '100',
      });
      const data = await apiRequest(`/api/messages/thread?${qs.toString()}`);
      setThread(data.messages || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoadingThread(false);
    }
  }

  useEffect(() => {
    if (initialSelection) {
      setSelected(initialSelection);
    }
  }, [initialSelection]);

  useEffect(() => {
    const t = setTimeout(() => loadConversations(search), 250);
    return () => clearTimeout(t);
  }, [search, deviceFilter]);

  useEffect(() => {
    if (selected) {
      loadThread(selected);
    }
  }, [selected?.deviceId, selected?.recipient]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thread.length]);

  // Real-time SSE updates for conversations & open thread
  useEffect(() => {
    if (!messageEvent?.id) return;
    loadConversations(search);

    if (
      selected &&
      messageEvent.deviceId === selected.deviceId &&
      messageEvent.recipient === selected.recipient
    ) {
      setThread((prev) => {
        const idx = prev.findIndex((m) => m.id === messageEvent.id);
        if (idx !== -1) {
          const copy = [...prev];
          copy[idx] = { ...copy[idx], ...messageEvent };
          return copy;
        }
        return [...prev, messageEvent];
      });
    }
  }, [messageEvent]);

  async function handleSendReply(e) {
    e.preventDefault();
    if (!selected) return;
    if (!replyText.trim() && !replyFile) return;

    setSending(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', selected.deviceId);
      fd.append('to', selected.recipient);
      if (selected.recipientName) fd.append('recipientName', selected.recipientName);
      fd.append('message', replyText.trim());
      if (replyFile) fd.append('media', replyFile);

      await apiRequest('/api/messages/send', { method: 'POST', body: fd });
      setReplyText('');
      setReplyFile(null);
      loadThread(selected);
      loadConversations(search);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  }

  async function handleRetry(msgId) {
    try {
      await apiRequest(`/api/messages/${msgId}/retry`, { method: 'POST' });
      notify('Message resent!', 'success');
      if (selected) loadThread(selected);
    } catch (err) {
      notify(err.message, 'error');
    }
  }

  const activeDevice = selected ? devices.find((d) => d.id === selected.deviceId) : null;
  const activeContact = selected ? formatContactDisplay(selected.recipient) : null;

  return (
    <Card className="overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-230px)] min-h-[520px]">
      {/* Left: Conversations List */}
      <div
        className={`md:col-span-4 lg:col-span-4 border-r border-slate-200/80 dark:border-zinc-800 flex flex-col min-h-0 ${
          selected ? 'hidden md:flex' : 'flex'
        }`}
      >
        <div className="p-3 border-b border-slate-200/80 dark:border-zinc-800">
          <div className="relative">
            <Search
              size={14}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search contacts or messages..."
              className="w-full h-9 pl-8 pr-3 rounded-xl text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-zinc-800/70">
          {!conversations.length ? (
            <EmptyState
              icon={MessageSquare}
              title="No conversations yet"
              description="Inbound and outbound messages grouped by contact will appear here."
            />
          ) : (
            conversations.map((c) => {
              const info = formatContactDisplay(c.recipient);
              const isSelected =
                selected?.deviceId === c.deviceId && selected?.recipient === c.recipient;

              return (
                <button
                  key={`${c.deviceId}:${c.recipient}`}
                  type="button"
                  onClick={() =>
                    setSelected({
                      deviceId: c.deviceId,
                      deviceName: c.deviceName,
                      recipient: c.recipient,
                      recipientName: c.recipientName,
                    })
                  }
                  className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50/80 dark:bg-emerald-500/10'
                      : 'hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                  }`}
                >
                  <div className="h-10 w-10 rounded-full bg-slate-900 dark:bg-zinc-800 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {getInitials(c.recipientName || info.display)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                        {c.recipientName || (
                          <span className="font-mono">
                            {info.flag} {info.display}
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(c.lastCreatedAt)}
                      </span>
                    </div>

                    {c.recipientName && (
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {info.isLid ? info.display : `${info.flag} ${info.display}`}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 mt-1">
                      <p className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                        {c.lastDirection === 'outbound' ? 'You: ' : ''}
                        {c.lastBody || (c.lastMediaType !== 'none' ? `[${c.lastMediaType}]` : '—')}
                      </p>
                      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400 shrink-0 tabular-nums">
                        {c.messageCount}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Active Chat Thread */}
      <div
        className={`md:col-span-8 lg:col-span-8 flex flex-col min-h-0 ${
          selected ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selected ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <EmptyState
              icon={MessageSquare}
              title="Select a conversation"
              description="Pick any contact from the left to read their full history and reply directly."
            />
          </div>
        ) : (
          <>
            {/* Chat Header */}
            <div className="px-4 py-3 border-b border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                  aria-label="Back to conversations"
                >
                  <ArrowLeft size={18} />
                </button>
                <div className="h-9 w-9 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {getInitials(selected.recipientName || activeContact?.display)}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {selected.recipientName || activeContact?.display}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 truncate">
                    {activeContact?.isLid ? (
                      <>
                        <Lock size={10} /> {activeContact.display}
                      </>
                    ) : (
                      <>
                        {activeContact?.flag} {activeContact?.display}
                      </>
                    )}
                    <span>·</span>
                    <span className="font-sans">
                      {selected.deviceName || activeDevice?.name || 'Device'}
                    </span>
                  </div>
                </div>
              </div>

              {activeDevice && (
                <Badge
                  status={activeDevice.status}
                  dot
                  pulse={activeDevice.status === 'connected'}
                />
              )}
            </div>

            {/* Messages Canvas */}
            <div className="flex-1 overflow-y-auto wa-wallpaper p-4 space-y-2.5">
              {loadingThread && !thread.length ? (
                <div className="text-center py-10 text-xs text-slate-500">
                  Loading conversation...
                </div>
              ) : (
                thread.map((m) => {
                  const isOutbound = m.direction === 'outbound';
                  const hasMedia = m.mediaType !== 'none' && m.mediaKey;

                  return (
                    <div
                      key={m.id}
                      className={`flex ${isOutbound ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[85%] sm:max-w-[72%] rounded-2xl shadow-xs overflow-hidden ${
                          isOutbound
                            ? 'rounded-tr-sm bg-[#d9fdd3] dark:bg-emerald-900/90 text-slate-900 dark:text-zinc-100'
                            : 'rounded-tl-sm bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 border border-slate-200/60 dark:border-zinc-800'
                        }`}
                      >
                        {hasMedia && m.mediaType === 'image' && (
                          <a
                            href={getMediaUrl(m.id, false)}
                            target="_blank"
                            rel="noreferrer"
                            className="block p-1.5 pb-0"
                          >
                            <img
                              src={getMediaUrl(m.id, false)}
                              alt={m.mediaOriginalName || 'Image'}
                              className="w-full max-h-60 object-cover rounded-xl"
                            />
                          </a>
                        )}

                        {hasMedia && m.mediaType === 'document' && (
                          <div className="m-1.5 mb-0 p-2.5 rounded-xl bg-black/5 dark:bg-black/25 flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <FileText size={16} className="text-rose-500 shrink-0" />
                              <span className="text-xs font-medium truncate">
                                {m.mediaOriginalName || 'Document'}
                              </span>
                            </div>
                            <a
                              href={getMediaUrl(m.id, true)}
                              download
                              className="p-1 rounded hover:bg-black/10"
                              title="Download"
                            >
                              <Download size={14} />
                            </a>
                          </div>
                        )}

                        <div className="px-3.5 py-2">
                          {m.body && (
                            <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                              {m.body}
                            </p>
                          )}

                          {m.errorMessage && (
                            <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-lg px-2 py-1">
                              <span className="flex items-center gap-1 truncate">
                                <AlertCircle size={12} className="shrink-0" /> {m.errorMessage}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRetry(m.id)}
                                className="inline-flex items-center gap-1 font-semibold underline shrink-0 cursor-pointer"
                              >
                                <RotateCcw size={11} /> Retry
                              </button>
                            </div>
                          )}

                          <div className="flex items-center justify-end gap-1.5 mt-1 text-[10px] opacity-70">
                            <span>
                              {new Date(m.createdAt).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            {isOutbound && m.status === 'sent' && (
                              <CheckCheck size={13} className="text-sky-500 dark:text-sky-400" />
                            )}
                            {isOutbound && m.status === 'failed' && (
                              <AlertCircle size={12} className="text-rose-500" />
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={bottomRef} />
            </div>

            {/* Reply Composer */}
            <form
              onSubmit={handleSendReply}
              className="p-3 border-t border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 shrink-0 space-y-2"
            >
              {replyFile && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-800 dark:text-emerald-200">
                  <span className="truncate flex items-center gap-1.5">
                    <Paperclip size={13} /> {replyFile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyFile(null)}
                    className="cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <label
                  className="h-10 w-10 rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-500 hover:text-slate-800 dark:hover:text-zinc-200 flex items-center justify-center shrink-0 cursor-pointer"
                  title="Attach image or PDF"
                >
                  <Paperclip size={16} />
                  <input
                    type="file"
                    hidden
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.csv,.zip"
                    onChange={(e) => setReplyFile(e.target.files?.[0] || null)}
                  />
                </label>

                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Type a reply..."
                  className="flex-1 h-10 px-3.5 rounded-xl text-sm bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                />

                <Button
                  type="submit"
                  size="icon"
                  disabled={sending || (!replyText.trim() && !replyFile)}
                >
                  <Send size={15} />
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </Card>
  );
}
