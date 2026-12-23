import React from 'react';
import {
  Download,
  ExternalLink,
  Video,
  Image as ImageIcon,
} from 'lucide-react';
import { getMediaUrl } from '../../lib/api.js';
import WhatsAppAudioPlayer from '../inbox/WhatsAppAudioPlayer.jsx';
import { getFileExtensionMeta } from '../inbox/inboxUtils.js';

export default function MediaAttachment({ message, compact = false }) {
  if (!message || !message.mediaType || message.mediaType === 'none') return null;

  const hasFile = Boolean(message.mediaKey);
  const previewUrl = hasFile ? getMediaUrl(message.id, false) : null;
  const downloadUrl = hasFile ? getMediaUrl(message.id, true) : null;
  const name = message.mediaOriginalName || `${message.mediaType} attachment`;

  if (!hasFile) {
    return (
      <div className="px-3 py-2 rounded-xl bg-black/5 dark:bg-white/5 text-xs flex items-center gap-2 text-slate-500 dark:text-zinc-400">
        <ImageIcon size={14} className="shrink-0" />
        <span className="truncate">{name} (media unavailable)</span>
      </div>
    );
  }

  if (message.mediaType === 'image' || message.mediaType === 'sticker') {
    return (
      <div className="relative group">
        <a href={previewUrl} target="_blank" rel="noreferrer" className="block">
          <img
            src={previewUrl}
            alt={name}
            className={`${
              message.mediaType === 'sticker'
                ? 'w-32 h-32 object-contain mx-auto p-2'
                : compact
                ? 'w-full max-h-60 object-cover rounded-xl'
                : 'w-full max-h-72 object-contain mx-auto rounded-xl bg-black/5 dark:bg-black/30'
            }`}
          />
          <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-zinc-900/75 text-white text-[10px] font-medium opacity-0 group-hover:opacity-100 transition-opacity">
            <ExternalLink size={10} /> Open
          </span>
        </a>
      </div>
    );
  }

  if (message.mediaType === 'audio') {
    return (
      <div className="p-2 rounded-xl bg-black/5 dark:bg-black/25 inline-block max-w-full">
        <WhatsAppAudioPlayer
          src={previewUrl}
          downloadUrl={downloadUrl}
          seed={message.id}
          isOutbound={message.direction === 'outbound'}
        />
      </div>
    );
  }

  if (message.mediaType === 'video') {
    return (
      <div className="space-y-1.5">
        <video
          controls
          src={previewUrl}
          className="w-full max-h-64 rounded-xl bg-black"
          preload="metadata"
        />
        <div className="flex items-center justify-between text-[11px] px-1 opacity-80">
          <span className="inline-flex items-center gap-1 truncate">
            <Video size={12} /> {name}
          </span>
          <a href={downloadUrl} download className="inline-flex items-center gap-1 hover:underline">
            <Download size={11} /> Save
          </a>
        </div>
      </div>
    );
  }

  const fileMeta = getFileExtensionMeta(name);
  return (
    <a
      href={downloadUrl}
      download
      className="p-2.5 rounded-xl bg-black/5 dark:bg-black/25 hover:bg-black/10 dark:hover:bg-white/10 transition-colors flex items-center justify-between gap-2.5"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <div
          className={`h-9 w-8 rounded-md text-[10px] font-extrabold flex items-center justify-center shrink-0 ${fileMeta.badgeBg}`}
        >
          {fileMeta.ext}
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold truncate">{name}</div>
          <div className="text-[10px] opacity-65">
            {fileMeta.ext} • {fileMeta.label}
          </div>
        </div>
      </div>
      <div className="p-1.5 rounded-lg shrink-0" title="Download file">
        <Download size={14} />
      </div>
    </a>
  );
}
