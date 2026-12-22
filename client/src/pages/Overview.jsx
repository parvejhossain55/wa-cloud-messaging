import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Send,
  Inbox,
  Megaphone,
  QrCode,
  ArrowUpRight,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatDateShort, formatNumber, formatPhone } from '../lib/format.js';
import { Card, CardHeader, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import QuotaBar from '../components/ui/QuotaBar.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';

export default function Overview({ user, devices, billing, onNavigate, onOpenQr }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    apiRequest('/api/messages/stats').then(setStats).catch(() => {});
  }, [devices]);

  const daily = stats?.daily || [];
  const maxDaily = Math.max(
    1,
    ...daily.map((d) => Number(d.sent || 0) + Number(d.failed || 0)),
  );

  const kpis = [
    {
      label: 'Connected Devices',
      value: stats ? `${stats.devices.connected} / ${stats.devices.total}` : '—',
      sub: 'Live WhatsApp sessions',
      icon: Smartphone,
      accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
    },
    {
      label: 'Sent Today',
      value: stats ? formatNumber(stats.messages.sentToday) : '—',
      sub: stats ? `${formatNumber(stats.messages.totalSent)} all-time sent` : 'Loading...',
      icon: Send,
      accent: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
    },
    {
      label: 'Received Today',
      value: stats ? formatNumber(stats.messages.receivedToday) : '—',
      sub: 'Inbound customer replies',
      icon: Inbox,
      accent: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
    },
    {
      label: 'Active Campaigns',
      value: stats ? formatNumber(stats.campaigns.running) : '—',
      sub: stats ? `${formatNumber(stats.campaigns.total)} total campaigns` : 'Loading...',
      icon: Megaphone,
      accent: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'there'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Monitor connected WhatsApp numbers, campaign throughput, and monthly plan usage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="secondary" onClick={() => onNavigate('devices')}>
            <Smartphone size={15} />
            Devices
          </Button>
          <Button onClick={() => onNavigate('campaigns')}>
            <Megaphone size={15} />
            New Campaign
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(({ label, value, sub, icon: Icon, accent }) => (
          <Card
            key={label}
            className="p-5 hover:border-slate-300 dark:hover:border-zinc-700 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  {label}
                </div>
                <div className="font-display text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums">
                  {value}
                </div>
                <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-1">{sub}</div>
              </div>
              <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${accent}`}>
                <Icon size={19} />
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Main Analytics + Quota Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 7-Day Message Bar Chart */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader
            title="7-Day Message Throughput"
            description="Outbound sent vs failed volume over the past week"
            action={
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> Sent
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-rose-400" /> Failed
                </span>
              </div>
            }
          />
          <CardBody className="flex-1 flex flex-col justify-end pt-2">
            {!daily.length ? (
              <EmptyState
                icon={Send}
                title="No message volume yet"
                description="Send your first message or run a bulk campaign to see live 7-day analytics here."
                action={
                  <Button size="sm" onClick={() => onNavigate('single')}>
                    Send Test Message
                  </Button>
                }
              />
            ) : (
              <div className="h-52 flex items-end justify-between gap-2 sm:gap-4 pt-6">
                {daily.map((row) => {
                  const sent = Number(row.sent || 0);
                  const failed = Number(row.failed || 0);
                  const total = sent + failed;
                  const sentPct = Math.max(sent > 0 ? 6 : 0, Math.round((sent / maxDaily) * 100));
                  const failPct = Math.max(failed > 0 ? 6 : 0, Math.round((failed / maxDaily) * 100));
                  return (
                    <div
                      key={row.day}
                      className="flex-1 flex flex-col items-center gap-2 h-full group"
                    >
                      <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums opacity-80 group-hover:opacity-100">
                        {total}
                      </div>
                      <div className="w-full max-w-[44px] flex-1 bg-slate-100 dark:bg-zinc-800/70 rounded-xl p-1 flex flex-col justify-end gap-0.5 overflow-hidden">
                        {failed > 0 && (
                          <div
                            className="w-full rounded-md bg-rose-400 transition-all duration-500"
                            style={{ height: `${failPct}%` }}
                            title={`${failed} failed`}
                          />
                        )}
                        {sent > 0 && (
                          <div
                            className="w-full rounded-lg bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-500"
                            style={{ height: `${sentPct}%` }}
                            title={`${sent} sent`}
                          />
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                        {formatDateShort(row.day)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>

        {/* SaaS Plan & Quota Card */}
        <Card className="flex flex-col">
          <CardHeader
            title={billing?.plan ? `${billing.plan.name} Plan` : 'Plan Usage'}
            description="Monthly SaaS allowances"
            action={
              <Button variant="secondary" size="xs" onClick={() => onNavigate('billing')}>
                <Sparkles size={12} /> Plans
              </Button>
            }
          />
          <CardBody className="space-y-4 pt-2 flex-1 flex flex-col justify-between">
            {billing?.plan ? (
              <>
                <div className="space-y-4">
                  <QuotaBar
                    label="Monthly Messages"
                    used={billing.usage?.messagesThisMonth}
                    limit={billing.plan.maxMessagesPerMonth}
                  />
                  <QuotaBar
                    label="WhatsApp Devices"
                    used={billing.usage?.devicesUsed}
                    limit={billing.plan.maxDevices}
                  />
                  <QuotaBar
                    label="Monthly Campaigns"
                    used={billing.usage?.campaignsThisMonth}
                    limit={billing.plan.maxCampaignsPerMonth}
                  />
                  <QuotaBar
                    label="Auto-Reply Rules"
                    used={billing.usage?.autoRepliesUsed}
                    limit={billing.plan.maxAutoReplies}
                  />
                </div>
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full mt-4"
                  onClick={() => onNavigate('billing')}
                >
                  Manage Subscription
                  <ArrowUpRight size={14} />
                </Button>
              </>
            ) : (
              <p className="text-xs text-slate-500">Loading subscription quotas...</p>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Connected Devices Strip */}
      <Card>
        <CardHeader
          title="WhatsApp Devices"
          description="Quick health view of your linked WhatsApp numbers"
          action={
            <Button variant="ghost" size="xs" onClick={() => onNavigate('devices')}>
              View All <ArrowUpRight size={13} />
            </Button>
          }
        />
        <CardBody className="pt-1">
          {!devices.length ? (
            <EmptyState
              icon={Smartphone}
              title="No WhatsApp devices yet"
              description="Add a device and scan the QR code with WhatsApp to start sending messages."
              action={
                <Button size="sm" onClick={() => onNavigate('devices')}>
                  <QrCode size={14} /> Add First Device
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {devices.slice(0, 6).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50/80 dark:bg-zinc-950/60 border border-slate-200/70 dark:border-zinc-800"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
                      {d.name}
                    </div>
                    <div className="text-xs font-mono text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                      {formatPhone(d.phone)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Badge status={d.status} dot pulse={d.status === 'connected'} />
                    {d.status !== 'connected' && (
                      <Button
                        variant="secondary"
                        size="icon-sm"
                        title="Scan QR"
                        onClick={() => onOpenQr(d)}
                      >
                        <QrCode size={14} />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Subtle Best-Practice Tip */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 text-xs text-emerald-900 dark:text-emerald-200">
        <ShieldAlert size={17} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Anti-Ban Best Practice:</strong> Keep bulk campaign delays between{' '}
          <strong>6–15+ seconds</strong>, warm up new WhatsApp numbers gradually, and only send
          messages to opt-in contacts.
        </p>
      </div>
    </div>
  );
}
