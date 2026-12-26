import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Send,
  Inbox,
  Megaphone,
  QrCode,
  ArrowUpRight,
  Sparkles,
} from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatNumber, formatPhone } from '../lib/format.js';
import { Card, CardHeader, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import QuotaBar from '../components/ui/QuotaBar.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ThroughputChart from '../components/charts/ThroughputChart.jsx';

export default function Overview({ user, devices, billing, onNavigate, onOpenQr }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    apiRequest('/api/messages/stats').then(setStats).catch(() => {});
  }, [devices]);

  const daily = stats?.daily || [];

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
        {/* 10-Day Message Analytics Chart */}
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader
            title="10-Day Message Throughput"
            description="Outbound sent vs failed volume over the past 10 days"
          />
          <CardBody className="flex-1 flex flex-col justify-end pt-2">
            {!daily.length ? (
              <EmptyState
                icon={Send}
                title="No message volume yet"
                description="Send your first message or run a bulk campaign to see live 10-day analytics here."
                action={
                  <Button size="sm" onClick={() => onNavigate('single')}>
                    Send Test Message
                  </Button>
                }
              />
            ) : (
              <ThroughputChart daily={daily} uid="overview-throughput" />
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
    </div>
  );
}
