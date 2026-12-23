import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Smile,
  Plus,
  Send,
  Mic,
  Trash2,
  X,
  Image as ImageIcon,
  FileText,
  Headphones,
  Video as VideoIcon,
  WifiOff,
} from 'lucide-react';
import LocalMediaPreview from '../ui/LocalMediaPreview.jsx';
import { formatMediaReplyLabel } from './inboxUtils.js';

const EMOJI_CATEGORIES = [
  {
    label: 'Smileys',
    items: ['😀', '😂', '🥹', '😊', '😍', '🤩', '😎', '🤔', '😅', '😢', '😭', '🥳'],
  },
  {
    label: 'Gestures',
    items: ['👍', '🙏', '👏', '🙌', '🤝', '✌️', '👌', '💪', '👋', '🫡', '🫶', '✍️'],
  },
  {
    label: 'Symbols',
    items: ['❤️', '🔥', '✨', '🎉', '✅', '⚡', '💯', '🚀', '📌', '💬', '📞', '🎁'],
  },
];

function formatRecordTimer(sec) {
  const mins = Math.floor(sec / 60);
  const secs = sec % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export default function ChatComposer({
  text,
  onTextChange,
  file,
  onFileChange,
  replyQuote,
  onClearReplyQuote,
  sending,
  deviceOffline = false,
  onSend,
  notify,
}) {
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const textareaRef = useRef(null);
  const photoVideoInputRef = useRef(null);
  const docInputRef = useRef(null);
  const audioInputRef = useRef(null);
  const popoverRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const recordChunksRef = useRef([]);
  const recordStreamRef = useRef(null);
  const recordTimerRef = useRef(null);
  const shouldSendRecordingRef = useRef(false);

  useEffect(() => {
    if (!emojiOpen && !attachOpen) return undefined;
    const onDocClick = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setEmojiOpen(false);
        setAttachOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [emojiOpen, attachOpen]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  useEffect(() => {
    return () => {
      clearInterval(recordTimerRef.current);
      recordStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  function handlePickedFile(e) {
    const picked = e.target.files?.[0] || null;
    if (picked) {
      onFileChange(picked);
    }
    setAttachOpen(false);
  }

  function insertEmoji(emoji) {
    const el = textareaRef.current;
    if (!el) {
      onTextChange(`${text}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const next = text.slice(0, start) + emoji + text.slice(end);
    onTextChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handlePaste(e) {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const pasted = item.getAsFile();
        if (pasted) {
          e.preventDefault();
          const ext = pasted.type.split('/')[1] || 'png';
          const named = new File([pasted], `pasted-image-${Date.now()}.${ext}`, {
            type: pasted.type,
          });
          onFileChange(named);
          return;
        }
      }
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!sending && !deviceOffline && (text.trim() || file)) {
        onSend();
      }
    }
  }

  async function startVoiceRecording() {
    if (deviceOffline) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      notify?.('Voice recording is not supported in this browser — attach an audio file instead.', 'error');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordStreamRef.current = stream;
      recordChunksRef.current = [];
      shouldSendRecordingRef.current = false;

      const preferredMime = MediaRecorder.isTypeSupported('audio/ogg;codecs=opus')
        ? 'audio/ogg;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : '';

      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        clearInterval(recordTimerRef.current);
        stream.getTracks().forEach((t) => t.stop());
        recordStreamRef.current = null;
        setRecording(false);
        setRecordSeconds(0);

        if (!shouldSendRecordingRef.current || !recordChunksRef.current.length) {
          return;
        }
        const mime = recorder.mimeType || 'audio/webm';
        const ext = mime.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(recordChunksRef.current, { type: mime });
        const voiceFile = new File([blob], `voice-note-${Date.now()}.${ext}`, {
          type: mime.split(';')[0],
        });
        onSend(voiceFile);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      notify?.('Microphone permission denied or no microphone detected.', 'error');
    }
  }

  function finishVoiceRecording(sendNow) {
    shouldSendRecordingRef.current = sendNow;
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    } else {
      clearInterval(recordTimerRef.current);
      recordStreamRef.current?.getTracks().forEach((t) => t.stop());
      setRecording(false);
      setRecordSeconds(0);
    }
  }

  const hasSendableContent = Boolean(text.trim() || file);

  return (
    <div
      ref={popoverRef}
      className="relative bg-white dark:bg-zinc-900/90 border-t border-slate-200/80 dark:border-zinc-800/90 shrink-0"
    >
      {/* Disconnected Line Banner */}
      {deviceOffline && (
        <div className="px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200/80 dark:border-amber-900/60 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300">
          <WifiOff size={13} className="shrink-0" />
          <span>
            This WhatsApp line is currently offline. Reconnect it in <strong>Devices &amp; QR</strong> to reply.
          </span>
        </div>
      )}

      {/* Quoted Reply Banner */}
      {replyQuote && (() => {
        const meta = formatMediaReplyLabel(replyQuote);
        return (
          <div className="px-3.5 pt-2.5 flex items-center gap-2">
            <div className="flex-1 min-w-0 rounded-xl bg-slate-100/90 dark:bg-zinc-950 border-l-[3.5px] border-emerald-500 px-3 py-1.5">
              <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                Replying to {replyQuote.direction === 'outbound' ? 'You' : replyQuote.senderLabel}
              </div>
              <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400 truncate">
                {meta.kind === 'audio' && <Mic size={12} className="shrink-0 text-emerald-500" />}
                {meta.kind === 'image' && <ImageIcon size={12} className="shrink-0 text-emerald-500" />}
                {meta.kind === 'video' && <VideoIcon size={12} className="shrink-0 text-emerald-500" />}
                {meta.kind === 'document' && <FileText size={12} className="shrink-0 text-emerald-500" />}
                <span className="truncate">{meta.label}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClearReplyQuote}
              className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              aria-label="Cancel reply"
            >
              <X size={15} />
            </button>
          </div>
        );
      })()}

      {/* Rich Attachment Preview Tray */}
      {file && (
        <div className="px-3.5 pt-3">
          <LocalMediaPreview file={file} onRemove={() => onFileChange(null)} />
        </div>
      )}

      {/* Emoji Popover */}
      {emojiOpen && (
        <div className="absolute bottom-full left-3 mb-2 w-74 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl p-3 z-30 space-y-2.5">
          {EMOJI_CATEGORIES.map((cat) => (
            <div key={cat.label}>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 mb-1">
                {cat.label}
              </div>
              <div className="grid grid-cols-6 gap-1">
                {cat.items.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => insertEmoji(em)}
                    className="h-9 w-9 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-800 text-xl flex items-center justify-center transition-colors cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Attachment Menu (Native <label> triggers for 100% reliable local file selection) */}
      {attachOpen && (
        <div className="absolute bottom-full left-12 mb-2 w-52 rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl py-1.5 z-30">
          <label
            htmlFor="wa-composer-media-input"
            onClick={() => requestAnimationFrame(() => setAttachOpen(false))}
            className="w-full px-3 py-2 flex items-center gap-3 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
          >
            <span className="h-8 w-8 rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0">
              <ImageIcon size={16} />
            </span>
            <span className="text-xs font-medium text-slate-800 dark:text-zinc-100">
              Photos &amp; videos
            </span>
          </label>

          <label
            htmlFor="wa-composer-doc-input"
            onClick={() => requestAnimationFrame(() => setAttachOpen(false))}
            className="w-full px-3 py-2 flex items-center gap-3 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
          >
            <span className="h-8 w-8 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <FileText size={16} />
            </span>
            <span className="text-xs font-medium text-slate-800 dark:text-zinc-100">
              Document
            </span>
          </label>

          <label
            htmlFor="wa-composer-audio-input"
            onClick={() => requestAnimationFrame(() => setAttachOpen(false))}
            className="w-full px-3 py-2 flex items-center gap-3 hover:bg-slate-100/80 dark:hover:bg-zinc-800/80 text-left transition-colors cursor-pointer"
          >
            <span className="h-8 w-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Headphones size={16} />
            </span>
            <span className="text-xs font-medium text-slate-800 dark:text-zinc-100">
              Audio file
            </span>
          </label>
        </div>
      )}

      {/* Always-Mounted File Inputs (reset value onClick BEFORE picking, never after onChange) */}
      <input
        id="wa-composer-media-input"
        ref={photoVideoInputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept="image/*,video/*"
        onClick={(e) => {
          e.target.value = '';
        }}
        onChange={handlePickedFile}
      />
      <input
        id="wa-composer-doc-input"
        ref={docInputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
        onClick={(e) => {
          e.target.value = '';
        }}
        onChange={handlePickedFile}
      />
      <input
        id="wa-composer-audio-input"
        ref={audioInputRef}
        type="file"
        className="sr-only"
        tabIndex={-1}
        accept="audio/*"
        onClick={(e) => {
          e.target.value = '';
        }}
        onChange={handlePickedFile}
      />

      {/* Main Composer Row */}
      {recording ? (
        <div className="px-3.5 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => finishVoiceRecording(false)}
            className="h-9 w-9 rounded-xl text-rose-500 hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer"
            title="Discard recording"
          >
            <Trash2 size={18} />
          </button>

          <div className="flex-1 flex items-center justify-center gap-2.5 h-10 px-4 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-500 animate-pulse" />
            <span className="text-sm font-mono font-semibold text-slate-900 dark:text-zinc-100 tabular-nums">
              {formatRecordTimer(recordSeconds)}
            </span>
            <span className="text-xs text-slate-500 dark:text-zinc-400">
              Recording voice note...
            </span>
          </div>

          <button
            type="button"
            onClick={() => finishVoiceRecording(true)}
            className="h-10 w-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white flex items-center justify-center shadow-xs transition-colors cursor-pointer"
            title="Send voice note"
          >
            <Send size={16} />
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!sending && !deviceOffline && hasSendableContent) onSend();
          }}
          className="px-3 sm:px-4 py-2.5 flex items-end gap-2"
        >
          <button
            type="button"
            disabled={deviceOffline}
            onClick={() => {
              setAttachOpen(false);
              setEmojiOpen((o) => !o);
            }}
            className={`h-10 w-9 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer disabled:opacity-40 ${
              emojiOpen
                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-800 dark:hover:text-zinc-100'
            }`}
            title="Emoji"
            aria-label="Insert emoji"
          >
            <Smile size={20} />
          </button>

          <button
            type="button"
            disabled={deviceOffline}
            onClick={() => {
              setEmojiOpen(false);
              setAttachOpen((o) => !o);
            }}
            className={`h-10 w-9 rounded-xl flex items-center justify-center shrink-0 transition-all cursor-pointer disabled:opacity-40 ${
              attachOpen
                ? 'rotate-45 bg-slate-200/80 dark:bg-zinc-800 text-slate-900 dark:text-white'
                : 'text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-800 dark:hover:text-zinc-100'
            }`}
            title="Attach media or document"
            aria-label="Attach file"
          >
            <Plus size={20} />
          </button>

          <div className="flex-1 min-w-0 bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-500/20 rounded-xl px-3.5 py-2 flex items-center transition-all">
            <textarea
              ref={textareaRef}
              rows={1}
              disabled={deviceOffline}
              value={text}
              onChange={(e) => onTextChange(e.target.value)}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              placeholder={
                deviceOffline
                  ? 'Reconnect device to reply...'
                  : file
                  ? 'Add a caption...'
                  : 'Type a message (Enter to send, Ctrl+V to paste image)...'
              }
              className="w-full max-h-30 resize-none bg-transparent text-sm leading-5 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none wa-scrollbar disabled:opacity-50"
            />
          </div>

          {hasSendableContent ? (
            <button
              type="submit"
              disabled={sending || deviceOffline}
              className="h-10 w-10 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 disabled:opacity-50 text-white flex items-center justify-center shrink-0 shadow-xs transition-colors cursor-pointer"
              title="Send message"
              aria-label="Send message"
            >
              <Send size={16} />
            </button>
          ) : (
            <button
              type="button"
              disabled={deviceOffline}
              onClick={startVoiceRecording}
              className="h-10 w-10 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-600 dark:text-zinc-300 disabled:opacity-40 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
              title="Record voice note"
              aria-label="Record voice note"
            >
              <Mic size={18} />
            </button>
          )}
        </form>
      )}
    </div>
  );
}
