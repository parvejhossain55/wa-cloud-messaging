import React, { useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Trash2, Layers, AlertCircle, Clock } from 'lucide-react';
import { apiRequest } from '../../lib/api.js';
import { formatNumber, formatRelativeTime } from '../../lib/format.js';
import { Card, CardHeader, CardBody } from '../ui/Card.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';

export default function AdminQueuesTab({ notify }) {
  const [queues, setQueues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');

  async function loadQueues() {
    setLoading(true);
    try {
      const res = await apiRequest('/api/admin/queues');
      setQueues(res.queues || []);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadQueues();
  }, []);

  async function retryFailed(name) {
    setBusyKey(`${name}:retry`);
    try {
      const res = await apiRequest(`/api/admin/queues/${name}/retry-failed`, {
        method: 'POST',
      });
      notify(`Queued ${res.retried} failed job(s) for retry.`, 'success');
      loadQueues();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusyKey('');
    }
  }

  async function cleanJobs(name, status) {
    setBusyKey(`${name}:${status}`);
    try {
      const res = await apiRequest(`/api/admin/queues/${name}/clean`, {
        method: 'POST',
        body: { status },
      });
      notify(`Cleaned ${res.removed} ${status} job(s) from ${name}.`, 'success');
      loadQueues();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusyKey('');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Redis / BullMQ Background Queues
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Inspect active, delayed, and failed campaign & webhook jobs in real time.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={loadQueues} disabled={loading}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </Button>
      </div>

      {loading && !queues.length ? (
        <Card className="p-8 text-center text-xs text-slate-500">Loading BullMQ metrics...</Card>
      ) : (
        <div className="space-y-5">
          {queues.map((q) => {
            const c = q.counts || {};
            const failedCount = Number(c.failed || 0);
            return (
              <Card key={q.name}>
                <CardHeader
                  title={
                    <span className="inline-flex items-center gap-2 capitalize">
                      <Layers size={15} className="text-emerald-500" />
                      {q.name} Queue
                    </span>
                  }
                  description={
                    q.name === 'campaigns'
                      ? 'Anti-ban delayed bulk campaign step worker'
                      : 'Inbound message webhook delivery with exponential backoff'
                  }
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      {failedCount > 0 && (
                        <Button
                          size="xs"
                          disabled={busyKey === `${q.name}:retry`}
                          onClick={() => retryFailed(q.name)}
                        >
                          <RotateCcw size={12} /> Retry Failed ({failedCount})
                        </Button>
                      )}
                      <Button
                        variant="secondary"
                        size="xs"
                        disabled={busyKey === `${q.name}:completed`}
                        onClick={() => cleanJobs(q.name, 'completed')}
                      >
                        <Trash2 size={12} /> Clean Completed
                      </Button>
                      {failedCount > 0 && (
                        <Button
                          variant="danger"
                          size="xs"
                          disabled={busyKey === `${q.name}:failed`}
                          onClick={() => cleanJobs(q.name, 'failed')}
                        >
                          Purge Failed
                        </Button>
                      )}
                    </div>
                  }
                />

                <CardBody className="pt-2 space-y-4">
                  {/* Counters */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {[
                      { label: 'Waiting', value: c.waiting || 0, cls: 'text-slate-900 dark:text-white' },
                      { label: 'Active', value: c.active || 0, cls: 'text-sky-600 dark:text-sky-400' },
                      { label: 'Delayed', value: c.delayed || 0, cls: 'text-amber-600 dark:text-amber-400' },
                      { label: 'Completed', value: c.completed || 0, cls: 'text-emerald-600 dark:text-emerald-400' },
                      { label: 'Failed', value: c.failed || 0, cls: 'text-rose-600 dark:text-rose-400' },
                    ].map((stat) => (
                      <div
                        key={stat.label}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-zinc-950/70 border border-slate-200/70 dark:border-zinc-800"
                      >
                        <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                          {stat.label}
                        </div>
                        <div className={`font-display text-xl font-bold mt-0.5 tabular-nums ${stat.cls}`}>
                          {formatNumber(stat.value)}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Delayed Jobs Preview */}
                  {q.delayedJobs?.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                        <Clock size={12} /> Upcoming Delayed Jobs ({q.delayedJobs.length})
                      </div>
                      <div className="space-y-1.5">
                        {q.delayedJobs.slice(0, 5).map((j) => (
                          <div
                            key={j.id}
                            className="p-2.5 rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-900/50 text-xs flex flex-wrap items-center justify-between gap-2"
                          >
                            <span className="font-mono text-[11px] text-slate-700 dark:text-zinc-300">
                              Job #{j.id} · {j.name}
                            </span>
                            <Badge tone="amber" label={`delay ${Math.round((j.delay || 0) / 1000)}s`} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Failed Jobs Inspector */}
                  {q.failedJobs?.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-rose-500 flex items-center gap-1.5">
                        <AlertCircle size={12} /> Recent Failed Jobs ({q.failedJobs.length})
                      </div>
                      <div className="space-y-2">
                        {q.failedJobs.map((j) => (
                          <div
                            key={j.id}
                            className="p-3 rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/60 space-y-1 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-rose-800 dark:text-rose-200">
                                #{j.id} · {j.name} (attempts: {j.attemptsMade})
                              </span>
                              <span className="text-[11px] text-slate-400">
                                {j.finishedOn ? formatRelativeTime(j.finishedOn) : '—'}
                              </span>
                            </div>
                            <p className="text-rose-700 dark:text-rose-300 font-medium">
                              {j.failedReason}
                            </p>
                            <pre className="text-[10px] font-mono text-slate-500 dark:text-zinc-400 overflow-x-auto bg-white/70 dark:bg-zinc-950/60 rounded-lg p-2">
                              {JSON.stringify(j.data)}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
