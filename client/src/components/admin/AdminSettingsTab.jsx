import React, { useEffect, useState } from 'react';
import { Save, Megaphone, UserCheck } from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { Card, CardHeader, CardBody } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Switch from '../ui/Switch.jsx';

const TONE_PREVIEW = {
  info: 'bg-sky-50 border-sky-200 text-sky-900 dark:bg-sky-950/50 dark:border-sky-800/70 dark:text-sky-200',
  warning: 'bg-amber-50 border-amber-200 text-amber-900 dark:bg-amber-950/50 dark:border-amber-800/70 dark:text-amber-200',
  success: 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-200',
  danger: 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/50 dark:border-rose-800/70 dark:text-rose-200',
};

export default function AdminSettingsTab({ onPlatformConfigChange, notify }) {
  const [plans, setPlans] = useState([]);
  const [settings, setSettings] = useState({
    allowSignups: true,
    defaultPlanSlug: 'free',
    announcementEnabled: false,
    announcementText: '',
    announcementTone: 'info',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    Promise.all([
      apiRequest('/api/admin/settings'),
      apiRequest('/api/admin/plans'),
    ])
      .then(([s, p]) => {
        if (s.settings) setSettings(s.settings);
        setPlans((p.plans || []).filter((x) => x.isActive));
      })
      .catch((err) => notify(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [notify]);

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: {
          allowSignups: settings.allowSignups,
          defaultPlanSlug: settings.defaultPlanSlug,
          announcementEnabled: settings.announcementEnabled,
          announcementText: settings.announcementText,
          announcementTone: settings.announcementTone,
        },
      });
      setSettings(res.settings);
      onPlatformConfigChange?.(res.settings);
      notify('Platform settings saved!', 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <Card className="p-8 text-center text-xs text-slate-500">Loading settings...</Card>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        {/* Onboarding & Access */}
      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <UserCheck size={15} className="text-emerald-500" />
              Registration & Onboarding
            </span>
          }
          description="Control whether new users can self-register and which tier they start on"
        />
        <CardBody className="pt-2 space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Allow Public Signups
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Disable this to switch to invite-only mode (admins can still provision tenants manually).
              </p>
            </div>
            <Switch
              checked={settings.allowSignups}
              onChange={(v) => setSettings((s) => ({ ...s, allowSignups: v }))}
              label="Allow public signups"
            />
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
              Default Plan for New Signups
            </label>
            <select
              className="w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
              value={settings.defaultPlanSlug}
              onChange={(e) => setSettings((s) => ({ ...s, defaultPlanSlug: e.target.value }))}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.name} ({p.slug})
                </option>
              ))}
            </select>
          </div>
        </CardBody>
      </Card>

      {/* Global Announcement Banner */}
      <Card>
        <CardHeader
          title={
            <span className="inline-flex items-center gap-2">
              <Megaphone size={15} className="text-emerald-500" />
              Global Announcement Banner
            </span>
          }
          description="Broadcast maintenance alerts, promos, or system updates across all tenant dashboards"
        />
        <CardBody className="pt-2 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                Show Global Banner
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Displays a highlighted notice bar at the top of every workspace.
              </p>
            </div>
            <Switch
              checked={settings.announcementEnabled}
              onChange={(v) => setSettings((s) => ({ ...s, announcementEnabled: v }))}
              label="Show global announcement banner"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Banner Message
              </label>
              <input
                className="w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                placeholder="e.g. Scheduled WhatsApp gateway upgrade tonight at 2:00 AM UTC."
                maxLength={300}
                value={settings.announcementText}
                onChange={(e) => setSettings((s) => ({ ...s, announcementText: e.target.value }))}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                Banner Style
              </label>
              <select
                className="w-full h-10 px-3.5 rounded-xl text-sm bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-emerald-500"
                value={settings.announcementTone}
                onChange={(e) => setSettings((s) => ({ ...s, announcementTone: e.target.value }))}
              >
                <option value="info">Info (Blue)</option>
                <option value="success">Promo / Success (Green)</option>
                <option value="warning">Maintenance (Amber)</option>
                <option value="danger">Urgent Alert (Red)</option>
              </select>
            </div>
          </div>

          {settings.announcementText?.trim() && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Live Preview
              </div>
              <div
                className={`px-4 py-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 ${
                  TONE_PREVIEW[settings.announcementTone] || TONE_PREVIEW.info
                }`}
              >
                <Megaphone size={14} className="shrink-0" />
                <span>{settings.announcementText}</span>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
      </div>

      <Button type="submit" size="lg" disabled={saving}>
        <Save size={15} /> {saving ? 'Saving Settings...' : 'Save Platform Settings'}
      </Button>
    </form>
  );
}
