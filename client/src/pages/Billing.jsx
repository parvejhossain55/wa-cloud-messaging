import React, { useEffect, useState } from 'react';
import { Check, Sparkles, Calendar } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatCurrencyCents, formatNumber } from '../lib/format.js';
import { Card, CardHeader, CardBody } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import QuotaBar from '../components/ui/QuotaBar.jsx';

export default function Billing({ billing, onUpdated, notify }) {
  const [plans, setPlans] = useState([]);
  const [switchingSlug, setSwitchingSlug] = useState('');

  useEffect(() => {
    apiRequest('/api/plans')
      .then((d) => setPlans(d.plans || []))
      .catch((err) => notify(err.message, 'error'));
  }, [notify]);

  async function handleSwitchPlan(slug) {
    setSwitchingSlug(slug);
    try {
      const updated = await apiRequest('/api/billing/subscribe', {
        method: 'POST',
        body: { planSlug: slug },
      });
      onUpdated(updated);
      notify(`Switched to ${updated.plan.name} plan!`, 'success');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSwitchingSlug('');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Plan & Billing
          </h2>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-0.5">
            Track monthly resource quotas and upgrade your SaaS tier instantly.
          </p>
        </div>
        {billing?.subscription && (
          <Badge
            status={billing.subscription.status}
            label={`${billing.plan?.name} · ${billing.subscription.status}`}
            dot
          />
        )}
      </div>

      {/* Quota Usage Overview */}
      {billing?.plan && (
        <Card>
          <CardHeader
            title="Current Monthly Usage"
            description="Quotas reset automatically at the beginning of each month"
            action={
              billing.subscription?.currentPeriodEnd && (
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
                  <Calendar size={13} />
                  Renews {new Date(billing.subscription.currentPeriodEnd).toLocaleDateString()}
                </span>
              )
            }
          />
          <CardBody className="pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <QuotaBar
                label="WhatsApp Devices"
                used={billing.usage?.devicesUsed}
                limit={billing.plan.maxDevices}
              />
              <QuotaBar
                label="Outbound Messages (Month)"
                used={billing.usage?.messagesThisMonth}
                limit={billing.plan.maxMessagesPerMonth}
              />
              <QuotaBar
                label="Bulk Campaigns (Month)"
                used={billing.usage?.campaignsThisMonth}
                limit={billing.plan.maxCampaignsPerMonth}
              />
              <QuotaBar
                label="Auto-Reply Rules"
                used={billing.usage?.autoRepliesUsed}
                limit={billing.plan.maxAutoReplies}
              />
            </div>
          </CardBody>
        </Card>
      )}

      {/* Pricing Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
        {plans.map((p) => {
          const isCurrent = billing?.plan?.slug === p.slug;
          const isPopular = p.slug === 'starter';

          return (
            <Card
              key={p.id}
              className={`p-6 flex flex-col justify-between relative ${
                isCurrent
                  ? 'ring-2 ring-emerald-500 border-emerald-500/50'
                  : isPopular
                  ? 'border-emerald-300 dark:border-emerald-800/80'
                  : ''
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                    {p.name}
                  </h3>
                  {isCurrent ? (
                    <Badge tone="green" label="Current Plan" />
                  ) : isPopular ? (
                    <Badge tone="blue" label="Most Popular" />
                  ) : null}
                </div>

                <div className="flex items-baseline gap-1">
                  <span className="font-display text-3xl font-extrabold text-slate-900 dark:text-white">
                    {formatCurrencyCents(p.priceMonthlyCents)}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-zinc-400">/ month</span>
                </div>

                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-2.5 leading-relaxed min-h-[36px]">
                  {p.description}
                </p>

                <ul className="mt-6 space-y-2.5 text-sm text-slate-700 dark:text-zinc-300">
                  {[
                    p.maxDevices < 0
                      ? 'Unlimited WhatsApp devices'
                      : `Up to ${formatNumber(p.maxDevices)} WhatsApp device${p.maxDevices > 1 ? 's' : ''}`,
                    p.maxMessagesPerMonth < 0
                      ? 'Unlimited messages / month'
                      : `${formatNumber(p.maxMessagesPerMonth)} messages / month`,
                    p.maxCampaignsPerMonth < 0
                      ? 'Unlimited bulk campaigns / month'
                      : `${formatNumber(p.maxCampaignsPerMonth)} bulk campaigns / month`,
                    p.maxAutoReplies < 0
                      ? 'Unlimited auto-reply rules'
                      : `${formatNumber(p.maxAutoReplies)} auto-reply rules`,
                    'REST API & BullMQ Webhooks',
                    'PostgreSQL sessions & S3 media',
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 text-xs">
                      <span className="h-4 w-4 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                        <Check size={11} strokeWidth={3} />
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Button
                variant={isCurrent ? 'secondary' : isPopular ? 'primary' : 'dark'}
                className="w-full mt-7"
                disabled={isCurrent || switchingSlug === p.slug}
                onClick={() => handleSwitchPlan(p.slug)}
              >
                <Sparkles size={14} />
                {isCurrent
                  ? 'Active Plan'
                  : switchingSlug === p.slug
                  ? 'Switching...'
                  : `Switch to ${p.name}`}
              </Button>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
