import React, { useEffect, useState } from 'react';
import { X, MessageSquarePlus } from 'lucide-react';
import CountryPhoneInput from '../ui/CountryPhoneInput.jsx';
import Button from '../ui/Button.jsx';
import { parseClientPhone } from '../../lib/countries.js';

export default function NewChatModal({ open, devices = [], onClose, onStartChat }) {
  const connectedDevices = devices.filter((d) => d.status === 'connected');
  const [deviceId, setDeviceId] = useState('');
  const [country, setCountry] = useState('BD');
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');

  useEffect(() => {
    if (open) {
      const first = connectedDevices[0] || devices[0];
      setDeviceId(first?.id || '');
      setPhone('');
      setName('');
    }
  }, [open]);

  if (!open) return null;

  const parsed = parseClientPhone(phone, country);
  const canStart = Boolean(deviceId && (parsed?.valid || parsed?.possible));

  function handleSubmit(e) {
    e.preventDefault();
    if (!canStart) return;
    const digits = (parsed.e164 || phone).replace(/\D/g, '');
    const dev = devices.find((d) => d.id === deviceId);
    onStartChat({
      deviceId,
      deviceName: dev?.name || 'Device',
      recipient: digits,
      recipientName: name.trim() || null,
    });
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-zinc-800 flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquarePlus size={17} className="text-emerald-500" />
            Start New WhatsApp Chat
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 dark:text-zinc-400 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Send from WhatsApp line
            </label>
            <select
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              required
              className="w-full h-10 px-3 rounded-xl text-sm bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.phone ? `(+${d.phone})` : ''} — {d.status}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Recipient WhatsApp number
            </label>
            <CountryPhoneInput
              country={country}
              onCountryChange={setCountry}
              value={phone}
              onChange={setPhone}
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Contact label (optional)
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Customer Rahim"
              className="w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 border border-slate-200 dark:border-zinc-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/25 focus:border-emerald-500"
            />
          </div>

          <div className="pt-1 flex items-center justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!canStart}>
              Open Chat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
