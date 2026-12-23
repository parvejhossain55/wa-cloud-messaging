import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  Users,
  Smartphone,
  Send,
  Database,
  Server,
  HardDrive,
  Activity,
  RefreshCw,
} from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { formatCurrencyCents, formatNumber } from '../../lib/format.js';
import { Card, CardHeader, CardBody } from '../ui/Card.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import ThroughputChart from '../charts/ThroughputChart.jsx';

function formatUptime(seconds = 0) {
  const s = Math.max(0, Number(seconds || 0));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d > 0) return `${d}d ${h}h ${m}m`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${s % 60}s`;
}

export default function AdminOverviewTab({ notify, onJumpTab }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/overview');
      setData(res);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  if (loading && !data) {
    return <Card className="p-10 text-center text-xs text-slate-500">Loading platform analytics...</Card>;
  }
  if (!data) return null;

  const daily = data.daily || [];
  const totalPlanUsers = Math.max(
    1,
    (data.planDistribution || []).reduce((acc, p) => acc + p.userCount, 0),
  );

  const kpis = [
    {
      label: 'Estimated MRR',
      value: formatCurrencyCents(data.mrrCents),
      sub: 'Active monthly subscriptions',
      icon: DollarSign,
      accent: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400',
      tab: 'plans',
    },
    {
      label: 'Total Tenants',
      value: formatNumber(data.users.total),
      sub: `${data.users.active} active · +${data.users.newThisWeek} this week`,
      icon: Users,
      accent: 'bg-sky-50 text-sky-600 dark:bg-sky-500/15 dark:text-sky-400',
      tab: 'tenants',
    },
    {
      label: 'Live WhatsApp Devices',
      value: `${data.devices.connected} / ${data.devices.total}`,
      sub: `${data.devices.qr} pairing · ${data.devices.disconnected} offline`,
      icon: Smartphone,
      accent: 'bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400',
      tab: 'devices',
    },
    {
      label: 'Monthly Outbound',
      value: formatNumber(data.messages.sentThisMonth),
      sub: `${data.messages.successRate}% delivery · ${formatNumber(data.messages.sentToday)} today`,
      icon: Send,
      accent: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-400',
      tab: 'queues',
    },
  ];

  return (
    <div className="space-y-6">
      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(({ label, value, sub, icon: Icon, accent, tab }) => (
          <Card
            key={label}
            onClick={() => onJumpTab?.(tab)}
            className="p-5 cursor-pointer hover:border-emerald-500/40 transition-all"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</div>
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

      {/* 7-Day Volume + Plan Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 flex flex-col">
          <CardHeader
            title="Platform 7-Day Message Throughput"
            description="Aggregated outbound Sent vs Failed across all tenants"
            action={
              <Button variant="ghost" size="xs" onClick={load}>
                <RefreshCw size={12} /> Refresh
              </Button>
            }
          />
          <CardBody className="flex-1 flex flex-col justify-end pt-2">
            {!daily.length ? (
              <div className="py-12 text-center text-xs text-slate-400">
                No platform message traffic in the last 7 days.
              </div>
            ) : (
              <ThroughputChart daily={daily} uid="admin-throughput" />
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Plan Distribution"
            description="Active subscriptions & monthly revenue by tier"
          />
          <CardBody className="space-y-4 pt-2">
            {(data.planDistribution || []).map((p) => {
              const pct = Math.round((p.userCount / totalPlanUsers) * 100);
              return (
                <div key={p.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800 dark:text-zinc-200">
                      {p.name}{' '}
                      <span className="font-normal text-slate-400">
                        ({formatCurrencyCents(p.priceMonthlyCents)}/mo)
                      </span>
                    </span>
                    <span className="font-mono text-[11px] text-slate-600 dark:text-zinc-300">
                      {p.userCount} users · {formatCurrencyCents(p.mrrCents)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all duration-500"
                      style={{ width: `${Math.max(p.userCount > 0 ? 5 : 0, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </CardBody>
        </Card>
      </div>

      {/* Infrastructure Health */}
      <Card>
        <CardHeader
          title="Infrastructure & Runtime Health"
          description={`Node ${data.system.nodeVersion} · Uptime ${formatUptime(data.system.uptimeSeconds)} · Running Campaigns: ${data.campaigns.running}`}
        />
        <CardBody className="pt-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: 'PostgreSQL DB', status: data.system.db, icon: Database },
              { label: 'Redis / BullMQ', status: data.system.redis, icon: Server },
              { label: 'MinIO / S3 Storage', status: data.system.storage, icon: HardDrive },
              {
                label: 'API Memory (RSS)',
                status: 'connected',
                customLabel: `${data.system.memoryMb.rss} MB (Heap ${data.system.memoryMb.heapUsed} MB)`,
                icon: Activity,
              },
            ].map(({ label, status, customLabel, icon: Icon }) => (
              <div
                key={label}
                className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon size={16} className="text-slate-400 shrink-0" />
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 truncate">
                    {label}
                  </span>
                </div>
                <Badge
                  tone={status === 'connected' ? 'green' : 'red'}
                  label={customLabel || status}
                  dot={!customLabel}
                />
              </div>
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
