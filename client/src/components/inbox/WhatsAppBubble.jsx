import React, { useState } from 'react';
import {
  Download,
  Play,
  Maximize2,
  AlertCircle,
  RotateCcw,
  Reply,
  Copy,
  Check,
  Mic,
  FileText,
  Video as VideoIcon,
  Image as ImageIcon,
} from 'lucide-react';
import { getMediaUrl } from '../../lib/api.js';
import DeliveryTicks from '../logs/DeliveryTicks.jsx';
import WhatsAppAudioPlayer from './WhatsAppAudioPlayer.jsx';
import WhatsAppText from '../ui/WhatsAppText.jsx';
import {
  formatWhatsAppBubbleTime,
  getFileExtensionMeta,
  parseMessageWithQuote,
} from './inboxUtils.js';

function BubbleTail({ isOutbound }) {
  if (isOutbound) {
    return (
      <svg
        viewBox="0 0 8 13"
        width="8"
        height="13"
        className="absolute -right-[7px] top-0 text-[#d9fdd3] dark:text-[#065f46] pointer-events-none"
        aria-hidden="true"
      >
        <path
          fill="currentColor"
          d="M5.188 1H0v11.193l6.467-8.625C7.526 2.156 6.958 1 5.188 1z"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 8 13"
      width="8"
      height="13"
      className="absolute -left-[7px] top-0 text-white dark:text-zinc-900 pointer-events-none"
      aria-hidden="true"
    >
      <path
        fill="currentColor"
        d="M1.533 3.568L8 12.193V1H2.812C1.042 1 .474 2.156 1.533 3.568z"
      />
    </svg>
  );
}

function HighlightedText({ text, highlight }) {
  if (!highlight?.trim() || !text) return text;
  const escaped = highlight.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = String(text).split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === highlight.trim().toLowerCase() ? (
      <mark
        key={idx}
        className="bg-amber-300 dark:bg-amber-400 text-zinc-950 rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export default function WhatsAppBubble({
  message: m,
  isFirstInGroup = true,
  searchHighlight = '',
  isActiveSearchMatch = false,
  bubbleRef,
  onOpenLightbox,
  onReplyQuote,
  onJumpToMessage,
  onRetry,
}) {
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [copied, setCopied] = useState(false);

  const isOutbound = m.direction === 'outbound';
  const hasMedia = Boolean(m.mediaType && m.mediaType !== 'none');
  const hasFile = Boolean(m.mediaKey);
  const previewUrl = hasFile ? getMediaUrl(m.id, false) : null;
  const downloadUrl = hasFile ? getMediaUrl(m.id, true) : null;
  const timeText = formatWhatsAppBubbleTime(m.createdAt);
  const { quote, body: cleanBody } = parseMessageWithQuote(m);
  const hasCaption = Boolean(cleanBody && cleanBody.trim());

  function handleCopy() {
    if (!cleanBody) return;
    navigator.clipboard?.writeText(cleanBody).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  // Borderless Sticker Bubble
  if (m.mediaType === 'sticker' && hasFile) {
    return (
      <div
        ref={bubbleRef}
        className={`flex ${isOutbound ? 'justify-end' : 'justify-start'} ${
          isFirstInGroup ? 'mt-3' : 'mt-1'
        } px-1 sm:px-4`}
      >
        <div
          onClick={() => onOpenLightbox?.(m)}
          className="relative group cursor-pointer p-1"
        >
          <img
            src={previewUrl}
            alt="Sticker"
            className="w-34 h-34 object-contain drop-shadow-md"
          />
          <div className="mt-1 flex justify-end">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-950/60 backdrop-blur-xs text-[10.5px] text-white">
              {timeText}
              {isOutbound && <DeliveryTicks status={m.status} onOverlay />}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const bubbleColors = isOutbound
    ? 'bg-[#d9fdd3] dark:bg-[#065f46] text-slate-900 dark:text-emerald-50'
    : 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100 ring-1 ring-slate-900/5 dark:ring-zinc-800';

  const cornerClass = isFirstInGroup
    ? isOutbound
      ? 'rounded-xl rounded-tr-none'
      : 'rounded-xl rounded-tl-none'
    : 'rounded-xl';

  const isVisualMedia =
    hasFile && (m.mediaType === 'image' || m.mediaType === 'video');

  return (
    <div
      ref={bubbleRef}
      className={`flex ${isOutbound ? 'justify-end' : 'justify-start'} ${
        isFirstInGroup ? 'mt-3' : 'mt-1'
      } px-1 sm:px-4`}
    >
      <div
        className={`relative group max-w-[88%] sm:max-w-[68%] lg:max-w-[56%] shadow-xs transition-shadow ${bubbleColors} ${cornerClass} ${
          isActiveSearchMatch
            ? 'ring-2 ring-amber-400 dark:ring-amber-400 shadow-md'
            : ''
        }`}
      >
        {isFirstInGroup && <BubbleTail isOutbound={isOutbound} />}

        {/* Hover Quick Actions */}
        <div
          className={`absolute top-1.5 ${
            isVisualMedia ? 'left-2' : 'right-1.5'
          } z-10 hidden group-hover:flex items-center gap-0.5 p-0.5 rounded-lg bg-white/95 dark:bg-zinc-950/90 shadow-md border border-slate-200/80 dark:border-zinc-700/80 backdrop-blur-xs`}
        >
          {onReplyQuote && (
            <button
              type="button"
              onClick={() => onReplyQuote(m)}
              className="p-1 rounded-md text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="Reply"
            >
              <Reply size={13} />
            </button>
          )}
          {hasCaption && (
            <button
              type="button"
              onClick={handleCopy}
              className="p-1 rounded-md text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              title="Copy text"
            >
              {copied ? (
                <Check size={13} className="text-emerald-500" />
              ) : (
                <Copy size={13} />
              )}
            </button>
          )}
        </div>

        {/* WHATSAPP INSET QUOTED REPLY CARD */}
        {quote && (
          <div className="px-1.5 pt-1.5">
            <div
              role={quote.replyToId ? 'button' : undefined}
              tabIndex={quote.replyToId ? 0 : undefined}
              onClick={() => {
                if (quote.replyToId && onJumpToMessage) {
                  onJumpToMessage(quote.replyToId);
                }
              }}
              className={`rounded-lg px-2.5 py-1.5 border-l-[3.5px] transition-colors ${
                isOutbound
                  ? 'bg-black/[0.06] dark:bg-black/25 border-emerald-600 dark:border-emerald-300'
                  : 'bg-slate-100/90 dark:bg-zinc-950/75 border-emerald-500 dark:border-emerald-400'
              } ${quote.replyToId ? 'cursor-pointer hover:brightness-95 dark:hover:brightness-110' : ''}`}
            >
              <div
                className={`text-[11px] font-semibold leading-tight truncate ${
                  isOutbound
                    ? 'text-emerald-800 dark:text-emerald-300'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {quote.sender}
              </div>
              <div
                className={`mt-0.5 flex items-center gap-1.5 text-[12px] leading-snug line-clamp-2 ${
                  isOutbound
                    ? 'text-slate-700/90 dark:text-emerald-100/80'
                    : 'text-slate-600 dark:text-zinc-400'
                }`}
              >
                {quote.kind === 'audio' && <Mic size={12} className="shrink-0 opacity-85" />}
                {quote.kind === 'image' && <ImageIcon size={12} className="shrink-0 opacity-85" />}
                {quote.kind === 'video' && <VideoIcon size={12} className="shrink-0 opacity-85" />}
                {quote.kind === 'document' && <FileText size={12} className="shrink-0 opacity-85" />}
                <span className="truncate">{quote.label}</span>
              </div>
            </div>
          </div>
        )}

        {/* MEDIA SECTION */}
        {hasMedia && (
          <div className="p-1 pb-0">
            {!hasFile ? (
              <div className="px-3 py-2 rounded-lg bg-black/5 dark:bg-black/25 text-xs flex items-center gap-2 text-slate-500 dark:text-zinc-400">
                <ImageIcon size={14} className="shrink-0" />
                <span className="truncate">
                  {m.mediaOriginalName || m.mediaType} (unavailable)
                </span>
              </div>
            ) : m.mediaType === 'image' ? (
              <div
                onClick={() => onOpenLightbox?.(m)}
                className="relative w-[245px] sm:w-[310px] max-w-full overflow-hidden rounded-lg bg-black/10 cursor-pointer"
              >
                <img
                  src={previewUrl}
                  alt={m.mediaOriginalName || 'Photo'}
                  loading="lazy"
                  className="w-full max-h-[300px] object-cover hover:scale-[1.015] transition-transform duration-200 block"
                />
                {!hasCaption && (
                  <div className="absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none flex items-end justify-end px-2.5 pb-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] text-white/95 leading-none drop-shadow-xs">
                      {timeText}
                      {isOutbound && <DeliveryTicks status={m.status} onOverlay />}
                    </span>
                  </div>
                )}
              </div>
            ) : m.mediaType === 'video' ? (
              <div className="relative w-[245px] sm:w-[310px] max-w-full overflow-hidden rounded-lg bg-black">
                {videoPlaying ? (
                  <video
                    controls
                    autoPlay
                    src={previewUrl}
                    className="w-full max-h-[320px] bg-black block"
                  />
                ) : (
                  <div
                    onClick={() => setVideoPlaying(true)}
                    className="relative cursor-pointer"
                  >
                    <video
                      src={`${previewUrl}#t=0.1`}
                      preload="metadata"
                      muted
                      playsInline
                      className="w-full max-h-[300px] object-cover block opacity-95"
                    />
                    <div className="absolute inset-0 flex items-center justify-center bg-black/20 hover:bg-black/30 transition-colors">
                      <div className="h-12 w-12 rounded-full bg-zinc-950/65 backdrop-blur-xs text-white flex items-center justify-center shadow-lg ring-1 ring-white/20">
                        <Play size={22} fill="currentColor" className="ml-0.5" />
                      </div>
                    </div>

                    <div
                      className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenLightbox?.(m)}
                        className="p-1.5 rounded-full bg-zinc-950/70 text-white hover:bg-zinc-950 cursor-pointer"
                        title="Open fullscreen"
                      >
                        <Maximize2 size={13} />
                      </button>
                      <a
                        href={downloadUrl}
                        download
                        className="p-1.5 rounded-full bg-zinc-950/70 text-white hover:bg-zinc-950"
                        title="Download video"
                      >
                        <Download size={13} />
                      </a>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 h-11 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none flex items-end justify-between px-2.5 pb-1.5">
                      <span className="inline-flex items-center gap-1 text-[11px] text-white/90">
                        <VideoIcon size={12} /> Video
                      </span>
                      {!hasCaption && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-white/95 leading-none">
                          {timeText}
                          {isOutbound && <DeliveryTicks status={m.status} onOverlay />}
                        </span>
                      )}
                    </div>
                  </div>
                )}
                {videoPlaying && !hasCaption && (
                  <div className="flex items-center justify-end gap-1 px-2.5 py-1 bg-zinc-950/90 text-[11px] text-white/90">
                    <span>{timeText}</span>
                    {isOutbound && <DeliveryTicks status={m.status} onOverlay />}
                  </div>
                )}
              </div>
            ) : m.mediaType === 'audio' ? (
              <div className="px-1.5 pt-1">
                <WhatsAppAudioPlayer
                  src={previewUrl}
                  downloadUrl={downloadUrl}
                  seed={m.id}
                  isOutbound={isOutbound}
                />
              </div>
            ) : (
              (() => {
                const fileMeta = getFileExtensionMeta(m.mediaOriginalName);
                return (
                  <a
                    href={downloadUrl}
                    download
                    className="w-[245px] sm:w-[300px] max-w-full rounded-lg bg-black/[0.045] dark:bg-zinc-950/55 hover:bg-black/[0.08] dark:hover:bg-zinc-950/75 transition-colors p-2.5 flex items-center justify-between gap-2.5"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`h-10 w-9 rounded-lg text-[10px] font-extrabold tracking-tight flex items-center justify-center shrink-0 shadow-2xs ${fileMeta.badgeBg}`}
                      >
                        {fileMeta.ext}
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium truncate leading-snug">
                          {m.mediaOriginalName || 'Document'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {fileMeta.ext} • {fileMeta.label}
                        </div>
                      </div>
                    </div>
                    <div className="h-8 w-8 rounded-full border border-slate-300 dark:border-zinc-700 flex items-center justify-center text-slate-600 dark:text-zinc-300 shrink-0">
                      <Download size={14} />
                    </div>
                  </a>
                );
              })()
            )}
          </div>
        )}

        {/* TEXT & INLINE TIMESTAMP SECTION */}
        {(hasCaption || !isVisualMedia || m.errorMessage) && (
          <div className={`px-3 ${hasMedia ? 'pt-2 pb-2' : 'pt-2 pb-2'}`}>
            {hasCaption ? (
              <div className="flex flex-wrap items-end justify-end gap-x-2.5 gap-y-1">
                <div className="text-[14px] leading-[1.42] whitespace-pre-wrap break-words min-w-0 mr-auto">
                  <WhatsAppText text={cleanBody} highlight={searchHighlight} />
                </div>
                <span className="inline-flex items-center gap-1 text-[10.5px] leading-none text-slate-500 dark:text-white/65 select-none shrink-0 ml-auto pb-[1px]">
                  {m.source === 'auto_reply' && (
                    <span className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 text-[9.5px] font-medium">
                      bot
                    </span>
                  )}
                  <span>{timeText}</span>
                  {isOutbound && <DeliveryTicks status={m.status} />}
                </span>
              </div>
            ) : (
              !isVisualMedia && (
                <div className="flex items-center justify-end gap-1 text-[10.5px] leading-none text-slate-500 dark:text-white/65 select-none pt-0.5">
                  <span>{timeText}</span>
                  {isOutbound && <DeliveryTicks status={m.status} />}
                </div>
              )
            )}

            {m.errorMessage && (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px] text-rose-600 dark:text-rose-300 bg-rose-500/10 rounded-lg px-2 py-1">
                <span className="flex items-center gap-1 truncate">
                  <AlertCircle size={12} className="shrink-0" /> {m.errorMessage}
                </span>
                {onRetry && (
                  <button
                    type="button"
                    onClick={() => onRetry(m.id)}
                    className="inline-flex items-center gap-1 font-semibold underline shrink-0 cursor-pointer"
                  >
                    <RotateCcw size={11} /> Retry
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
