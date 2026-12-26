import React, { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Send,
  RotateCcw,
  Download,
  ArrowRight,
  AlertCircle,
  Lock,
  MessagesSquare,
  Check,
  Clock,
} from 'lucide-react';
import { apiRequest, getMediaUrl } from '../../lib/api.js';
import { formatContactDisplay, getInitials } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import WhatsAppText from '../ui/WhatsAppText.jsx';
import MediaAttachment from './MediaAttachment.jsx';

export default function MessageDetailDrawer({
  message,
  onClose,
  onOpenInbox,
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
  const isInbound = message.direction === 'inbound';
  const hasMedia = message.mediaType && message.mediaType !== 'none' && message.mediaKey;
  const fromLabel = isInbound
    ? message.recipientName || `${contact.flag} ${contact.display}`
    : message.deviceName || 'WhatsApp Device';
  const toLabel = isInbound
    ? message.deviceName || 'WhatsApp Device'
    : message.recipientName || `${contact.flag} ${contact.display}`;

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

  // Delivery Lifecycle Timeline Steps
  const timelineSteps = isInbound
    ? [
        {
          label: 'Received from WhatsApp',
          time: message.createdAt,
          done: true,
          tone: 'blue',
        },
      ]
    : [
        {
          label: 'Queued / Created',
          time: message.createdAt,
          done: true,
          tone: 'green',
        },
        message.status === 'failed'
          ? {
              label: 'Delivery Failed',
              time: message.createdAt,
              done: true,
              tone: 'red',
              note: message.errorMessage,
            }
          : {
              label: 'Sent to WhatsApp Server',
              time: message.sentAt,
              done: ['sent', 'delivered', 'read'].includes(message.status),
              tone: 'green',
            },
        ...(message.status !== 'failed'
          ? [
              {
                label: 'Delivered to Recipient Phone',
                time: message.deliveredAt,
                done: ['delivered', 'read'].includes(message.status),
                tone: 'green',
              },
              {
                label: 'Read by Recipient',
                time: message.readAt,
                done: message.status === 'read',
                tone: 'blue',
              },
            ]
          : []),
      ];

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
                  onClick={() => copy(message.recipient, 'Contact')}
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
          {/* Compact Status + Route Banner */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge
                  tone={isInbound ? 'blue' : 'green'}
                  label={isInbound ? 'Inbound' : 'Outbound'}
                />
                <Badge status={message.status} dot />
                <Badge
                  tone="gray"
                  label={message.campaignName ? `Campaign: ${message.campaignName}` : message.source}
                />
              </div>
              {onOpenInbox && (
                <Button
                  variant="secondary"
                  size="xs"
                  onClick={() => {
                    onOpenInbox(message.deviceId, message.recipient, message.recipientName);
                    onClose();
                  }}
                >
                  <MessagesSquare size={12} /> Open Chat
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 font-medium truncate">
                {fromLabel}
              </span>
              <ArrowRight size={14} className="text-emerald-500 shrink-0" />
              <span className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 text-slate-800 dark:text-zinc-200 font-medium truncate">
                {toLabel}
              </span>
            </div>
          </div>

          {/* Content + Media */}
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 overflow-hidden bg-slate-50/70 dark:bg-zinc-950/70 p-3.5 space-y-3">
            {message.mediaType && message.mediaType !== 'none' && (
              <MediaAttachment message={message} />
            )}

            {message.body && (
              <p className="text-sm text-slate-800 dark:text-zinc-200 whitespace-pre-wrap break-words leading-relaxed">
                <WhatsAppText text={message.body} />
              </p>
            )}

            {hasMedia && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-zinc-800 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 truncate">
                  {message.mediaOriginalName || message.mediaType}
                </span>
                <a href={getMediaUrl(message.id, true)} download>
                  <Button variant="secondary" size="xs">
                    <Download size={12} /> Download
                  </Button>
                </a>
              </div>
            )}
          </div>

          {/* Delivery Lifecycle Timeline */}
          <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-zinc-800 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Delivery Timeline
              </div>
              {message.createdAt && (
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {new Date(message.createdAt).toLocaleDateString()}
                </span>
              )}
            </div>

            <div>
              {timelineSteps.map((step, i) => {
                const isLast = i === timelineSteps.length - 1;
                const nextDone = !isLast && timelineSteps[i + 1]?.done;
                const timeText =
                  step.done && step.time
                    ? new Date(step.time).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })
                    : 'Waiting...';

                return (
                  <div key={step.label} className="flex items-stretch gap-3">
                    <div className="flex flex-col items-center">
                      <span
                        className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 ${
                          !step.done
                            ? 'bg-slate-100 dark:bg-zinc-800 text-slate-400'
                            : step.tone === 'red'
                            ? 'bg-rose-500/15 text-rose-500'
                            : step.tone === 'blue'
                            ? 'bg-sky-500/15 text-sky-500'
                            : 'bg-emerald-500/15 text-emerald-500'
                        }`}
                      >
                        {step.tone === 'red' ? (
                          <AlertCircle size={12} />
                        ) : step.done ? (
                          <Check size={12} strokeWidth={2.5} />
                        ) : (
                          <Clock size={11} />
                        )}
                      </span>
                      {!isLast && (
                        <span
                          className={`w-px flex-1 min-h-[20px] ${
                            nextDone
                              ? step.tone === 'blue'
                                ? 'bg-sky-500/40'
                                : 'bg-emerald-500/40'
                              : 'bg-slate-200 dark:bg-zinc-800'
                          }`}
                        />
                      )}
                    </div>

                    <div className={`min-w-0 flex-1 ${isLast ? '' : 'pb-4'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-xs font-semibold truncate ${
                            step.done
                              ? 'text-slate-900 dark:text-zinc-100'
                              : 'text-slate-400 dark:text-zinc-500'
                          }`}
                        >
                          {step.label}
                        </span>
                        <span
                          title={step.done && step.time ? new Date(step.time).toLocaleString() : undefined}
                          className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-zinc-400 shrink-0"
                        >
                          {timeText}
                        </span>
                      </div>
                      {step.note && (
                        <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                          {step.note}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {message.status === 'failed' && !isInbound && (
              <Button size="xs" variant="danger" onClick={handleRetry} disabled={retrying}>
                <RotateCcw size={12} /> {retrying ? 'Retrying...' : 'Retry Sending'}
              </Button>
            )}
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
