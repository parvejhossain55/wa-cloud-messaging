import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Send,
  RotateCcw,
  Download,
  ExternalLink,
  FileText,
  ArrowUpRight,
  ArrowDownLeft,
  AlertCircle,
  Lock,
  MessageSquare,
} from 'lucide-react';
import { apiRequest, getMediaUrl } from '../../lib/api.js';
import { formatContactDisplay, getInitials } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';

export default function MessageDetailDrawer({
  message,
  onClose,
  onOpenChat,
  onSuccess,
  notify,
}) {
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    setReplyText('');
  }, [message?.id]);

  useEffect(() => {
    if (!message) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message, onClose]);

  if (!message) return null;

  const contact = formatContactDisplay(message.recipient);
  const hasMedia = message.mediaType && message.mediaType !== 'none' && message.mediaKey;
  const mediaPreviewUrl = hasMedia ? getMediaUrl(message.id, false) : null;
  const mediaDownloadUrl = hasMedia ? getMediaUrl(message.id, true) : null;

  function copy(text, label) {
    navigator.clipboard.writeText(text);
    notify(`${label} copied.`, 'success');
  }

  async function handleRetry() {
    setRetrying(true);
    try {
      await apiRequest(`/api/messages/${message.id}/retry`, { method: 'POST' });
      notify('Message retried and sent!', 'success');
      onSuccess?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setRetrying(false);
    }
  }

  async function handleQuickReply(e) {
    e.preventDefault();
    if (!replyText.trim()) return;
    setSendingReply(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', message.deviceId);
      fd.append('to', message.recipient);
      if (message.recipientName) fd.append('recipientName', message.recipientName);
      fd.append('message', replyText.trim());

      await apiRequest('/api/messages/send', { method: 'POST', body: fd });
      setReplyText('');
      notify('Reply sent!', 'success');
      onSuccess?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSendingReply(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/60 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white dark:bg-zinc-900 border-l border-slate-200 dark:border-zinc-800 h-full shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold text-xs flex items-center justify-center shrink-0">
              {getInitials(message.recipientName || contact.display)}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {message.recipientName || contact.display}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                {contact.isLid ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono">
                    <Lock size={11} /> {contact.display}
                  </span>
                ) : (
                  <span className="font-mono">
                    {contact.flag} {contact.display}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => copy(message.recipient, 'Contact ID')}
                  className="p-0.5 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                  title="Copy"
                >
                  <Copy size={12} />
                </button>
              </div>
            </div>
          </div>

          <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close details">
            <X size={16} />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Status Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                tone={message.direction === 'inbound' ? 'blue' : 'green'}
                label={message.direction === 'inbound' ? 'Inbound' : 'Outbound'}
              />
              <Badge status={message.status} dot />
              <Badge tone="gray" label={message.source} />
            </div>
            {onOpenChat && (
              <Button
                variant="secondary"
                size="xs"
                onClick={() => {
                  onOpenChat(message.deviceId, message.recipient);
                  onClose();
                }}
              >
                <MessageSquare size={12} /> Open Thread
              </Button>
            )}
          </div>

          {/* Message Content + Media Preview */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden bg-slate-50/70 dark:bg-zinc-950/70">
            {hasMedia && message.mediaType === 'image' && (
              <div className="relative bg-black/5 dark:bg-black/40 border-b border-slate-200 dark:border-zinc-800">
                <a
                  href={mediaPreviewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block group relative"
                >
                  <img
                    src={mediaPreviewUrl}
                    alt={message.mediaOriginalName || 'WhatsApp image'}
                    className="w-full max-h-72 object-contain mx-auto"
                  />
                  <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-900/80 text-white text-[11px] font-medium opacity-90 group-hover:opacity-100">
                    <ExternalLink size={11} /> Full Size
                  </span>
                </a>
              </div>
            )}

            {hasMedia && message.mediaType === 'document' && (
              <div className="p-3.5 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-3 bg-white dark:bg-zinc-900/80">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-9 w-9 rounded-xl bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <FileText size={18} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {message.mediaOriginalName || 'Document Attachment'}
                    </div>
                    <div className="text-[11px] text-slate-500">Stored in S3 / MinIO</div>
                  </div>
                </div>
                <a href={mediaDownloadUrl} download>
                  <Button variant="secondary" size="xs">
                    <Download size={12} /> Download
                  </Button>
                </a>
              </div>
            )}

            <div className="p-4">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1.5">
                {message.direction === 'inbound' ? (
                  <ArrowDownLeft size={12} className="text-sky-500" />
                ) : (
                  <ArrowUpRight size={12} className="text-emerald-500" />
                )}
                Message Text
              </div>
              <p className="text-sm text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                {message.body || <span className="italic text-slate-400">(No text caption)</span>}
              </p>

              {hasMedia && message.mediaType === 'image' && (
                <div className="mt-3 pt-3 border-t border-slate-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-500 truncate">
                    {message.mediaOriginalName || 'Image attachment'}
                  </span>
                  <a href={mediaDownloadUrl} download>
                    <Button variant="secondary" size="xs">
                      <Download size={12} /> Download
                    </Button>
                  </a>
                </div>
              )}
            </div>
          </div>

          {/* Error & Retry */}
          {message.errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>{message.errorMessage}</span>
              </div>
              {message.direction === 'outbound' && (
                <Button size="xs" variant="danger" onClick={handleRetry} disabled={retrying}>
                  <RotateCcw size={12} /> {retrying ? 'Retrying...' : 'Retry Sending'}
                </Button>
              )}
            </div>
          )}

          {/* Metadata */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800/80 text-xs">
            {[
              { label: 'Device', value: message.deviceName || message.deviceId },
              { label: 'Created At', value: new Date(message.createdAt).toLocaleString() },
              {
                label: 'Sent / Received At',
                value: message.sentAt ? new Date(message.sentAt).toLocaleString() : '—',
              },
              { label: 'WhatsApp ID', value: message.waMessageId || '—', mono: true },
              { label: 'Log Record ID', value: `#${message.id}`, mono: true },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-4 px-3.5 py-2.5">
                <span className="text-slate-500 dark:text-zinc-400 shrink-0">{row.label}</span>
                <span
                  className={`text-slate-900 dark:text-zinc-100 truncate text-right ${
                    row.mono ? 'font-mono text-[11px]' : 'font-medium'
                  }`}
                >
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Inline Quick Reply Footer */}
        <form
          onSubmit={handleQuickReply}
          className="p-4 border-t border-slate-200/80 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/60 shrink-0"
        >
          <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-2">
            Quick Reply via {message.deviceName || 'Device'}
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Message ${message.recipientName || contact.display}...`}
              className="flex-1 h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
            />
            <Button type="submit" size="icon" disabled={sendingReply || !replyText.trim()}>
              <Send size={15} />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
