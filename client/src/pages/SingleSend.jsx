import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  UploadCloud,
  X,
  FileText,
  Image as ImageIcon,
  Smartphone,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatPhone } from '../lib/format.js';
import { parseClientPhone, isoToFlag } from '../lib/countries.js';
import { Card, CardHeader, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import CountryPhoneInput from '../components/ui/CountryPhoneInput.jsx';
import LocalMediaPreview from '../components/ui/LocalMediaPreview.jsx';
import WhatsAppPreview from '../components/WhatsAppPreview.jsx';

export default function SingleSend({ devices, onSent, notify }) {
  const connected = devices.filter((d) => d.status === 'connected');
  const [deviceId, setDeviceId] = useState(connected[0]?.id || devices[0]?.id || '');
  const [country, setCountry] = useState('BD');
  const [to, setTo] = useState('');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState(null);
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState(null);
  const [templates, setTemplates] = useState([]);
  const textareaRef = useRef(null);

  useEffect(() => {
    apiRequest('/api/templates')
      .then((res) => setTemplates(res.templates || []))
      .catch(() => {});
  }, []);

  const selectedDeviceId = deviceId || connected[0]?.id || devices[0]?.id || '';
  const selectedDevice = devices.find((d) => d.id === selectedDeviceId);
  const liveParsed = parseClientPhone(to, country);

  function insertLinePrefix(prefix, numbered = false) {
    const el = textareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prev && !prev.endsWith('\n') ? '\n' : ''}${prefix}item`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const lineStart = message.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = message.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? message.length : lineEndIdx;
    const block = message.slice(lineStart, lineEnd);
    const lines = block.split('\n');
    const updated = lines
      .map((line, idx) => `${numbered ? `${idx + 1}. ` : prefix}${line || 'item'}`)
      .join('\n');
    const next = `${message.slice(0, lineStart)}${updated}${message.slice(lineEnd)}`;
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart, lineStart + updated.length);
    });
  }

  function appendFormat(wrapper) {
    const el = textareaRef.current;
    if (!el) {
      setMessage((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${wrapper}text${wrapper}`);
      return;
    }
    const start = el.selectionStart ?? message.length;
    const end = el.selectionEnd ?? message.length;
    const selected = message.slice(start, end) || 'text';
    const next = `${message.slice(0, start)}${wrapper}${selected}${wrapper}${message.slice(end)}`;
    setMessage(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + wrapper.length, start + wrapper.length + selected.length);
    });
  }

  async function handleVerifyNumber() {
    if (!selectedDeviceId) return notify('Connect a WhatsApp device first.', 'error');
    if (!to.trim()) return notify('Enter a phone number to verify.', 'error');

    setChecking(true);
    setCheckResult(null);
    try {
      const res = await apiRequest('/api/messages/check-number', {
        method: 'POST',
        body: {
          deviceId: selectedDeviceId,
          phone: to,
          defaultCountry: country,
        },
      });
      setCheckResult(res);
      if (res.existsOnWhatsApp) {
        notify(`${res.international || res.e164} is active on WhatsApp!`, 'success');
      } else {
        notify(res.error || 'Number is not registered on WhatsApp.', 'error');
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setChecking(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!selectedDeviceId) {
      return notify('Please add and connect a WhatsApp device first.', 'error');
    }

    setSending(true);
    try {
      const fd = new FormData();
      fd.append('deviceId', selectedDeviceId);
      fd.append('to', to);
      fd.append('defaultCountry', country);
      fd.append('message', message);
      if (file) fd.append('media', file);

      await apiRequest('/api/messages/send', { method: 'POST', body: fd });
      notify('Message delivered!', 'success');
      setMessage('');
      setFile(null);
      setCheckResult(null);
      onSent?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
          Quick Send (Worldwide)
        </h2>
        <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
          Send instant text, images, or PDF documents to any WhatsApp number in any country worldwide.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Card className="lg:col-span-7">
          <CardHeader
            title="Compose Message"
            description="Supports all 240+ countries with automatic E.164 normalization & WhatsApp JID resolution"
          />
          <CardBody className="pt-2">
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Visual Device Selector */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-2">
                  From Device
                </label>
                {!devices.length ? (
                  <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                    No devices configured yet. Go to <strong>Devices & QR</strong> to link a WhatsApp number.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {devices.map((d) => {
                      const active = selectedDeviceId === d.id;
                      const online = d.status === 'connected';
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => setDeviceId(d.id)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium border transition-all cursor-pointer ${
                            active
                              ? 'bg-emerald-50 border-emerald-500 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500 dark:text-emerald-200'
                              : 'bg-white dark:bg-zinc-950 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className={`h-2 w-2 rounded-full ${
                              online ? 'bg-emerald-500' : 'bg-slate-400'
                            }`}
                          />
                          <Smartphone size={13} />
                          <span>{d.name}</span>
                          {d.phone && (
                            <span className="font-mono text-[11px] opacity-70">
                              {formatPhone(d.phone)}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Worldwide Phone Input + Verify Button */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Recipient Phone Number (Any Country)
                  </label>
                  <button
                    type="button"
                    onClick={handleVerifyNumber}
                    disabled={checking || !to.trim()}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-40 cursor-pointer"
                  >
                    {checking ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <ShieldCheck size={12} />
                    )}
                    Verify on WhatsApp
                  </button>
                </div>

                <CountryPhoneInput
                  country={country}
                  onCountryChange={(c) => {
                    setCountry(c);
                    setCheckResult(null);
                  }}
                  value={to}
                  onChange={(v) => {
                    setTo(v);
                    setCheckResult(null);
                  }}
                  placeholder="Paste +1 415 555 2671, +44..., or local number"
                  required
                />

                {checkResult && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <Badge
                      tone={checkResult.existsOnWhatsApp ? 'green' : 'red'}
                      label={
                        checkResult.existsOnWhatsApp
                          ? `${checkResult.country ? `${isoToFlag(checkResult.country)} ` : ''}Active on WhatsApp (${checkResult.international || checkResult.e164})`
                          : checkResult.error || 'Not registered on WhatsApp'
                      }
                      dot
                    />
                  </div>
                )}
              </div>

              {/* Message Textarea */}
              <div>
                {templates.length > 0 && (
                  <div className="mb-2.5">
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const found = templates.find((t) => String(t.id) === e.target.value);
                        if (found) setMessage(found.body);
                        e.target.value = '';
                      }}
                      className="w-full h-9 px-3 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500"
                    >
                      <option value="">Insert saved template...</option>
                      {templates.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Message / Caption
                  </label>
                  <div className="flex items-center gap-1 text-[11px]">
                    <button
                      type="button"
                      onClick={() => appendFormat('*')}
                      title="Bold (*text*)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() => appendFormat('_')}
                      title="Italic (_text_)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 italic hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      I
                    </button>
                    <button
                      type="button"
                      onClick={() => appendFormat('~')}
                      title="Strikethrough (~text~)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 line-through hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      S
                    </button>
                    <button
                      type="button"
                      onClick={() => appendFormat('`')}
                      title="Inline Code (`text`)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-mono hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      &lt;/&gt;
                    </button>
                    <button
                      type="button"
                      onClick={() => insertLinePrefix('- ')}
                      title="Bulleted List (- item)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      • List
                    </button>
                    <button
                      type="button"
                      onClick={() => insertLinePrefix('1. ', true)}
                      title="Numbered List (1. item)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-semibold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      1.
                    </button>
                    <button
                      type="button"
                      onClick={() => insertLinePrefix('> ')}
                      title="Quote (> text)"
                      className="px-2 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 font-bold hover:bg-slate-200 dark:hover:bg-zinc-700 cursor-pointer"
                    >
                      &gt;
                    </button>
                    <span className="text-slate-400 dark:text-zinc-500 ml-1 tabular-nums">
                      {message.length} chars
                    </span>
                  </div>
                </div>
                <textarea
                  ref={textareaRef}
                  rows={5}
                  className="w-full p-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 resize-y"
                  placeholder="Write your WhatsApp message..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                />
              </div>

              {/* Dropzone Attachment */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  Attachment (Optional · Max 16MB)
                </label>
                {file ? (
                  <LocalMediaPreview file={file} onRemove={() => setFile(null)} />
                ) : (
                  <label className="flex flex-col items-center justify-center gap-1.5 p-5 rounded-xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/60 dark:bg-zinc-950/50 hover:border-emerald-500 dark:hover:border-emerald-500/70 transition-colors cursor-pointer text-center">
                    <UploadCloud size={22} className="text-slate-400" />
                    <span className="text-xs font-medium text-slate-700 dark:text-zinc-300">
                      Click to attach Image, Video, Audio, PDF, or ZIP
                    </span>
                    <span className="text-[11px] text-slate-400">
                      JPG, PNG, WEBP, MP4, MP3/OGG, PDF, DOC, XLS, CSV (up to 16MB)
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.zip"
                      onClick={(e) => {
                        e.target.value = '';
                      }}
                      onChange={(e) => {
                        const picked = e.target.files?.[0] || null;
                        if (picked) setFile(picked);
                      }}
                    />
                  </label>
                )}
              </div>

              <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={sending}>
                <Send size={15} />
                {sending ? 'Sending...' : 'Send WhatsApp Message'}
              </Button>
            </form>
          </CardBody>
        </Card>

        {/* Live Phone Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-22">
          <WhatsAppPreview
            recipient={liveParsed?.international || to}
            deviceName={selectedDevice?.name}
            message={message}
            file={file}
          />
        </div>
      </div>
    </div>
  );
}
