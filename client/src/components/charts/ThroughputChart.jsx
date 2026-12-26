import React, { useMemo, useState } from 'react';
import { BarChart3, TrendingUp } from 'lucide-react';
import { formatNumber } from '../../lib/format.js';

function padLast10Days(daily = []) {
  const byDay = new Map();
  let latestMs = Date.now();

  for (const row of daily) {
    const key = String(row.day || '').slice(0, 10);
    if (!key) continue;
    byDay.set(key, {
      sent: Number(row.sent || 0),
      failed: Number(row.failed || 0),
    });
    const parsed = Date.parse(`${key}T00:00:00Z`);
    if (!Number.isNaN(parsed) && parsed > latestMs) {
      latestMs = parsed;
    }
  }

  const anchor = new Date(latestMs);
  anchor.setUTCHours(0, 0, 0, 0);

  const result = [];
  for (let offset = 9; offset >= 0; offset -= 1) {
    const d = new Date(anchor.getTime() - offset * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const hit = byDay.get(iso) || { sent: 0, failed: 0 };
    result.push({
      day: iso,
      shortLabel: d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      fullLabel: d.toLocaleDateString(undefined, {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      sent: hit.sent,
      failed: hit.failed,
      total: hit.sent + hit.failed,
    });
  }
  return result;
}

function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cpX = (p0.x + p1.x) / 2;
    d += ` C ${cpX.toFixed(1)} ${p0.y.toFixed(1)}, ${cpX.toFixed(1)} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

function niceCeil(maxVal) {
  if (maxVal <= 4) return 4;
  if (maxVal <= 10) return Math.ceil(maxVal / 2) * 2;
  const pow = 10 ** Math.floor(Math.log10(maxVal));
  const norm = maxVal / pow;
  const step = norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : 10;
  return Math.ceil(step * pow);
}

export default function ThroughputChart({ daily = [], uid = 'throughput' }) {
  const [mode, setMode] = useState('area'); // 'area' | 'bars'
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const series = useMemo(() => padLast10Days(daily), [daily]);

  const totals = useMemo(() => {
    const sent = series.reduce((a, r) => a + r.sent, 0);
    const failed = series.reduce((a, r) => a + r.failed, 0);
    const total = sent + failed;
    const rate = total > 0 ? Math.round((sent / total) * 100) : 100;
    const peak = Math.max(0, ...series.map((r) => r.total));
    return { sent, failed, total, rate, peak };
  }, [series]);

  const yMax = useMemo(
    () => niceCeil(Math.max(1, ...series.map((r) => Math.max(r.total, r.sent, r.failed)))),
    [series],
  );
  const yTicks = [0, Math.round(yMax * 0.25), Math.round(yMax * 0.5), Math.round(yMax * 0.75), yMax];

  // SVG coordinate space (responsive viewBox)
  const W = 640;
  const H = 210;
  const padL = 36;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const getX = (idx) => {
    if (mode === 'bars') {
      const slot = plotW / series.length;
      return padL + slot * idx + slot / 2;
    }
    return padL + (plotW / Math.max(1, series.length - 1)) * idx;
  };
  const getY = (val) => padT + plotH - (val / yMax) * plotH;

  const sentPoints = series.map((r, i) => ({ x: getX(i), y: getY(r.sent) }));
  const failedPoints = series.map((r, i) => ({ x: getX(i), y: getY(r.failed) }));
  const sentLinePath = buildSmoothPath(sentPoints);
  const sentAreaPath =
    sentPoints.length > 0
      ? `${sentLinePath} L ${sentPoints[sentPoints.length - 1].x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${sentPoints[0].x.toFixed(1)} ${(padT + plotH).toFixed(1)} Z`
      : '';
  const failedLinePath = buildSmoothPath(failedPoints);

  const activeRow = hoveredIdx != null ? series[hoveredIdx] : null;
  const activePctX = hoveredIdx != null ? (getX(hoveredIdx) / W) * 100 : 50;

  return (
    <div className="space-y-4">
      {/* Compact Summary Metrics + Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
              10-Day Sent
            </div>
            <div className="font-display text-lg font-bold text-slate-900 dark:text-white tabular-nums leading-tight mt-0.5">
              {formatNumber(totals.sent)}
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200 dark:bg-zinc-800" />
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
              Delivery Rate
            </div>
            <div className="font-display text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums leading-tight mt-0.5">
              {totals.rate}%
            </div>
          </div>
          <div className="h-7 w-px bg-slate-200 dark:bg-zinc-800" />
          <div>
            <div className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
              Failed
            </div>
            <div
              className={`font-display text-lg font-bold tabular-nums leading-tight mt-0.5 ${
                totals.failed > 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-slate-600 dark:text-zinc-400'
              }`}
            >
              {formatNumber(totals.failed)}
            </div>
          </div>
        </div>

        {/* Legend + Area/Bars Segmented Switch */}
        <div className="flex items-center gap-3">
          <div className="hidden sm:flex items-center gap-3 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-emerald-500" /> Sent
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-rose-500" /> Failed
            </span>
          </div>

          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setMode('area')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                mode === 'area'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
              title="Area chart"
            >
              <TrendingUp size={12} />
              <span className="hidden xs:inline">Area</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('bars')}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold transition-all cursor-pointer ${
                mode === 'bars'
                  ? 'bg-white dark:bg-zinc-800 text-slate-900 dark:text-white shadow-2xs'
                  : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
              }`}
              title="Bar chart"
            >
              <BarChart3 size={12} />
              <span className="hidden xs:inline">Bars</span>
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Responsive SVG Chart */}
      <div
        className="relative w-full select-none"
        onMouseLeave={() => setHoveredIdx(null)}
      >
        {/* Floating Tooltip */}
        {activeRow && (
          <div
            style={{
              left: `${Math.min(82, Math.max(18, activePctX))}%`,
            }}
            className="absolute -top-1 -translate-x-1/2 z-20 pointer-events-none px-3 py-2 rounded-xl bg-slate-900/95 dark:bg-zinc-950/95 text-white border border-slate-700/80 dark:border-zinc-700/80 shadow-xl text-[11px] whitespace-nowrap"
          >
            <div className="font-semibold text-zinc-200 mb-1">{activeRow.fullLabel}</div>
            <div className="flex items-center gap-3 tabular-nums">
              <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {formatNumber(activeRow.sent)} sent
              </span>
              <span className="inline-flex items-center gap-1 text-rose-400 font-semibold">
                <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
                {formatNumber(activeRow.failed)} failed
              </span>
            </div>
          </div>
        )}

        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-52 sm:h-56 overflow-visible"
          role="img"
          aria-label="10-Day Message Throughput chart"
        >
          <defs>
            <linearGradient id={`${uid}-sent-grad`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
            </linearGradient>
            <linearGradient id={`${uid}-bar-grad`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#34d399" />
              <stop offset="100%" stopColor="#059669" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines + Y-Axis Labels */}
          {yTicks.map((tick, idx) => {
            const y = getY(tick);
            return (
              <g key={`${tick}-${idx}`}>
                <line
                  x1={padL}
                  y1={y}
                  x2={W - padR}
                  y2={y}
                  className="stroke-slate-200/90 dark:stroke-zinc-800/90"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 4'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-zinc-500 text-[10px] font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {mode === 'area' ? (
            <>
              {/* Hover vertical guide */}
              {hoveredIdx != null && (
                <line
                  x1={getX(hoveredIdx)}
                  y1={padT}
                  x2={getX(hoveredIdx)}
                  y2={padT + plotH}
                  className="stroke-emerald-500/40"
                  strokeWidth="1.25"
                  strokeDasharray="3 3"
                />
              )}

              {/* Smooth Area Fill + Stroke */}
              <path d={sentAreaPath} fill={`url(#${uid}-sent-grad)`} />
              <path
                d={sentLinePath}
                fill="none"
                stroke="#10b981"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Failed line (only when any failure exists) */}
              {totals.failed > 0 && (
                <path
                  d={failedLinePath}
                  fill="none"
                  stroke="#f43f5e"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  strokeLinecap="round"
                />
              )}

              {/* Data Points */}
              {series.map((row, idx) => {
                const cx = getX(idx);
                const cy = getY(row.sent);
                const isHover = hoveredIdx === idx;
                return (
                  <g key={row.day}>
                    {(isHover || row.sent > 0) && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHover ? 5.5 : 3.5}
                        className="fill-emerald-500 stroke-white dark:stroke-zinc-900 transition-all"
                        strokeWidth="2"
                      />
                    )}
                    {row.failed > 0 && (
                      <circle
                        cx={cx}
                        cy={getY(row.failed)}
                        r={isHover ? 4.5 : 3}
                        className="fill-rose-500 stroke-white dark:stroke-zinc-900"
                        strokeWidth="1.8"
                      />
                    )}
                  </g>
                );
              })}
            </>
          ) : (
            /* Sleek Rounded 10-Day Column Bars */
            series.map((row, idx) => {
              const cx = getX(idx);
              const barW = 22;
              const isHover = hoveredIdx === idx;
              const sentH = row.sent > 0 ? Math.max(5, (row.sent / yMax) * plotH) : 0;
              const failH = row.failed > 0 ? Math.max(4, (row.failed / yMax) * plotH) : 0;
              const sentY = padT + plotH - sentH;
              const failY = sentY - failH - (sentH > 0 && failH > 0 ? 2 : 0);

              return (
                <g key={row.day}>
                  {/* Subtle hover column backdrop */}
                  <rect
                    x={cx - barW / 2 - 6}
                    y={padT}
                    width={barW + 12}
                    height={plotH}
                    rx="8"
                    className={
                      isHover
                        ? 'fill-slate-100/90 dark:fill-zinc-800/50 transition-colors'
                        : 'fill-transparent'
                    }
                  />
                  {/* Empty baseline stub for 0-value days */}
                  {row.total === 0 && (
                    <rect
                      x={cx - barW / 2}
                      y={padT + plotH - 3}
                      width={barW}
                      height={3}
                      rx="1.5"
                      className="fill-slate-200 dark:fill-zinc-800"
                    />
                  )}
                  {sentH > 0 && (
                    <rect
                      x={cx - barW / 2}
                      y={sentY}
                      width={barW}
                      height={sentH}
                      rx="6"
                      fill={`url(#${uid}-bar-grad)`}
                      className="transition-all duration-300"
                    />
                  )}
                  {failH > 0 && (
                    <rect
                      x={cx - barW / 2}
                      y={failY}
                      width={barW}
                      height={failH}
                      rx="5"
                      className="fill-rose-500"
                    />
                  )}
                </g>
              );
            })
          )}

          {/* X-Axis Labels + Invisible Wide Hit Targets */}
          {series.map((row, idx) => {
            const cx = getX(idx);
            const slotW = plotW / series.length;
            const isHover = hoveredIdx === idx;
            return (
              <g
                key={`hit-${row.day}`}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredIdx(idx)}
                onClick={() => setHoveredIdx(idx)}
              >
                <rect
                  x={cx - slotW / 2}
                  y={padT}
                  width={slotW}
                  height={plotH + padB}
                  fill="transparent"
                />
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  className={`text-[10.5px] transition-colors ${
                    isHover
                      ? 'fill-slate-900 dark:fill-white font-semibold'
                      : 'fill-slate-400 dark:fill-zinc-500 font-medium'
                  }`}
                >
                  {row.shortLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
