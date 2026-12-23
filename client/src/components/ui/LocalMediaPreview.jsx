import React, { useEffect, useMemo, useState } from 'react';
import { X, ExternalLink, Maximize2, Play } from 'lucide-react';
import {
  detectLocalMediaKind,
  formatFileSize,
  getFileExtensionMeta,
} from '../inbox/inboxUtils.js';

export default function LocalMediaPreview({ file, onRemove, className = '' }) {
  const [previewUrl, setPreviewUrl] = useState(null);
  const [fallbackDataUrl, setFallbackDataUrl] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const fileKind = useMemo(() => detectLocalMediaKind(file), [file]);
  const fileMeta = useMemo(
    () => (file ? getFileExtensionMeta(file.name) : null),
    [file],
  );
  const isPdf = Boolean(
    file &&
      (file.type === 'application/pdf' ||
        String(file.name || '').toLowerCase().endsWith('.pdf')),
  );

  useEffect(() => {
    setFallbackDataUrl(null);
    setExpanded(false);
    if (!file) {
      setPreviewUrl(null);
      return undefined;
    }

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  if (!file) return null;

  const activeImgSrc = fallbackDataUrl || previewUrl;

  function handleImageError() {
    if (fallbackDataUrl || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFallbackDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  return (
    <>
      <div
        className={`w-full max-w-md rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-2 flex items-center gap-3 shadow-xs ${className}`}
      >
        {/* Left Compact Visual Thumbnail / Icon */}
        {fileKind === 'image' && activeImgSrc ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="relative h-14 w-14 rounded-lg overflow-hidden bg-black/10 shrink-0 group cursor-pointer ring-1 ring-black/5 dark:ring-white/10"
            title="Click to zoom preview"
          >
            <img
              src={activeImgSrc}
              alt={file.name}
              onError={handleImageError}
              className="h-full w-full object-cover block"
            />
            <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
              <Maximize2 size={14} />
            </span>
          </button>
        ) : fileKind === 'video' && previewUrl ? (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="relative h-14 w-20 rounded-lg overflow-hidden bg-black shrink-0 group cursor-pointer ring-1 ring-white/10"
            title="Click to preview video"
          >
            <video
              src={previewUrl}
              muted
              playsInline
              preload="metadata"
              className="h-full w-full object-cover block opacity-90"
            />
            <span className="absolute inset-0 bg-black/30 group-hover:bg-black/45 transition-colors flex items-center justify-center text-white">
              <Play size={16} fill="currentColor" className="ml-0.5" />
            </span>
          </button>
        ) : fileKind === 'audio' && previewUrl ? (
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-zinc-100 truncate">
              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 shrink-0">
                Audio
              </span>
              <span className="truncate">{file.name}</span>
            </div>
            <audio src={previewUrl} controls className="w-full h-8" />
          </div>
        ) : (
          <div
            className={`h-12 w-10 rounded-lg text-[10px] font-extrabold flex items-center justify-center shrink-0 ${
              fileMeta?.badgeBg || 'bg-slate-600 text-white'
            }`}
          >
            {fileMeta?.ext || 'FILE'}
          </div>
        )}

        {/* Middle Metadata (for non-audio) */}
        {fileKind !== 'audio' && (
          <div className="flex-1 min-w-0">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
              {file.name}
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400">
              <span className="uppercase font-semibold text-[10px] text-emerald-600 dark:text-emerald-400">
                {fileKind}
              </span>
              <span>·</span>
              <span className="tabular-nums">{formatFileSize(file.size)}</span>
              {isPdf && previewUrl && (
                <>
                  <span>·</span>
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 hover:underline font-medium"
                  >
                    Preview <ExternalLink size={10} />
                  </a>
                </>
              )}
            </div>
          </div>
        )}

        {/* Right Remove Button */}
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-200/70 hover:text-slate-800 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 shrink-0 cursor-pointer transition-colors"
            title="Remove attachment"
            aria-label="Remove attachment"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {/* Click-to-Zoom Modal for Image / Video */}
      {expanded && (activeImgSrc || previewUrl) && (
        <div
          className="fixed inset-0 z-50 bg-zinc-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setExpanded(false)}
        >
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-zinc-900 text-zinc-200 hover:bg-zinc-800 cursor-pointer"
            aria-label="Close preview"
          >
            <X size={20} />
          </button>
          {fileKind === 'video' ? (
            <video
              src={previewUrl}
              controls
              autoPlay
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82vh] max-w-[92vw] rounded-xl bg-black shadow-2xl"
            />
          ) : (
            <img
              src={activeImgSrc}
              alt={file.name}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[82vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
            />
          )}
        </div>
      )}
    </>
  );
}
