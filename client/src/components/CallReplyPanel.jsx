import React, { useEffect, useState } from 'react';
import {
  PhoneOff,
  PhoneMissed,
  Smartphone,
  Save,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatPhone, toDatetimeLocal } from '../lib/format.js';
import { Card } from './ui/Card.jsx';
import Button from './ui/Button.jsx';
import Badge from './ui/Badge.jsx';
import Switch from './ui/Switch.jsx';
import EmptyState from './ui/EmptyState.jsx';
import WhatsAppText from './ui/WhatsAppText.jsx';

const QUICK_MESSAGES = [
  {
    label: 'Busy right now',
    text: "Sorry, I can't take your call right now. Please leave a message here and I'll reply soon.",
  },
  {
    label: 'In a meeting',
    text: "I'm in a meeting at the moment. Please text me your message here and I'll get back to you shortly.",
  },
  {
    label: 'Message only',
    text: 'This WhatsApp number is for messages only. Please send your query as a text message here.',
  },
];

const COOLDOWN_LABELS = {
  0: 'Every call',
  5: '5 min',
  15: '15 min',
  60: '1 hour',
  360: '6 hours',
  1440: '24 hours',
};

function DeviceCallReplyCard({ device, templates, onSaved, notify }) {
  const [enabled, setEnabled] = useState(Boolean(device.callReplyEnabled));
  const [autoReject, setAutoReject] = useState(Boolean(device.callAutoReject));
  const [replyOnMissed, setReplyOnMissed] = useState(Boolean(device.callReplyOnMissed));
  const [message, setMessage] = useState(device.callReplyMessage || '');
  const [startAt, setStartAt] = useState(toDatetimeLocal(device.callReplyStartAt));
  const [endAt, setEndAt] = useState(toDatetimeLocal(device.callReplyEndAt));
  const [cooldownMin, setCooldownMin] = useState(device.callReplyCooldownMin ?? 15);
  const [showMore, setShowMore] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(device.callReplyEnabled));
    setAutoReject(Boolean(device.callAutoReject));
    setReplyOnMissed(Boolean(device.callReplyOnMissed));
    setMessage(device.callReplyMessage || '');
    setStartAt(toDatetimeLocal(device.callReplyStartAt));
    setEndAt(toDatetimeLocal(device.callReplyEndAt));
    setCooldownMin(device.callReplyCooldownMin ?? 15);
  }, [
    device.id,
    device.callReplyEnabled,
    device.callAutoReject,
    device.callReplyOnMissed,
    device.callReplyMessage,
    device.callReplyStartAt,
    device.callReplyEndAt,
    device.callReplyCooldownMin,
  ]);

  function selectMode(isAuto) {
    setAutoReject(isAuto);
    if (!enabled) setEnabled(true);
  }

  function applyPreset(preset) {
    const now = new Date();
    if (preset === 'meeting') {
      const end = new Date(now.getTime() + 60 * 60 * 1000);
      setStartAt(toDatetimeLocal(now));
      setEndAt(toDatetimeLocal(end));
      setEnabled(true);
    } else if (preset === 'today') {
      const end = new Date(now);
      end.setHours(23, 59, 0, 0);
      setStartAt(toDatetimeLocal(now));
      setEndAt(toDatetimeLocal(end));
      setEnabled(true);
    } else {
      setStartAt('');
      setEndAt('');
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    if (enabled && !message.trim()) {
      notify('Please write a reply message first.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/devices/${device.id}/call-reply`, {
        method: 'PUT',
        body: {
          callReplyEnabled: enabled,
          callAutoReject: autoReject,
          callReplyOnMissed: replyOnMissed,
          callReplyMessage: message,
          callReplyStartAt: startAt ? new Date(startAt).toISOString() : null,
          callReplyEndAt: endAt ? new Date(endAt).toISOString() : null,
          callReplyCooldownMin: Number(cooldownMin),
        },
      });
      notify(`Call reply settings saved for ${device.name}.`, 'success');
      onSaved?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 dark:[color-scheme:dark]';

  const hasSchedule = Boolean(startAt || endAt);
  const moreSummary = [
    replyOnMissed ? 'Missed calls ON' : null,
    hasSchedule ? 'Scheduled' : null,
    `Cooldown: ${COOLDOWN_LABELS[cooldownMin] ?? `${cooldownMin}m`}`,
  ]
    .filter(Boolean)
    .join(' · ');

  const statusText = !enabled
    ? 'Off — turn on the switch above to start sending call replies.'
    : autoReject
      ? 'Active — incoming WhatsApp calls will be auto-rejected and replied to immediately.'
      : 'Active — replies automatically whenever you reject a WhatsApp call on your phone.';

  return (
    <Card className="p-4 sm:p-6">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Header: Device + Master ON/OFF */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-zinc-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                enabled
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              <PhoneOff size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {device.name}
                </h3>
                <Badge
                  tone={enabled ? 'green' : 'gray'}
                  label={enabled ? 'ON' : 'OFF'}
                  dot={enabled}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                {formatPhone(device.phone)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              {enabled ? 'Enabled' : 'Disabled'}
            </span>
            <Switch
              checked={enabled}
              onChange={setEnabled}
              label={`Enable call auto-reply for ${device.name}`}
            />
          </div>
        </div>

        {/* Step 1: Simple 2-Choice Mode Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300">
            1. When should the message be sent?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => selectMode(false)}
              className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                !autoReject
                  ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/10 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <PhoneMissed
                    size={15}
                    className={!autoReject ? 'text-emerald-500' : 'text-slate-400'}
                  />
                  When I cut / reject the call
                </span>
                {!autoReject && (
                  <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Your phone rings normally. If you decline the call, the message sends automatically.
              </p>
            </button>

            <button
              type="button"
              onClick={() => selectMode(true)}
              className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                autoReject
                  ? 'border-emerald-500 bg-emerald-500/10 dark:bg-emerald-500/10 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/60 hover:border-slate-300 dark:hover:border-zinc-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
                  <PhoneOff
                    size={15}
                    className={autoReject ? 'text-emerald-500' : 'text-slate-400'}
                  />
                  Auto-reject all calls
                </span>
                {autoReject && (
                  <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5 leading-relaxed">
                Incoming WhatsApp calls are declined automatically and the message sends right away.
              </p>
            </button>
          </div>
        </div>

        {/* Step 2: Message + 1-Tap Quick Starters */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
              2. Reply message
            </label>
            {templates.length > 0 && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const found = templates.find((t) => String(t.id) === e.target.value);
                  if (found) setMessage(found.body);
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

          {/* 1-tap quick message chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400 dark:text-zinc-500 mr-1">
              Quick fill:
            </span>
            {QUICK_MESSAGES.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => setMessage(item.text)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
              >
                {item.label}
              </button>
            ))}
          </div>

          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write the WhatsApp message to send when a call is rejected..."
            className="w-full p-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-y"
          />

          {message.trim() && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs text-slate-800 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 mb-1">
                Preview
              </div>
              <WhatsAppText text={message} />
            </div>
          )}
        </div>

        {/* Optional Advanced Settings (Collapsed by default) */}
        <div className="rounded-xl border border-slate-200/80 dark:border-zinc-800 overflow-hidden">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            className="w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-left bg-slate-50/80 dark:bg-zinc-950/50 hover:bg-slate-100/80 dark:hover:bg-zinc-900/80 transition-colors cursor-pointer"
          >
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
                <SlidersHorizontal size={13} className="text-slate-400" />
                More options
              </span>
              <span className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                ({moreSummary})
              </span>
            </div>
            {showMore ? (
              <ChevronUp size={15} className="text-slate-400 shrink-0" />
            ) : (
              <ChevronDown size={15} className="text-slate-400 shrink-0" />
            )}
          </button>

          {showMore && (
            <div className="p-3.5 sm:p-4 space-y-4 border-t border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-950/30">
              {/* Missed call + Cooldown row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/60 border border-slate-200/80 dark:border-zinc-800">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                      Also reply on missed calls
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      Send the reply if a call rings out unanswered.
                    </p>
                  </div>
                  <Switch
                    checked={replyOnMissed}
                    onChange={setReplyOnMissed}
                    label={`Reply on missed calls for ${device.name}`}
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-zinc-400 mb-1">
                    Don&apos;t repeat to same caller within
                  </label>
                  <select
                    value={cooldownMin}
                    onChange={(e) => setCooldownMin(Number(e.target.value))}
                    className={inputClass}
                  >
                    <option value={0}>No limit (every call)</option>
                    <option value={5}>5 minutes</option>
                    <option value={15}>15 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={360}>6 hours</option>
                    <option value={1440}>24 hours</option>
                  </select>
                </div>
              </div>

              {/* Optional Schedule */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Schedule (Optional)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => applyPreset('meeting')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
                    >
                      1h Meeting
                    </button>
                    <button
                      type="button"
                      onClick={() => applyPreset('today')}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 hover:bg-slate-200 dark:bg-zinc-800 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-200 cursor-pointer transition-colors"
                    >
                      Today
                    </button>
                    {hasSchedule && (
                      <button
                        type="button"
                        onClick={() => applyPreset('clear')}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-slate-500 hover:text-rose-500 cursor-pointer transition-colors"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                      From
                    </label>
                    <input
                      type="datetime-local"
                      value={startAt}
                      onChange={(e) => setStartAt(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                      Until
                    </label>
                    <input
                      type="datetime-local"
                      value={endAt}
                      onChange={(e) => setEndAt(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer: Plain-English Live Status + Save */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <p
            className={`text-xs ${
              enabled
                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                : 'text-slate-500 dark:text-zinc-400'
            }`}
          >
            {statusText}
          </p>
          <Button type="submit" size="sm" disabled={saving} className="w-full sm:w-auto shrink-0">
            <Save size={14} /> {saving ? 'Saving...' : 'Save'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

export default function CallReplyPanel({ devices, templates, onSaved, notify }) {
  if (!devices.length) {
    return (
      <Card>
        <EmptyState
          icon={Smartphone}
          title="No devices found"
          description="Connect a WhatsApp device first to set up Call Auto-Reply."
        />
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {devices.map((d) => (
        <DeviceCallReplyCard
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
