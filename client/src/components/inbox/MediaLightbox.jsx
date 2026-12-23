import React, { useEffect, useState } from 'react';
import { X, Download, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { getMediaUrl } from '../../lib/api.js';
import { getInitials } from '../../lib/format.js';
import { formatWhatsAppBubbleTime, formatDateSeparator, getAvatarPalette } from './inboxUtils.js';

export default function MediaLightbox({ item, onClose }) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    if (!item) return undefined;
    setZoom(1);
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [item, onClose]);

  if (!item?.message) return null;

  const { message, senderLabel } = item;
  const previewUrl = getMediaUrl(message.id, false);
  const downloadUrl = getMediaUrl(message.id, true);
  const isVideo = message.mediaType === 'video';
  const name = message.mediaOriginalName || `${message.mediaType} attachment`;

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/95 backdrop-blur-sm flex flex-col select-none"
      onClick={onClose}
    >
      <div
        className="h-14 px-4 flex items-center justify-between gap-3 bg-zinc-900/90 border-b border-zinc-800 text-zinc-100 shrink-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`h-9 w-9 rounded-full text-xs font-semibold flex items-center justify-center shrink-0 ${getAvatarPalette(
              senderLabel,
            )}`}
          >
            {getInitials(senderLabel)}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium truncate">{senderLabel}</div>
            <div className="text-[11px] text-zinc-400 truncate">
              {formatDateSeparator(message.createdAt)} at{' '}
              {formatWhatsAppBubbleTime(message.createdAt)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {!isVideo && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Zoom out"
              >
                <ZoomOut size={18} />
              </button>
              {zoom !== 1 && (
                <button
                  type="button"
                  onClick={() => setZoom(1)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                  title="Reset zoom"
                >
                  <RotateCcw size={16} />
                </button>
              )}
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
                title="Zoom in"
              >
                <ZoomIn size={18} />
              </button>
            </>
          )}

          <a
            href={downloadUrl}
            download
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors"
            title="Download"
          >
            <Download size={18} />
          </a>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Close (Esc)"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-auto flex items-center justify-center p-4">
        {isVideo ? (
          <video
            controls
            autoPlay
            src={previewUrl}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[80vh] max-w-[92vw] rounded-xl shadow-2xl bg-black"
          />
        ) : (
          <img
            src={previewUrl}
            alt={name}
            onClick={(e) => e.stopPropagation()}
            style={{ transform: `scale(${zoom})` }}
            className="max-h-[80vh] max-w-[92vw] object-contain rounded-lg shadow-2xl transition-transform duration-150"
          />
        )}
      </div>

      {message.body && (
        <div
          className="px-6 py-3.5 bg-zinc-900/95 border-t border-zinc-800 text-center text-sm text-zinc-100 max-w-3xl mx-auto w-full rounded-t-xl"
          onClick={(e) => e.stopPropagation()}
        >
          {message.body}
        </div>
      )}
    </div>
  );
}
