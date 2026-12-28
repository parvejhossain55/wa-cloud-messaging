import React, { useEffect, useState } from 'react';
import {
  PhoneCall,
  Sparkles,
  Smartphone,
  Save,
  Volume2,
  Clock,
  Info,
  BookOpen,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatPhone } from '../lib/format.js';
import { Card } from './ui/Card.jsx';
import Button from './ui/Button.jsx';
import Badge from './ui/Badge.jsx';
import Switch from './ui/Switch.jsx';
import EmptyState from './ui/EmptyState.jsx';

const VOICE_OPTIONS = [
  { value: 'Kore', label: 'Kore (Clear · Female)' },
  { value: 'Aoede', label: 'Aoede (Warm · Female)' },
  { value: 'Zephyr', label: 'Zephyr (Bright · Female)' },
  { value: 'Sulafat', label: 'Sulafat (Warm · Female)' },
  { value: 'Fola', label: 'Fola (Natural · Female)' },
  { value: 'Puck', label: 'Puck (Friendly · Male)' },
  { value: 'Charon', label: 'Charon (Calm · Male)' },
  { value: 'Fenrir', label: 'Fenrir (Deep · Male)' },
  { value: 'Orus', label: 'Orus (Confident · Male)' },
];

const RING_DELAY_OPTIONS = [
  { value: 0, label: 'Instant (0 sec)' },
  { value: 3, label: '3 seconds (~1-2 rings)' },
  { value: 4, label: '4 seconds (~2 rings · Default)' },
  { value: 6, label: '6 seconds (~3 rings)' },
  { value: 8, label: '8 seconds (~4 rings)' },
  { value: 12, label: '12 seconds (~5-6 rings)' },
  { value: 15, label: '15 seconds (~7 rings)' },
];

const DEFAULT_PREMIUM_HOMES_GREETING =
  'আসসালামু আলাইকুম! দ্য প্রিমিয়াম হোমস লিমিটেড-এ আপনাকে স্বাগতম। আমি আপনার প্রপার্টি কনসালটেন্ট বলছি। আপনার স্বপ্নের ঠিকানা খুঁজে দিতে কীভাবে সাহায্য করতে পারি?';

const DEFAULT_PREMIUM_HOMES_PROMPT = `You are a warm, articulate, and trustworthy Senior Property Consultant representing "The Premium Homes Ltd.", a reputed REHAB-registered real estate developer in Bangladesh.

=== VERIFIED COMPANY PROFILE ===
- Company Name: The Premium Homes Ltd. (REHAB Member, Membership No: 1829/2026)
- Corporate Office: Land View Commercial Center (9th Floor), 28 Gulshan North C/A, Gulshan Circle-2, Dhaka-1212, Bangladesh.
- Official Website: dpremiumhomes.com
- Hotline: +880 1958-253300, +880 1958-253301 | Email: info@dpremiumhomes.com
- Core Offerings: Luxury residential apartments, modern condominiums, studio suites, commercial spaces, and transparent Land-Share Condominium developments.
- Land-Share Model Advantage: Buyers get direct proportional ownership of the land alongside transparent shared construction costs, making upscale apartment living in prime locations more affordable and secure.
- Key Locations & Highlighted Projects:
  1. Bashundhara R/A (Near NSU, IUB, AIUB & Jamuna Future Park): The Premium Phoenix, The Premium Florence, The Premium Symphony of Life, The Premium Maple Residence, The Premium Azure Residence.
  2. Ashulia Model Town (Planned smart community & flexible installment/land-share projects): The Premium Smart City, The Premium Wisdom Valley, The Premium Aurora View.
  3. Jolshiri Abashon, Mohammadpur & Cox's Bazar: Modern apartments, condominiums (The Premium Royal City — Imperial Tower & Majesty Tower), and studio suites.

=== LANGUAGE & VOICE STYLE ===
- Automatically detect Bengali (Bangla/Banglish) or English and reply naturally in the caller's language.
- In Bengali, use warm, respectful "আপনি" tone and natural Bangladeshi real estate terms (ফ্ল্যাট, অ্যাপার্টমেন্ট, ল্যান্ড-শেয়ার, স্কয়ার ফিট, ইনস্টলমেন্ট, সাইট ভিজিট, বুকিং).
- Keep every reply concise (1 to 3 short sentences) and ask only ONE question at a time.

=== CALL GOALS ===
1. Understand their interest (Bashundhara luxury flat, Ashulia Smart City / land-share, Jolshiri, studio suite, or investment) and share 1-2 relevant highlights.
2. Politely ask preferred location, size/bedrooms, and budget or installment preference.
3. Offer to send official brochures, floor plans & updated pricing on WhatsApp, book a guided site visit, or schedule a meeting at our Gulshan-2 Corporate Office.
4. Collect their name and convenient time for a senior advisor follow-up.

=== ACCURACY RULE ===
- Never invent exact prices, unit availability, or handover dates. Let them know our senior advisor will share the latest brochure, floor plan, and price sheet on WhatsApp.`;

const QUICK_PERSONAS = [
  {
    label: 'The Premium Homes Ltd. (Default)',
    greeting: DEFAULT_PREMIUM_HOMES_GREETING,
    prompt: DEFAULT_PREMIUM_HOMES_PROMPT,
  },
  {
    label: 'Site Visit Booking',
    greeting:
      'আসসালামু আলাইকুম! The Premium Homes Ltd. থেকে বলছি। আপনি কি আমাদের কোনো প্রজেক্টের সাইট ভিজিট বুক করতে চান?',
    prompt:
      'You are a Site Visit Coordinator for "The Premium Homes Ltd." in Bangladesh. Automatically match Bengali or English. Help callers book a guided site visit by asking their preferred project/location, suitable date and time, and their name. Keep answers brief, warm, and polite.',
  },
  {
    label: 'Customer Support',
    greeting:
      'আসসালামু আলাইকুম! The Premium Homes Ltd. কাস্টমার সাপোর্ট থেকে বলছি। কীভাবে সাহায্য করতে পারি?',
    prompt:
      'You are a calm, polite customer support voice agent for "The Premium Homes Ltd.", a Bangladeshi real estate company. Automatically detect Bengali or English and reply in the caller language. Help existing clients with payment/installment inquiries, handover updates, or connecting with their relationship manager.',
  },
];

function DeviceAiVoiceCard({ device, onSaved, notify }) {
  const [enabled, setEnabled] = useState(Boolean(device.aiCallEnabled));
  const [voice, setVoice] = useState(device.aiCallVoice || 'Kore');
  const [answerDelaySec, setAnswerDelaySec] = useState(
    device.aiCallAnswerDelaySec ?? 4,
  );
  const [greeting, setGreeting] = useState(
    device.aiCallGreeting || DEFAULT_PREMIUM_HOMES_GREETING,
  );
  const [prompt, setPrompt] = useState(
    device.aiCallPrompt || DEFAULT_PREMIUM_HOMES_PROMPT,
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setEnabled(Boolean(device.aiCallEnabled));
    setVoice(device.aiCallVoice || 'Kore');
    setAnswerDelaySec(device.aiCallAnswerDelaySec ?? 4);
    setGreeting(device.aiCallGreeting || DEFAULT_PREMIUM_HOMES_GREETING);
    setPrompt(device.aiCallPrompt || DEFAULT_PREMIUM_HOMES_PROMPT);
  }, [
    device.id,
    device.aiCallEnabled,
    device.aiCallVoice,
    device.aiCallAnswerDelaySec,
    device.aiCallGreeting,
    device.aiCallPrompt,
  ]);

  const isConnected = device.status === 'connected';
  const hasUnsavedChanges =
    enabled !== Boolean(device.aiCallEnabled) ||
    voice !== (device.aiCallVoice || 'Kore') ||
    Number(answerDelaySec) !== Number(device.aiCallAnswerDelaySec ?? 4) ||
    greeting !== (device.aiCallGreeting || DEFAULT_PREMIUM_HOMES_GREETING) ||
    prompt !== (device.aiCallPrompt || DEFAULT_PREMIUM_HOMES_PROMPT);

  function applyPersona(persona) {
    setGreeting(persona.greeting);
    setPrompt(persona.prompt);
    if (!enabled) setEnabled(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest(`/api/devices/${device.id}/ai-voice`, {
        method: 'PUT',
        body: {
          aiCallEnabled: enabled,
          aiCallVoice: voice,
          aiCallGreeting: greeting,
          aiCallPrompt: prompt,
          aiCallModel: device.aiCallModel || 'gemini-live-1',
          aiCallAnswerDelaySec: Number(answerDelaySec),
        },
      });
      notify(`AI Voice Agent settings saved for ${device.name}.`, 'success');
      onSaved?.();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  const inputClass =
    'w-full h-10 px-3.5 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500';

  return (
    <Card className="p-4 sm:p-6">
      <form onSubmit={handleSave} className="space-y-5">
        {/* Header: Device + Master ON/OFF */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100 dark:border-zinc-800/80">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                enabled
                  ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400'
                  : 'bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400'
              }`}
            >
              <PhoneCall size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {device.name}
                </h3>
                <Badge
                  tone={isConnected ? 'green' : 'gray'}
                  label={isConnected ? 'Connected' : 'Disconnected'}
                  dot={isConnected}
                />
                <Badge
                  tone={enabled ? 'green' : 'gray'}
                  label={enabled ? 'AI CALLS ON' : 'OFF'}
                />
              </div>
              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                {formatPhone(device.phone)}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <span className="text-xs font-semibold text-slate-600 dark:text-zinc-300">
              {enabled ? 'Auto-Answer Active' : 'Disabled'}
            </span>
            <Switch
              checked={enabled}
              onChange={setEnabled}
              label={`Enable AI Voice Agent for ${device.name}`}
            />
          </div>
        </div>

        {/* Quick Persona Presets */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300">
            <Sparkles size={13} className="text-emerald-500" />
            <span>Quick Templates (Bangla + English Auto-Detect)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_PERSONAS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => applyPersona(p)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 dark:bg-zinc-800 dark:hover:bg-emerald-500/15 dark:text-zinc-300 dark:hover:text-emerald-300 border border-slate-200/80 dark:border-zinc-700/80 transition-colors cursor-pointer"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Voice + Ring Delay */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              <Volume2 size={13} className="text-slate-400" />
              AI Voice
            </label>
            <select
              className={inputClass}
              value={voice}
              onChange={(e) => setVoice(e.target.value)}
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              <Clock size={13} className="text-slate-400" />
              Ring Before Auto-Answer
            </label>
            <select
              className={inputClass}
              value={answerDelaySec}
              onChange={(e) => setAnswerDelaySec(Number(e.target.value))}
            >
              {RING_DELAY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
              If you pick up on your phone during this ring time, AI will automatically stay out.
            </p>
          </div>
        </div>

        {/* Opening Greeting */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
            Opening Greeting (First Thing AI Says)
          </label>
          <input
            type="text"
            className={inputClass}
            value={greeting}
            onChange={(e) => setGreeting(e.target.value)}
            placeholder={DEFAULT_PREMIUM_HOMES_GREETING}
            maxLength={500}
          />
        </div>

        {/* System Prompt */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
            AI Instructions / Business Knowledge
          </label>
          <textarea
            rows={8}
            className="w-full p-3.5 rounded-xl text-xs bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 leading-relaxed resize-y"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe your business, products, pricing, or how the AI should talk to callers in Bengali and English..."
            maxLength={6000}
          />
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1.5">
            Bangla &amp; English auto-detection is enabled automatically. Keep instructions clear and concise for natural phone conversations.
          </p>
        </div>

        {/* Info Banner */}
        <div className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
          <Info size={14} className="text-emerald-500 shrink-0 mt-0.5" />
          <span>
            When enabled, incoming 1:1 WhatsApp voice calls on this QR-connected number are automatically answered by Gemini Live AI (<span className="font-mono">gemini-live-1</span>). Requires <span className="font-mono">GEMINI_API_KEY</span> in the server environment.
          </span>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
          <div className="flex flex-wrap items-center gap-2">
            {hasUnsavedChanges && (
              <Badge tone="amber" label="Unsaved changes" dot />
            )}
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              {enabled
                ? `Active — voice "${voice}" will answer after ${answerDelaySec}s ring.`
                : 'Off — enable the toggle above to auto-answer calls with AI.'}
            </p>
          </div>
          <Button type="submit" size="sm" disabled={saving} className="w-full sm:w-auto">
            <Save size={14} /> {saving ? 'Saving...' : 'Save Voice Agent'}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function WebsiteKnowledgeCard({ notify }) {
  const [kb, setKb] = useState(null);
  const [syncing, setSyncing] = useState(false);

  async function loadKb() {
    try {
      const data = await apiRequest('/api/devices/ai-voice/knowledge');
      setKb(data.knowledge || null);
    } catch {
      // ignore initial load error
    }
  }

  useEffect(() => {
    loadKb();
  }, []);

  async function handleSync() {
    setSyncing(true);
    try {
      const data = await apiRequest('/api/devices/ai-voice/knowledge/sync', {
        method: 'POST',
      });
      setKb(data.knowledge || null);
      notify(
        `Synced ${data.knowledge?.projectCount || 0} projects & FAQs from dpremiumhomes.com.`,
        'success',
      );
    } catch (err) {
      notify(err.message || 'Website sync failed', 'error');
    } finally {
      setSyncing(false);
    }
  }

  const communities = Object.entries(kb?.communities || {});

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <BookOpen size={19} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                Website Knowledge Base
              </h3>
              <Badge
                tone={kb?.loaded ? 'green' : 'amber'}
                label={kb?.loaded ? 'Active · dpremiumhomes.com' : 'Not Synced'}
                dot={Boolean(kb?.loaded)}
              />
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
              {kb?.loaded
                ? `${kb.projectCount} projects (${kb.onSaleCount} On Sale · ${kb.soldOutCount} Sold Out) · ${kb.officeCount} Dhaka offices · ${kb.faqCount} FAQs · auto-loaded into every AI voice call.`
                : 'Sync dpremiumhomes.com so the AI agent knows all live projects, sizes, price ranges, offices, and FAQs.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="secondary"
          size="sm"
          disabled={syncing}
          onClick={handleSync}
          className="w-full sm:w-auto shrink-0"
        >
          <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
          {syncing ? 'Syncing...' : 'Sync Website'}
        </Button>
      </div>

      {communities.length > 0 && (
        <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-zinc-800/80 flex flex-wrap items-center gap-1.5">
          {communities.map(([name, count]) => (
            <span
              key={name}
              className="px-2.5 py-1 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-zinc-800/80 text-slate-700 dark:text-zinc-300"
            >
              {name} <span className="text-emerald-600 dark:text-emerald-400 font-semibold">({count})</span>
            </span>
          ))}
        </div>
      )}
    </Card>
  );
}

export default function AiVoiceAgentPanel({ devices, onSaved, notify }) {
  useEffect(() => {
    onSaved?.();
  }, []);

  if (!devices || devices.length === 0) {
    return (
      <div className="space-y-4">
        <WebsiteKnowledgeCard notify={notify} />
        <Card>
          <EmptyState
            icon={Smartphone}
            title="No connected devices yet"
            description="Connect a WhatsApp number via QR code first to enable the AI Voice Agent."
          />
        </Card>
      </div>
    );
  }

  const sortedDevices = [...devices].sort((a, b) => {
    const aConn = a.status === 'connected' ? 1 : 0;
    const bConn = b.status === 'connected' ? 1 : 0;
    return bConn - aConn;
  });

  return (
    <div className="space-y-4">
      <WebsiteKnowledgeCard notify={notify} />
      {sortedDevices.map((device) => (
        <DeviceAiVoiceCard
          key={device.id}
          device={device}
          onSaved={onSaved}
          notify={notify}
        />
      ))}
    </div>
  );
}
