import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Search,
  X,
  Lock,
  ChevronDown,
  ChevronUp,
  User,
  PanelRight,
  MessageSquarePlus,
  UploadCloud,
  MessagesSquare,
  Mail,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatContactDisplay, getInitials } from '../lib/format.js';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import ChatSidebar from '../components/inbox/ChatSidebar.jsx';
import WhatsAppBubble from '../components/inbox/WhatsAppBubble.jsx';
import ChatComposer from '../components/inbox/ChatComposer.jsx';
import MediaLightbox from '../components/inbox/MediaLightbox.jsx';
import ContactInfoDrawer from '../components/inbox/ContactInfoDrawer.jsx';
import NewChatModal from '../components/inbox/NewChatModal.jsx';
import {
  buildWhatsAppTimeline,
  getAvatarPalette,
} from '../components/inbox/inboxUtils.js';

const SEEN_STORAGE_KEY = 'wa_cloud_inbox_seen_v1';

function loadSeenMap() {
  try {
    const raw = localStorage.getItem(SEEN_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function Inbox({ devices, initialTarget, messageEvent, notify }) {
  const [deviceFilter, setDeviceFilter] = useState('');
  const [conversations, setConversations] = useState([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [seenMap, setSeenMap] = useState(loadSeenMap);
  const [manualUnread, setManualUnread] = useState({});
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(initialTarget || null);
  const [thread, setThread] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);

  // Composer & Interactive States
  const [replyText, setReplyText] = useState('');
  const [replyFile, setReplyFile] = useState(null);
  const [replyQuote, setReplyQuote] = useState(null);
  const [sending, setSending] = useState(false);
  const [draggingFile, setDraggingFile] = useState(false);

  // Header Search, Contact Info & Lightbox Modals
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchTerm, setChatSearchTerm] = useState('');
  const [activeMatchIdx, setActiveMatchIdx] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [lightboxItem, setLightboxItem] = useState(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const streamRef = useRef(null);
  const bottomRef = useRef(null);
  const bubbleRefs = useRef({});
  const selectedRef = useRef(selected);
  selectedRef.current = selected;
  const filtersRef = useRef({ search, deviceFilter });
  filtersRef.current = { search, deviceFilter };

  const markConversationSeen = useCallback((deviceId, recipient, lastMessageId) => {
    if (!deviceId || !recipient) return;
    const key = `${deviceId}:${recipient}`;
    setManualUnread((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    if (lastMessageId) {
      setSeenMap((prev) => {
        if ((prev[key] || 0) >= lastMessageId) return prev;
        const next = { ...prev, [key]: lastMessageId };
        try {
          localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota
        }
        return next;
      });
    }
  }, []);

  const isConversationUnread = useCallback(
    (c) => {
      const key = `${c.deviceId}:${c.recipient}`;
      if (manualUnread[key]) return true;
      if (
        selected?.deviceId === c.deviceId &&
        selected?.recipient === c.recipient
      ) {
        return false;
      }
      return c.lastDirection === 'inbound' && c.lastMessageId > (seenMap[key] || 0);
    },
    [manualUnread, seenMap, selected?.deviceId, selected?.recipient],
  );

  const loadConversations = useCallback(
    async (term = search, devId = deviceFilter) => {
      try {
        const qs = new URLSearchParams();
        if (devId) qs.set('deviceId', devId);
        if (term.trim()) qs.set('search', term.trim());
        const data = await apiRequest(`/api/messages/conversations?${qs.toString()}`);
        const list = data.conversations || [];
        setConversations(list);

        const cur = selectedRef.current;
        // Reconcile active selection when switching device filter
        if (devId && cur && cur.deviceId !== devId) {
          if (list.length > 0 && window.innerWidth >= 768) {
            const first = list[0];
            setSelected({
              deviceId: first.deviceId,
              deviceName: first.deviceName,
              recipient: first.recipient,
              recipientName: first.recipientName,
              lastMessageId: first.lastMessageId,
            });
          } else {
            setSelected(null);
            setThread([]);
          }
        } else if (!cur && list.length > 0 && window.innerWidth >= 768) {
          const first = list[0];
          setSelected({
            deviceId: first.deviceId,
            deviceName: first.deviceName,
            recipient: first.recipient,
            recipientName: first.recipientName,
            lastMessageId: first.lastMessageId,
          });
        }
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoadingConversations(false);
      }
    },
    [notify, search, deviceFilter],
  );

  const loadThread = useCallback(
    async (target) => {
      if (!target?.deviceId || !target?.recipient) return;
      setLoadingThread(true);
      try {
        const qs = new URLSearchParams({
          deviceId: target.deviceId,
          recipient: target.recipient,
          limit: '150',
        });
        const data = await apiRequest(`/api/messages/thread?${qs.toString()}`);
        const msgs = data.messages || [];
        setThread(msgs);
        const maxId = msgs.length ? msgs[msgs.length - 1].id : target.lastMessageId;
        if (maxId) {
          markConversationSeen(target.deviceId, target.recipient, maxId);
        }
      } catch (err) {
        notify(err.message, 'error');
      } finally {
        setLoadingThread(false);
      }
    },
    [markConversationSeen, notify],
  );

  useEffect(() => {
    if (initialTarget) {
      setSelected(initialTarget);
    }
  }, [initialTarget]);

  useEffect(() => {
    const delay = search.trim() ? 180 : 0;
    const t = setTimeout(() => loadConversations(search, deviceFilter), delay);
    return () => clearTimeout(t);
  }, [search, deviceFilter, loadConversations]);

  useEffect(() => {
    if (selected) {
      markConversationSeen(selected.deviceId, selected.recipient, selected.lastMessageId);
      setReplyQuote(null);
      setChatSearchOpen(false);
      setChatSearchTerm('');
      setActiveMatchIdx(0);
      loadThread(selected);
    }
  }, [selected?.deviceId, selected?.recipient, loadThread, markConversationSeen]);

  function scrollToBottom(behavior = 'smooth') {
    bottomRef.current?.scrollIntoView({ behavior });
  }

  useEffect(() => {
    scrollToBottom('auto');
  }, [selected?.deviceId, selected?.recipient, loadingThread]);

  useEffect(() => {
    if (!chatSearchTerm.trim()) {
      scrollToBottom('smooth');
    }
  }, [thread.length]);

  // Real-time SSE updates
  useEffect(() => {
    if (!messageEvent?.id) return;
    const { search: curSearch, deviceFilter: curDevice } = filtersRef.current;
    loadConversations(curSearch, curDevice);

    const curSelected = selectedRef.current;
    const isCurrent =
      curSelected &&
      messageEvent.deviceId === curSelected.deviceId &&
      messageEvent.recipient === curSelected.recipient;

    if (isCurrent) {
      markConversationSeen(curSelected.deviceId, curSelected.recipient, messageEvent.id);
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
  }, [messageEvent, loadConversations, markConversationSeen]);

  // In-chat Search Matches + Auto-Scroll Jump
  const timeline = useMemo(() => buildWhatsAppTimeline(thread), [thread]);

  const matchedMessageIds = useMemo(() => {
    const q = chatSearchTerm.trim().toLowerCase();
    if (!q) return [];
    return timeline
      .filter(
        (entry) =>
          entry.type === 'message' &&
          entry.message.body &&
          entry.message.body.toLowerCase().includes(q),
      )
      .map((entry) => entry.message.id);
  }, [timeline, chatSearchTerm]);

  useEffect(() => {
    setActiveMatchIdx(matchedMessageIds.length ? matchedMessageIds.length - 1 : 0);
  }, [chatSearchTerm, matchedMessageIds.length]);

  const activeMatchMessageId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[activeMatchIdx % matchedMessageIds.length]
      : null;

  useEffect(() => {
    if (!activeMatchMessageId) return;
    const node = bubbleRefs.current[activeMatchMessageId];
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [activeMatchMessageId, activeMatchIdx]);

  function stepSearchMatch(delta) {
    if (!matchedMessageIds.length) return;
    setActiveMatchIdx(
      (idx) => (idx + delta + matchedMessageIds.length) % matchedMessageIds.length,
    );
  }

  async function handleSend(overrideVoiceFile = null) {
    if (!selected) return;
    const attachment = overrideVoiceFile instanceof File ? overrideVoiceFile : replyFile;
    const rawText = overrideVoiceFile instanceof File ? '' : replyText.trim();
    if (!rawText && !attachment) return;

    setSending(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', selected.deviceId);
      fd.append('to', selected.recipient);
      if (selected.recipientName) fd.append('recipientName', selected.recipientName);
      if (replyQuote?.id) fd.append('replyToMessageId', String(replyQuote.id));
      fd.append('message', rawText);
      if (attachment) fd.append('media', attachment);

      await apiRequest('/api/messages/send', { method: 'POST', body: fd });
      if (!(overrideVoiceFile instanceof File)) {
        setReplyText('');
        setReplyFile(null);
      }
      setReplyQuote(null);
      loadThread(selected);
      loadConversations(search, deviceFilter);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  }

  function handleJumpToMessage(targetId) {
    if (!targetId) return;
    const node = bubbleRefs.current[targetId];
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(targetId);
    setTimeout(() => {
      setHighlightedMsgId((cur) => (cur === targetId ? null : cur));
    }, 1600);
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

  function handleMarkCurrentUnread() {
    if (!selected) return;
    const key = `${selected.deviceId}:${selected.recipient}`;
    setManualUnread((prev) => ({ ...prev, [key]: true }));
    setSelected(null);
    setInfoOpen(false);
    notify('Conversation marked as unread.', 'success');
  }

  function handleResetFilters() {
    setDeviceFilter('');
    setSearch('');
  }

  function handleStreamScroll() {
    const el = streamRef.current;
    if (!el) return;
    const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setShowScrollBottom(distFromBottom > 200);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDraggingFile(false);
    if (!selected) return;
    const dropped = e.dataTransfer?.files?.[0];
    if (dropped) {
      setReplyFile(dropped);
    }
  }

  const activeDevice = selected
    ? devices.find((d) => d.id === selected.deviceId)
    : null;
  const activeContact = selected
    ? formatContactDisplay(selected.recipient)
    : null;
  const activeTitle =
    selected?.recipientName || activeContact?.display || 'Contact';
  const deviceOffline = Boolean(activeDevice && activeDevice.status !== 'connected');

  return (
    <div className="h-full w-full flex overflow-hidden bg-slate-50 dark:bg-zinc-950">
      {/* LEFT PANEL: Unified Conversations Sidebar */}
      <ChatSidebar
        devices={devices}
        deviceFilter={deviceFilter}
        onDeviceFilterChange={setDeviceFilter}
        conversations={conversations}
        isUnreadFn={isConversationUnread}
        search={search}
        onSearchChange={setSearch}
        selected={selected}
        onSelectConversation={(target) => setSelected(target)}
        onOpenNewChat={() => setNewChatOpen(true)}
        onResetFilters={handleResetFilters}
        loading={loadingConversations}
        className={`w-full md:w-[330px] lg:w-[360px] xl:w-[390px] shrink-0 ${
          selected ? 'hidden md:flex' : 'flex'
        }`}
      />

      {/* CENTER PANEL: WhatsApp Conversation Canvas */}
      <div
        onDragOver={(e) => {
          if (!selected) return;
          e.preventDefault();
          setDraggingFile(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget)) return;
          setDraggingFile(false);
        }}
        onDrop={handleDrop}
        className={`relative flex-1 min-w-0 flex flex-col min-h-0 ${
          selected ? 'flex' : 'hidden md:flex'
        }`}
      >
        {!selected ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-slate-50 dark:bg-zinc-950 select-none">
            <div className="h-16 w-16 rounded-2xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 ring-1 ring-emerald-500/20 flex items-center justify-center mb-4">
              <MessagesSquare size={28} strokeWidth={1.8} />
            </div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
              WA Cloud Live Inbox
            </h2>
            <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
              Select a conversation on the left or start a new chat to exchange real-time
              WhatsApp messages, photos, videos, documents, and voice notes.
            </p>
            <div className="mt-5">
              <Button variant="primary" size="sm" onClick={() => setNewChatOpen(true)}>
                <MessageSquarePlus size={14} /> Start New Chat
              </Button>
            </div>
            <div className="mt-8 flex items-center gap-1.5 text-[11px] text-slate-400 dark:text-zinc-500">
              <Lock size={11} /> End-to-end encrypted via connected WhatsApp lines
            </div>
          </div>
        ) : (
          <>
            {/* Drag-and-Drop File Overlay */}
            {draggingFile && (
              <div className="absolute inset-0 z-30 bg-zinc-950/75 backdrop-blur-xs border-2 border-dashed border-emerald-500 m-3 rounded-2xl flex flex-col items-center justify-center text-white pointer-events-none">
                <UploadCloud size={40} className="text-emerald-400 mb-2" />
                <div className="font-display text-sm font-bold">Drop file to attach</div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  Photos, videos, documents &amp; audio up to 16 MB
                </div>
              </div>
            )}

            {/* Chat Top Header (Aligned exact h-14 with sidebar) */}
            <div className="h-14 px-3.5 sm:px-4 bg-white dark:bg-zinc-900/90 border-b border-slate-200/80 dark:border-zinc-800/90 flex items-center justify-between gap-3 shrink-0 select-none">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setInfoOpen(false);
                    setSelected(null);
                  }}
                  className="md:hidden p-1.5 -ml-1 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                  aria-label="Back to chats"
                >
                  <ArrowLeft size={18} />
                </button>

                <button
                  type="button"
                  onClick={() => setInfoOpen((o) => !o)}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer group"
                  title="Open contact details & shared files"
                >
                  <div
                    className={`h-9 w-9 rounded-full flex items-center justify-center shrink-0 text-xs font-semibold ${
                      selected.recipientName
                        ? getAvatarPalette(selected.recipient)
                        : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
                    }`}
                  >
                    {selected.recipientName ? (
                      getInitials(selected.recipientName)
                    ) : (
                      <User size={18} />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate leading-tight group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                      {activeTitle}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 truncate mt-0.5">
                      {selected.recipientName && (
                        <>
                          <span className="font-mono truncate">
                            {activeContact?.isLid
                              ? activeContact.display
                              : `${activeContact?.flag || ''} ${activeContact?.display || ''}`}
                          </span>
                          <span>·</span>
                        </>
                      )}
                      <span className="truncate">
                        via {selected.deviceName || activeDevice?.name || 'WhatsApp'}
                      </span>
                    </div>
                  </div>
                </button>
              </div>

              {/* Right Header Actions */}
              <div className="flex items-center gap-1.5 shrink-0">
                {activeDevice && (
                  <Badge
                    status={activeDevice.status}
                    dot
                    pulse={activeDevice.status === 'connected'}
                    className="hidden sm:inline-flex mr-1"
                  />
                )}

                <Button
                  variant={chatSearchOpen ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => {
                    setChatSearchOpen((o) => !o);
                    if (chatSearchOpen) setChatSearchTerm('');
                  }}
                  title="Search in conversation"
                  aria-label="Search in conversation"
                >
                  <Search size={15} />
                </Button>

                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={handleMarkCurrentUnread}
                  title="Mark conversation as unread"
                  aria-label="Mark as unread"
                >
                  <Mail size={15} />
                </Button>

                <Button
                  variant={infoOpen ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => setInfoOpen((o) => !o)}
                  title="Contact details & shared files"
                  aria-label="Contact details"
                >
                  <PanelRight size={15} />
                </Button>
              </div>
            </div>

            {/* In-Chat Search Bar with Prev / Next Jump */}
            {chatSearchOpen && (
              <div className="px-4 py-2 bg-slate-50 dark:bg-zinc-900 border-b border-slate-200/80 dark:border-zinc-800 flex items-center gap-2 shrink-0">
                <Search size={14} className="text-slate-400 dark:text-zinc-500 shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={chatSearchTerm}
                  onChange={(e) => setChatSearchTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      stepSearchMatch(e.shiftKey ? -1 : 1);
                    }
                    if (e.key === 'Escape') {
                      setChatSearchOpen(false);
                      setChatSearchTerm('');
                    }
                  }}
                  placeholder="Find in conversation..."
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
                />
                {chatSearchTerm.trim() && (
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums mr-1">
                      {matchedMessageIds.length
                        ? `${(activeMatchIdx % matchedMessageIds.length) + 1} / ${
                            matchedMessageIds.length
                          }`
                        : '0 / 0'}
                    </span>
                    <button
                      type="button"
                      disabled={!matchedMessageIds.length}
                      onClick={() => stepSearchMatch(-1)}
                      className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                      title="Previous match"
                    >
                      <ChevronUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={!matchedMessageIds.length}
                      onClick={() => stepSearchMatch(1)}
                      className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 dark:text-zinc-400 dark:hover:bg-zinc-800 disabled:opacity-35 cursor-pointer"
                      title="Next match"
                    >
                      <ChevronDown size={14} />
                    </button>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setChatSearchOpen(false);
                    setChatSearchTerm('');
                  }}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:text-zinc-500 dark:hover:text-zinc-200 cursor-pointer"
                  aria-label="Close search"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            {/* Harmonized WhatsApp Chat Stream */}
            <div
              ref={streamRef}
              onScroll={handleStreamScroll}
              className="relative flex-1 overflow-y-auto wa-chat-wallpaper wa-scrollbar px-2.5 sm:px-6 py-4"
            >
              {/* Subtle E2E Pill */}
              <div className="flex justify-center mb-3">
                <div className="max-w-md px-3 py-1 rounded-full bg-white/85 dark:bg-zinc-900/90 border border-slate-200/70 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 text-[11px] text-center shadow-2xs select-none">
                  <Lock size={10} className="inline mr-1.5 -mt-0.5 text-emerald-500" />
                  End-to-end encrypted via{' '}
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    {selected.deviceName || activeDevice?.name || 'WhatsApp'}
                  </span>
                </div>
              </div>

              {loadingThread && !timeline.length ? (
                <div className="flex justify-center py-10">
                  <span className="px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800 text-xs text-slate-500 dark:text-zinc-400 shadow-xs">
                    Loading messages...
                  </span>
                </div>
              ) : (
                timeline.map((entry) => {
                  if (entry.type === 'date') {
                    return (
                      <div
                        key={entry.key}
                        className="sticky top-1 z-10 flex justify-center my-3 pointer-events-none"
                      >
                        <span className="px-3 py-0.5 rounded-full bg-white/95 dark:bg-zinc-900/95 border border-slate-200/70 dark:border-zinc-800 text-[11px] font-semibold text-slate-500 dark:text-zinc-400 shadow-2xs select-none">
                          {entry.label}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <WhatsAppBubble
                      key={entry.key}
                      message={entry.message}
                      isFirstInGroup={entry.isFirstInGroup}
                      searchHighlight={chatSearchTerm}
                      isActiveSearchMatch={
                        entry.message.id === activeMatchMessageId ||
                        entry.message.id === highlightedMsgId
                      }
                      bubbleRef={(el) => {
                        if (el) bubbleRefs.current[entry.message.id] = el;
                      }}
                      onOpenLightbox={(msg) =>
                        setLightboxItem({
                          message: msg,
                          senderLabel:
                            msg.direction === 'outbound' ? 'You' : activeTitle,
                        })
                      }
                      onReplyQuote={(msg) =>
                        setReplyQuote({
                          ...msg,
                          senderLabel: activeTitle,
                        })
                      }
                      onJumpToMessage={handleJumpToMessage}
                      onRetry={handleRetry}
                    />
                  );
                })
              )}

              <div ref={bottomRef} className="h-1" />
            </div>

            {/* Scroll-to-Bottom Button */}
            {showScrollBottom && (
              <button
                type="button"
                onClick={() => scrollToBottom('smooth')}
                className="absolute right-4 bottom-20 z-20 h-9 w-9 rounded-full bg-white dark:bg-zinc-900 text-slate-600 dark:text-zinc-300 shadow-lg border border-slate-200 dark:border-zinc-700 flex items-center justify-center hover:scale-105 transition-transform cursor-pointer"
                title="Scroll to latest message"
                aria-label="Scroll to bottom"
              >
                <ChevronDown size={18} />
              </button>
            )}

            {/* Composer */}
            <ChatComposer
              text={replyText}
              onTextChange={setReplyText}
              file={replyFile}
              onFileChange={setReplyFile}
              replyQuote={replyQuote}
              onClearReplyQuote={() => setReplyQuote(null)}
              sending={sending}
              deviceOffline={deviceOffline}
              onSend={handleSend}
              notify={notify}
            />
          </>
        )}
      </div>

      {/* RIGHT PANEL: Contact Details & Shared Files Drawer */}
      {selected && infoOpen && (
        <div
          className="fixed inset-0 z-40 xl:static xl:z-auto flex justify-end bg-slate-950/45 xl:bg-transparent"
          onClick={() => setInfoOpen(false)}
        >
          <div className="h-full flex" onClick={(e) => e.stopPropagation()}>
            <ContactInfoDrawer
              selected={selected}
              device={activeDevice}
              thread={thread}
              onOpenLightbox={(msg) =>
                setLightboxItem({
                  message: msg,
                  senderLabel: msg.direction === 'outbound' ? 'You' : activeTitle,
                })
              }
              onClose={() => setInfoOpen(false)}
            />
          </div>
        </div>
      )}

      <MediaLightbox item={lightboxItem} onClose={() => setLightboxItem(null)} />

      <NewChatModal
        open={newChatOpen}
        devices={devices}
        onClose={() => setNewChatOpen(false)}
        onStartChat={(target) => {
          if (deviceFilter && target.deviceId !== deviceFilter) {
            setDeviceFilter(target.deviceId);
          }
          setSelected(target);
        }}
      />
    </div>
  );
}
