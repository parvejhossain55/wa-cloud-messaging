import React, { useState } from 'react';
import { CalendarClock, Smartphone, Save, Info } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatPhone } from '../lib/format.js';
import { Card } from './ui/Card.jsx';
import Button from './ui/Button.jsx';
import Badge from './ui/Badge.jsx';
import Switch from './ui/Switch.jsx';
import EmptyState from './ui/EmptyState.jsx';
import WhatsAppText from './ui/WhatsAppText.jsx';

function toDatetimeLocal(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function DeviceAwayCard({ device, templates, onSaved, notify }) {
  const [awayEnabled, setAwayEnabled] = useState(Boolean(device.awayEnabled));
  const [awayMessage, setAwayMessage] = useState(device.awayMessage || '');
  const [awayStartAt, setAwayStartAt] = useState(toDatetimeLocal(device.awayStartAt));
  const [awayEndAt, setAwayEndAt] = useState(toDatetimeLocal(device.awayEndAt));
  const [awayCooldownMin, setAwayCooldownMin] = useState(device.awayCooldownMin || 60);
  const [saving, setSaving] = useState(false);

  function applyPreset(preset) {
    const now = new Date();
    if (preset === 'meeting') {
      const end = new Date(now.getTime() + 60 * 60 * 1000);
      setAwayStartAt(toDatetimeLocal(now));
      setAwayEndAt(toDatetimeLocal(end));
      setAwayEnabled(true);
    } else if (preset === 'today') {
      const end = new Date(now);
      end.setHours(23, 59, 0, 0);
      setAwayStartAt(toDatetimeLocal(now));
      setAwayEndAt(toDatetimeLocal(end));
      setAwayEnabled(true);
    } else {
      setAwayStartAt('');
      setAwayEndAt('');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/api/devices/${device.id}/away`, {
        method: 'PUT',
        body: {
          awayEnabled,
          awayMessage,
          awayStartAt: awayStartAt ? new Date(awayStartAt).toISOString() : null,
          awayEndAt: awayEndAt ? new Date(awayEndAt).toISOString() : null,
          awayCooldownMin: Number(awayCooldownMin) || 60,
        },
      });
      notify(`Away reply saved for ${device.name}.`, 'success');
      onSaved?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 dark:[color-scheme:dark]';

  return (
    <Card className="p-5 sm:p-6">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Device Header + Toggle */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-zinc-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                awayEnabled
                  ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              <CalendarClock size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {device.name}
                </h3>
                <Badge
                  tone={awayEnabled ? 'amber' : 'gray'}
                  label={awayEnabled ? 'Active' : 'Off'}
                  dot={awayEnabled}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                {formatPhone(device.phone)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden sm:inline text-xs font-medium text-slate-500 dark:text-zinc-400">
              {awayEnabled ? 'Auto-reply ON' : 'Auto-reply OFF'}
            </span>
            <Switch
              checked={awayEnabled}
              onChange={setAwayEnabled}
              label={`Toggle away mode for ${device.name}`}
            />
          </div>
        </div>

        {/* Schedule Section */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              When are you away?
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => applyPreset('meeting')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
              >
                Meeting (1h)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('today')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
              >
                Leave Today
              </button>
              {(awayStartAt || awayEndAt) && (
                <button
                  type="button"
                  onClick={() => applyPreset('clear')}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-rose-500 cursor-pointer transition-colors"
                >
                  Clear dates
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                From (Optional)
              </label>
              <input
                type="datetime-local"
                value={awayStartAt}
                onChange={(e) => setAwayStartAt(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                Until (Optional)
              </label>
              <input
                type="datetime-local"
                value={awayEndAt}
                onChange={(e) => setAwayEndAt(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                Reply again after
              </label>
              <select
                value={awayCooldownMin}
                onChange={(e) => setAwayCooldownMin(Number(e.target.value))}
                className={inputClass}
              >
                <option value={15}>15 minutes</option>
                <option value={60}>1 hour</option>
                <option value={360}>6 hours</option>
                <option value={1440}>24 hours</option>
              </select>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-zinc-500">
            Leave dates blank to keep Away Mode active until you turn it off manually.
          </p>
        </div>

        {/* Message Section */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              Auto-Reply Message
            </label>
            {templates.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = templates.find((t) => String(t.id) === e.target.value);
                  if (found) setAwayMessage(found.body);
                  e.target.value = '';
                }}
                className="h-8 px-2.5 rounded-lg text-[11px] bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-emerald-500"
              >
                <option value="">Use saved template...</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            )}
          </div>
          <textarea
            rows={3}
            value={awayMessage}
            onChange={(e) => setAwayMessage(e.target.value)}
            placeholder="e.g. I'm currently out of office until Sunday. For urgent help, please call..."
            className="w-full p-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-y"
          />
          {awayMessage.trim() && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-800 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                What customers will see
              </div>
              <WhatsAppText text={awayMessage} />
            </div>
          )}
        </div>

        <div className="flex justify-end pt-1">
          <Button type="submit" size="sm" disabled={saving}>
            <Save size={14} /> {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function AwayModePanel({ devices, templates, onSaved, notify }) {
  if (!devices.length) {
    return (
      <Card>
        <EmptyState
          icon={Smartphone}
          title="No devices found"
          description="Connect a WhatsApp device first to configure Away / Out-of-Office auto-replies."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-slate-100/80 dark:bg-zinc-900/80 border border-slate-200/70 dark:border-zinc-800 text-xs text-slate-600 dark:text-zinc-400">
        <Info size={15} className="text-emerald-500 shrink-0 mt-0.5" />
        <span>
          Turn on <strong className="text-slate-800 dark:text-zinc-200">Away Mode</strong> when an
          employee is on leave or in a meeting. Customers automatically get one reply per cooldown
          window — no spam.
        </span>
      </div>

      {devices.map((d) => (
        <DeviceAwayCard
          key={d.id}
          device={d}
          templates={templates}
          onSaved={onSaved}
          notify={notify}
        />
      ))}
    </div>
  );
}
