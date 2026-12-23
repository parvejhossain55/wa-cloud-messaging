import React, { useMemo, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Smartphone,
  Play,
  Download,
  User,
  Lock,
} from 'lucide-react';
import { getMediaUrl } from '../../lib/api.js';
import { formatContactDisplay, getInitials } from '../../lib/format.js';
import Badge from '../ui/Badge.jsx';
import { getAvatarPalette, getFileExtensionMeta } from './inboxUtils.js';

export default function ContactInfoDrawer({
  selected,
  device,
  thread = [],
  onOpenLightbox,
  onClose,
}) {
  const [tab, setTab] = useState('media');
  const [copied, setCopied] = useState(false);

  const contact = useMemo(
    () => formatContactDisplay(selected?.recipient),
    [selected?.recipient],
  );

  const visualMedia = useMemo(
    () =>
      thread.filter(
        (m) =>
          m.mediaKey &&
          (m.mediaType === 'image' ||
            m.mediaType === 'video' ||
            m.mediaType === 'sticker'),
      ),
    [thread],
  );

  const docAndAudio = useMemo(
    () =>
      thread.filter(
        (m) =>
          m.mediaKey &&
          (m.mediaType === 'document' || m.mediaType === 'audio'),
      ),
    [thread],
  );

  if (!selected) return null;

  function copyNumber() {
    navigator.clipboard?.writeText(selected.recipient).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <aside className="w-full sm:w-[330px] lg:w-[340px] shrink-0 border-l border-slate-200/80 dark:border-zinc-800/90 bg-slate-50 dark:bg-zinc-950 flex flex-col min-h-0">
      {/* Header aligned to exact h-14 */}
      <div className="h-14 px-4 bg-white dark:bg-zinc-900/90 border-b border-slate-200/80 dark:border-zinc-800/90 flex items-center justify-between shrink-0">
        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
          Contact Details
        </h3>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          aria-label="Close contact details"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto wa-scrollbar p-3.5 space-y-3">
        {/* Profile Card */}
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 p-5 flex flex-col items-center text-center">
          <div
            className={`h-18 w-18 rounded-full flex items-center justify-center text-xl font-bold mb-3 ${
              selected.recipientName
                ? getAvatarPalette(selected.recipient)
                : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
            }`}
          >
            {selected.recipientName ? (
              getInitials(selected.recipientName)
            ) : (
              <User size={30} />
            )}
          </div>

          <div className="font-display text-base font-bold text-slate-900 dark:text-white">
            {selected.recipientName || contact.display}
          </div>

          <div className="mt-1 flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-zinc-400">
            {contact.isLid ? (
              <>
                <Lock size={11} /> {contact.display}
              </>
            ) : (
              <>
                <span>{contact.flag}</span>
                <span>{contact.display}</span>
              </>
            )}
            <button
              type="button"
              onClick={copyNumber}
              className="p-1 rounded-md hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
              title="Copy number"
            >
              {copied ? (
                <Check size={12} className="text-emerald-500" />
              ) : (
                <Copy size={12} />
              )}
            </button>
          </div>
        </div>

        {/* Connected Line Card */}
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 p-4 space-y-2.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            WhatsApp Line
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-9 w-9 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <Smartphone size={16} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                  {device?.name || selected.deviceName || 'WhatsApp Device'}
                </div>
                {device?.phone && (
                  <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                    +{device.phone}
                  </div>
                )}
              </div>
            </div>
            {device && (
              <Badge
                status={device.status}
                dot
                pulse={device.status === 'connected'}
              />
            )}
          </div>
        </div>

        {/* Shared Media, Docs & Audio Card */}
        <div className="rounded-2xl bg-white dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Shared Files
            </span>
            <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
              {visualMedia.length + docAndAudio.length}
            </span>
          </div>

          <div className="grid grid-cols-2 rounded-xl bg-slate-100 dark:bg-zinc-950 p-1 mb-3 text-[11px] font-semibold border border-slate-200/60 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setTab('media')}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                tab === 'media'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              Media ({visualMedia.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('docs')}
              className={`py-1.5 rounded-lg transition-colors cursor-pointer ${
                tab === 'docs'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400'
              }`}
            >
              Docs &amp; Audio ({docAndAudio.length})
            </button>
          </div>

          {tab === 'media' ? (
            !visualMedia.length ? (
              <div className="py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
                No photos or videos shared yet
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5">
                {visualMedia.map((m) => {
                  const url = getMediaUrl(m.id, false);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onOpenLightbox?.(m)}
                      className="relative aspect-square rounded-lg overflow-hidden bg-black/10 group cursor-pointer"
                    >
                      {m.mediaType === 'video' ? (
                        <>
                          <video
                            src={`${url}#t=0.1`}
                            muted
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 bg-black/35 flex items-center justify-center text-white">
                            <Play size={16} fill="currentColor" />
                          </span>
                        </>
                      ) : (
                        <img
                          src={url}
                          alt="Shared media"
                          loading="lazy"
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            )
          ) : !docAndAudio.length ? (
            <div className="py-6 text-center text-xs text-slate-400 dark:text-zinc-500">
              No documents or audio files yet
            </div>
          ) : (
            <div className="space-y-2">
              {docAndAudio.map((m) => {
                const name = m.mediaOriginalName || `${m.mediaType} file`;
                const meta = getFileExtensionMeta(name);
                return (
                  <a
                    key={m.id}
                    href={getMediaUrl(m.id, true)}
                    download
                    className="p-2 rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200/70 dark:border-zinc-800 hover:border-slate-300 dark:hover:border-zinc-700 flex items-center justify-between gap-2 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`h-8 w-7 rounded-md text-[9px] font-extrabold flex items-center justify-center shrink-0 ${meta.badgeBg}`}
                      >
                        {m.mediaType === 'audio' ? 'MIC' : meta.ext}
                      </div>
                      <div className="text-xs font-medium text-slate-800 dark:text-zinc-200 truncate">
                        {name}
                      </div>
                    </div>
                    <Download size={14} className="text-slate-400 dark:text-zinc-400 shrink-0" />
                  </a>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
