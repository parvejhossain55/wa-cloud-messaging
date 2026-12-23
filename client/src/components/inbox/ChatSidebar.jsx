import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  X,
  MessageSquarePlus,
  User,
  Image as ImageIcon,
  FileText,
  Mic,
  Video,
  Sparkles,
  Smartphone,
  ChevronDown,
  Check,
  RotateCcw,
} from 'lucide-react';
import { formatContactDisplay, getInitials } from '../../lib/format.js';
import Button from '../ui/Button.jsx';
import DeliveryTicks from '../logs/DeliveryTicks.jsx';
import {
  formatWhatsAppListTime,
  getAvatarPalette,
  parseMessageWithQuote,
} from './inboxUtils.js';

function getMediaPreviewMeta(mediaType, mediaName) {
  if (mediaType === 'image') return { icon: ImageIcon, label: 'Photo' };
  if (mediaType === 'sticker') return { icon: Sparkles, label: 'Sticker' };
  if (mediaType === 'audio') return { icon: Mic, label: 'Voice message' };
  if (mediaType === 'video') return { icon: Video, label: 'Video' };
  if (mediaType === 'document') return { icon: FileText, label: mediaName || 'Document' };
  return null;
}

export default function ChatSidebar({
  devices,
  deviceFilter,
  onDeviceFilterChange,
  conversations,
  isUnreadFn,
  search,
  onSearchChange,
  selected,
  onSelectConversation,
  onOpenNewChat,
  onResetFilters,
  loading = false,
  className = '',
}) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef(null);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    const onDocClick = (e) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [accountMenuOpen]);

  const selectedDevice = devices.find((d) => d.id === deviceFilter) || null;
  const hasActiveFilter = Boolean(deviceFilter || search.trim());

  return (
    <aside
      className={`flex flex-col min-h-0 bg-white dark:bg-zinc-900/60 border-r border-slate-200/80 dark:border-zinc-800/90 select-none ${className}`}
    >
      {/* Top Toolbar (Aligned h-14 with Chat Header) */}
      <div className="h-14 px-3.5 border-b border-slate-200/80 dark:border-zinc-800/90 flex items-center justify-between gap-2 shrink-0">
        <div ref={accountMenuRef} className="relative min-w-0 flex-1">
          {devices.length > 0 ? (
            <>
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="w-full max-w-[235px] h-9 px-3 rounded-xl bg-slate-100/80 hover:bg-slate-200/70 dark:bg-zinc-950 dark:hover:bg-zinc-800/90 border border-slate-200/80 dark:border-zinc-800 flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-100 transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`h-2 w-2 rounded-full shrink-0 ${
                      selectedDevice
                        ? selectedDevice.status === 'connected'
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                        : 'bg-emerald-500'
                    }`}
                  />
                  <span className="truncate">
                    {selectedDevice
                      ? selectedDevice.name
                      : `All Accounts (${devices.length})`}
                  </span>
                </span>
                <ChevronDown
                  size={14}
                  className={`text-slate-400 dark:text-zinc-500 shrink-0 transition-transform ${
                    accountMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {accountMenuOpen && (
                <div className="absolute left-0 mt-1.5 w-70 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl py-1.5 z-40">
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    WhatsApp Accounts
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onDeviceFilterChange('');
                      setAccountMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                      !deviceFilter
                        ? 'bg-emerald-50/80 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                        : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Smartphone size={13} className="text-emerald-500 shrink-0" />
                      All Accounts ({devices.length})
                    </span>
                    {!deviceFilter && <Check size={14} className="text-emerald-500 shrink-0" />}
                  </button>

                  <div className="my-1 border-t border-slate-100 dark:border-zinc-800" />

                  <div className="max-h-56 overflow-y-auto wa-scrollbar">
                    {devices.map((d) => {
                      const active = deviceFilter === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            onDeviceFilterChange(d.id);
                            setAccountMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer ${
                            active
                              ? 'bg-emerald-50/80 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 font-semibold'
                              : 'text-slate-700 dark:text-zinc-200 hover:bg-slate-100/80 dark:hover:bg-zinc-800/70'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`h-2 w-2 rounded-full shrink-0 ${
                                d.status === 'connected'
                                  ? 'bg-emerald-500'
                                  : 'bg-slate-400 dark:bg-zinc-600'
                              }`}
                            />
                            <div className="min-w-0">
                              <div className="truncate">{d.name}</div>
                              {d.phone && (
                                <div className="text-[10.5px] font-mono text-slate-400 dark:text-zinc-500 truncate">
                                  +{d.phone}
                                </div>
                              )}
                            </div>
                          </div>
                          {active && <Check size={14} className="text-emerald-500 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : (
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              All Accounts (0)
            </h2>
          )}
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={onOpenNewChat}
          title="Start new WhatsApp chat"
        >
          <MessageSquarePlus size={14} />
          <span>New</span>
        </Button>
      </div>

      {/* Clean Search Bar */}
      <div className="p-3 border-b border-slate-200/70 dark:border-zinc-800/80 shrink-0">
        <div className="relative">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-zinc-500 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search name, phone, or message..."
            className="w-full h-9 pl-9 pr-8 rounded-xl text-xs bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500 transition-all"
          />
          {search && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Conversation List */}
      <div className="flex-1 overflow-y-auto wa-scrollbar p-2 space-y-1">
        {loading && !conversations.length ? (
          <div className="px-4 py-12 text-center text-xs text-slate-400 dark:text-zinc-500">
            Loading conversations...
          </div>
        ) : !conversations.length ? (
          <div className="px-5 py-12 text-center space-y-3">
            <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
              {search.trim()
                ? `No results found for "${search.trim()}".`
                : selectedDevice
                ? `No conversations on "${selectedDevice.name}" yet.`
                : 'No conversations yet.'}
            </div>

            {hasActiveFilter ? (
              <Button variant="secondary" size="xs" onClick={onResetFilters}>
                <RotateCcw size={12} /> Show all chats
              </Button>
            ) : (
              <Button variant="primary" size="xs" onClick={onOpenNewChat}>
                <MessageSquarePlus size={12} /> Start new chat
              </Button>
            )}
          </div>
        ) : (
          conversations.map((c) => {
            const key = `${c.deviceId}:${c.recipient}`;
            const unread = isUnreadFn(c);
            const info = formatContactDisplay(c.recipient);
            const mediaMeta = getMediaPreviewMeta(c.lastMediaType, c.lastMediaName);
            const isSelected =
              selected?.deviceId === c.deviceId && selected?.recipient === c.recipient;
            const displayTitle = c.recipientName || info.display;
            const cleanLastBody = c.lastBody
              ? parseMessageWithQuote({ body: c.lastBody }).body
              : '';

            return (
              <button
                key={key}
                type="button"
                onClick={() =>
                  onSelectConversation({
                    deviceId: c.deviceId,
                    deviceName: c.deviceName,
                    recipient: c.recipient,
                    recipientName: c.recipientName,
                    lastMessageId: c.lastMessageId,
                  })
                }
                className={`w-full text-left px-2.5 py-2.5 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50/90 dark:bg-emerald-500/12 ring-1 ring-inset ring-emerald-500/25'
                    : 'hover:bg-slate-100/80 dark:hover:bg-zinc-800/60'
                }`}
              >
                <div className="relative shrink-0">
                  <div
                    className={`h-11 w-11 rounded-full flex items-center justify-center text-xs font-semibold ${
                      c.recipientName
                        ? getAvatarPalette(c.recipient)
                        : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {c.recipientName ? getInitials(c.recipientName) : <User size={20} />}
                  </div>
                  {unread && (
                    <span className="absolute -top-0.5 -right-0.5 h-3 w-3 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-900" />
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className={`text-[13.5px] leading-snug truncate ${
                        unread
                          ? 'font-bold text-slate-900 dark:text-white'
                          : isSelected
                          ? 'font-semibold text-emerald-950 dark:text-emerald-100'
                          : 'font-semibold text-slate-800 dark:text-zinc-100'
                      }`}
                    >
                      {displayTitle}
                    </span>
                    <span
                      className={`text-[11px] whitespace-nowrap shrink-0 tabular-nums ${
                        unread
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-slate-400 dark:text-zinc-500'
                      }`}
                    >
                      {formatWhatsAppListTime(c.lastCreatedAt)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <div
                      className={`flex items-center gap-1 text-xs truncate ${
                        unread
                          ? 'text-slate-800 dark:text-zinc-200 font-medium'
                          : 'text-slate-500 dark:text-zinc-400'
                      }`}
                    >
                      {c.lastDirection === 'outbound' && (
                        <DeliveryTicks status={c.lastStatus} />
                      )}
                      {mediaMeta ? (
                        <span className="inline-flex items-center gap-1 truncate">
                          <mediaMeta.icon size={13} className="shrink-0 opacity-85" />
                          <span className="truncate">{cleanLastBody || mediaMeta.label}</span>
                        </span>
                      ) : (
                        <span className="truncate">{cleanLastBody || 'No messages'}</span>
                      )}
                    </div>

                    {!deviceFilter && devices.length > 1 && c.deviceName && (
                      <span
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-800/90 text-[10px] font-medium text-slate-500 dark:text-zinc-400 max-w-[92px] truncate shrink-0"
                        title={`Account: ${c.deviceName}`}
                      >
                        <Smartphone size={9} className="shrink-0" />
                        <span className="truncate">{c.deviceName}</span>
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
