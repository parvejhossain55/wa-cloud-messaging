import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Smartphone } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import Modal from './ui/Modal.jsx';
import Button from './ui/Button.jsx';
import Badge from './ui/Badge.jsx';

export default function QrModal({ device, liveQr, liveStatus, onClose }) {
  const [qr, setQr] = useState(liveQr || null);
  const [status, setStatus] = useState(liveStatus || device?.status || 'connecting');

  useEffect(() => {
    if (liveQr) setQr(liveQr);
  }, [liveQr]);

  useEffect(() => {
    if (liveStatus) setStatus(liveStatus);
  }, [liveStatus]);

  useEffect(() => {
    if (!device) return;
    let cancelled = false;
    apiRequest(`/api/devices/${device.id}/qr`)
      .then((data) => {
        if (cancelled) return;
        if (data.qrDataUrl) setQr(data.qrDataUrl);
        if (data.status) setStatus(data.status);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [device]);

  return (
    <Modal
      open={Boolean(device)}
      onClose={onClose}
      title={device ? `Link WhatsApp — ${device.name}` : ''}
      subtitle="Scan with the WhatsApp mobile app to pair this session"
      maxWidth="max-w-md"
    >
      {status === 'connected' ? (
        <div className="flex flex-col items-center text-center py-6">
          <div className="h-16 w-16 rounded-2xl bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
            <CheckCircle2 size={36} />
          </div>
          <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Device Connected!
          </h4>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-xs">
            Your WhatsApp session is active and synced to PostgreSQL. You can start sending messages now.
          </p>
          <Button onClick={onClose} className="mt-6 w-full sm:w-auto">
            Done
          </Button>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex justify-center">
            <Badge status={status} dot pulse={status !== 'disconnected'} />
          </div>

          <div className="flex justify-center">
            {qr ? (
              <div className="p-3.5 bg-white rounded-2xl border-2 border-emerald-500/30 shadow-md">
                <img
                  src={qr}
                  alt="WhatsApp QR Code"
                  className="w-56 h-56 sm:w-64 sm:h-64 object-contain rounded-lg"
                />
              </div>
            ) : (
              <div className="w-60 h-60 rounded-2xl bg-slate-50 dark:bg-zinc-950 border border-dashed border-slate-300 dark:border-zinc-700 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-zinc-400">
                <Loader2 size={28} className="animate-spin text-emerald-600 dark:text-emerald-400" />
                <span className="text-xs font-medium">Generating fresh QR code...</span>
              </div>
            )}
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800 space-y-2 text-xs text-slate-600 dark:text-zinc-400">
            <div className="font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
              <Smartphone size={14} className="text-emerald-600 dark:text-emerald-400" />
              How to pair
            </div>
            <ol className="list-decimal list-inside space-y-1">
              <li>Open WhatsApp on your phone</li>
              <li>
                Go to <strong>Settings → Linked Devices → Link a Device</strong>
              </li>
              <li>Point your camera at this QR code (auto-refreshes every ~20s)</li>
            </ol>
          </div>
        </div>
      )}
    </Modal>
  );
}
