import React, { useEffect, useMemo, useState } from 'react';
import { CheckCheck, FileText, Phone, Video } from 'lucide-react';
import { detectLocalMediaKind } from './inbox/inboxUtils.js';
import WhatsAppText from './ui/WhatsAppText.jsx';

export default function WhatsAppPreview({
  recipient,
  deviceName,
  message,
  file,
  subtitle = 'Live Message Preview',
}) {
  const [mediaUrl, setMediaUrl] = useState(null);
  const fileKind = useMemo(() => detectLocalMediaKind(file), [file]);

  useEffect(() => {
    if (!file || (fileKind !== 'image' && fileKind !== 'video' && fileKind !== 'audio')) {
      setMediaUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setMediaUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, fileKind]);

  const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isDoc = Boolean(file && fileKind === 'document');

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 dark:border-zinc-800 shadow-sm bg-white dark:bg-zinc-900">
      {/* Phone Chat Header */}
      <div className="bg-emerald-700 dark:bg-zinc-800 text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-8 w-8 rounded-full bg-white/20 flex items-center justify-center text-xs font-bold shrink-0">
            {(recipient || 'C').slice(-2)}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold truncate">
              {recipient ? String(recipient).trim() : 'Customer'}
            </div>
            <div className="text-[11px] text-emerald-100/90 dark:text-zinc-400 truncate">
              via {deviceName || 'WhatsApp Device'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3 text-white/80">
          <Video size={15} />
          <Phone size={14} />
        </div>
      </div>

      {/* Chat Canvas */}
      <div className="wa-wallpaper p-4 min-h-[260px] flex flex-col justify-between gap-4">
        <div className="flex justify-center">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-white/80 dark:bg-zinc-900/80 text-slate-600 dark:text-zinc-400 shadow-2xs">
            {subtitle}
          </span>
        </div>

        <div className="flex justify-end">
          <div className="max-w-[88%] rounded-2xl rounded-tr-sm bg-[#d9fdd3] dark:bg-emerald-900/90 text-slate-900 dark:text-zinc-100 shadow-xs overflow-hidden">
            {fileKind === 'image' && mediaUrl && (
              <div className="p-1.5 pb-0">
                <img
                  src={mediaUrl}
                  alt="Attachment preview"
                  className="w-full max-h-48 object-cover rounded-xl"
                />
              </div>
            )}

            {fileKind === 'video' && mediaUrl && (
              <div className="p-1.5 pb-0">
                <video
                  src={mediaUrl}
                  controls
                  className="w-full max-h-48 rounded-xl bg-black"
                />
              </div>
            )}

            {fileKind === 'audio' && mediaUrl && (
              <div className="p-2 pb-0">
                <audio src={mediaUrl} controls className="w-full h-9" />
              </div>
            )}

            {isDoc && (
              <div className="m-1.5 mb-0 p-2.5 rounded-xl bg-black/5 dark:bg-black/25 flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                  <FileText size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{file.name}</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400">
                    {(file.size / 1024).toFixed(1)} KB
                  </div>
                </div>
              </div>
            )}

            <div className="px-3 py-2">
              <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                {message?.trim() ? (
                  <WhatsAppText text={message} />
                ) : (
                  <span className="italic opacity-60">
                    Your WhatsApp message will appear here...
                  </span>
                )}
              </p>
              <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-slate-500 dark:text-emerald-200/80">
                <span>{timeStr}</span>
                <CheckCheck size={13} className="text-sky-500 dark:text-sky-400" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
