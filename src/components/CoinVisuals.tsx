import { useId, useMemo, useState } from 'react';
import { ExternalLink, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCompactUsd, formatPrice, shortAddr } from '@/lib/markets';
import { cn } from '@/lib/utils';

export interface PricePoint {
  at: string;
  priceUsd: number;
}

export function PriceAreaChart({
  points,
  changePct,
  symbol,
}: {
  points: PricePoint[];
  changePct?: number | null;
  symbol?: string;
}) {
  const gradId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const parsed = useMemo(
    () => points.filter((p) => Number.isFinite(p.priceUsd) && p.priceUsd > 0),
    [points],
  );

  if (parsed.length < 2) return null;

  const first = parsed[0].priceUsd;
  const last = parsed[parsed.length - 1].priceUsd;
  const computedDelta =
    typeof changePct === 'number' && Number.isFinite(changePct)
      ? changePct
      : first > 0
        ? ((last - first) / first) * 100
        : 0;
  const positive = computedDelta >= 0;
  const stroke = positive ? '#22c55e' : '#ef4444';

  const prices = parsed.map((p) => p.priceUsd);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const span = Math.max(maxPrice - minPrice, maxPrice * 0.002, 1e-12);

  const w = 960;
  const h = 148;
  const padX = 4;
  const padY = 12;

  const toX = (i: number) => padX + (i / Math.max(parsed.length - 1, 1)) * (w - padX * 2);
  const toY = (v: number) => padY + (1 - (v - minPrice) / span) * (h - padY * 2);

  const lineCoords = parsed.map((p, i) => `${toX(i).toFixed(1)},${toY(p.priceUsd).toFixed(1)}`);
  const linePath = `M ${lineCoords.join(' L ')}`;
  const areaPath = `M ${toX(0).toFixed(1)},${h} L ${lineCoords.join(' L ')} L ${toX(
    parsed.length - 1,
  ).toFixed(1)},${h} Z`;

  const activeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < parsed.length ? hoverIdx : null;
  const activePoint = activeIdx !== null ? parsed[activeIdx] : null;

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!(rect.width > 0)) return;
    const rel = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setHoverIdx(Math.round(rel * (parsed.length - 1)));
  };

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="mt-3.5 rounded-[8px] border border-[#1d2433] bg-[#121827] px-3.5 py-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <div className="flex items-center gap-2">
          <span className="font-mono font-medium uppercase tracking-[0.06em] text-[#6b7587]">
            {symbol ? `${symbol} 7-Day Price & Depth` : '7-Day Price & Depth'}
          </span>
          <span
            className={cn(
              'inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[10.5px] font-medium',
              positive ? 'bg-[#22c55e]/12 text-[#22c55e]' : 'bg-[#ef4444]/12 text-[#ef4444]',
            )}
          >
            {positive ? <TrendingUp className="h-2.5 w-2.5" /> : <TrendingDown className="h-2.5 w-2.5" />}
            {computedDelta > 0 ? '+' : ''}
            {computedDelta.toFixed(2)}%
          </span>
        </div>

        <div className="flex items-center gap-2 font-mono text-[10.5px] text-[#6b7587]">
          {activePoint ? (
            <span className="font-medium text-[#e6ebf2]">
              {formatPrice(activePoint.priceUsd)} · {formatTime(activePoint.at)}
            </span>
          ) : (
            <span>
              {formatPrice(minPrice)} — {formatPrice(maxPrice)}
            </span>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverIdx(null)}
        className="h-[136px] w-full cursor-crosshair overflow-visible select-none"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.24" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <line x1="0" y1={h * 0.25} x2={w} y2={h * 0.25} stroke="#1d2433" strokeWidth="1" />
        <line x1="0" y1={h * 0.5} x2={w} y2={h * 0.5} stroke="#1d2433" strokeWidth="1" />
        <line x1="0" y1={h * 0.75} x2={w} y2={h * 0.75} stroke="#1d2433" strokeWidth="1" />
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          className="chart-line-path"
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {activeIdx !== null && activePoint && (
          <>
            <line
              x1={toX(activeIdx)}
              y1={padY}
              x2={toX(activeIdx)}
              y2={h - padY}
              stroke="#8a93a4"
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity={0.55}
            />
            <circle
              cx={toX(activeIdx)}
              cy={toY(activePoint.priceUsd)}
              r="4.5"
              fill={stroke}
              stroke="#0c101b"
              strokeWidth="1.5"
            />
          </>
        )}
      </svg>
    </div>
  );
}

interface FlowBucket {
  hourStart?: string;
  start?: string;
  buyUsd: number;
  sellUsd: number;
  trades: number;
}

export function FlowPressureVisual({
  flow24h,
}: {
  flow24h: {
    buyUsd?: number;
    sellUsd?: number;
    sellShare?: number | null;
    trades?: number;
    buckets?: FlowBucket[];
    detail?: { bucketMinutes?: number; buckets?: FlowBucket[] } | null;
    coverage?: { note?: string | null; complete?: boolean };
  } | null;
}) {
  if (!flow24h) return null;

  const buyUsd = flow24h.buyUsd ?? 0;
  const sellUsd = flow24h.sellUsd ?? 0;
  const total = buyUsd + sellUsd;
  const sellPct =
    typeof flow24h.sellShare === 'number'
      ? Math.round(flow24h.sellShare * 100)
      : total > 0
        ? Math.round((sellUsd / total) * 100)
        : 50;
  const buyPct = Math.max(0, 100 - sellPct);

  const buckets: FlowBucket[] =
    (flow24h.detail?.buckets?.length ? flow24h.detail.buckets : flow24h.buckets) ?? [];
  const maxBucket = Math.max(
    ...buckets.map((b) => Math.max(b.buyUsd ?? 0, b.sellUsd ?? 0)),
    1,
  );

  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1.5 flex items-center justify-between font-mono text-xs">
          <span className="font-medium text-[#22c55e]">
            Buys {formatCompactUsd(buyUsd)} ({buyPct}%)
          </span>
          <span className="font-medium text-[#ef4444]">
            Sells {formatCompactUsd(sellUsd)} ({sellPct}%)
          </span>
        </div>
        <div className="flex h-2 overflow-hidden rounded-full bg-[#1d2433]">
          <div style={{ width: `${buyPct}%` }} className="bg-[#22c55e]" />
          <div style={{ width: `${sellPct}%` }} className="bg-[#ef4444]" />
        </div>
      </div>

      {buckets.length > 0 && (
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] text-[#6b7587]">
            <span>Buy vs. sell waves</span>
            <span className="font-mono">{flow24h.trades?.toLocaleString() ?? 0} trades</span>
          </div>
          <div className="flex h-16 items-end gap-1 rounded-[8px] border border-[#1d2433] bg-[#121827] p-2">
            {buckets.slice(-24).map((b, idx) => {
              const bH = Math.max(3, Math.round(((b.buyUsd ?? 0) / maxBucket) * 100));
              const sH = Math.max(3, Math.round(((b.sellUsd ?? 0) / maxBucket) * 100));
              const ts = b.start ?? b.hourStart ?? '';
              const label = ts ? new Date(ts).toISOString().slice(11, 16) + ' UTC' : `Bucket ${idx + 1}`;
              return (
                <div
                  key={ts || idx}
                  className="flex h-full flex-1 items-end gap-[1px]"
                  title={`${label}: Buy ${formatCompactUsd(b.buyUsd)} · Sell ${formatCompactUsd(b.sellUsd)}`}
                >
                  <div style={{ height: `${bH}%` }} className="flex-1 rounded-t-[1px] bg-[#22c55e]/85" />
                  <div style={{ height: `${sH}%` }} className="flex-1 rounded-t-[1px] bg-[#ef4444]/85" />
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function HoldersTrendChart({
  trend,
  totalHolders,
}: {
  trend?: {
    days?: number;
    current?: number;
    start?: number;
    changePct?: number | null;
    points?: Array<[string, number]>;
  } | null;
  totalHolders?: number | null;
}) {
  const pts = (trend?.points ?? []).filter(([, v]) => Number.isFinite(v));
  if (pts.length < 2) {
    return typeof totalHolders === 'number' ? (
      <div className="font-mono text-xs text-[#6b7587]">
        {totalHolders.toLocaleString()} total wallet holders
      </div>
    ) : null;
  }

  const values = pts.map(([, v]) => v);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = Math.max(maxVal - minVal, 1);
  const positive = (trend?.changePct ?? 0) >= 0;
  const stroke = positive ? '#22c55e' : '#ef4444';

  const w = 220;
  const h = 44;
  const pad = 4;
  const coords = values.map((v, i) => {
    const x = pad + (i / (values.length - 1)) * (w - pad * 2);
    const y = pad + (1 - (v - minVal) / span) * (h - pad * 2);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  return (
    <div className="mt-2 rounded-[8px] border border-[#1d2433] bg-[#121827] p-2.5">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="text-[#8a93a4]">{trend?.days ?? 7}d holder trend</span>
        <span className={cn('font-mono font-semibold', positive ? 'text-[#22c55e]' : 'text-[#ef4444]')}>
          {(trend?.changePct ?? 0) > 0 ? '+' : ''}
          {trend?.changePct ?? 0}%
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-10 w-full overflow-visible">
        <polyline
          fill="none"
          stroke={stroke}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={coords.join(' ')}
        />
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-[#6b7587]">
        <span>{trend?.start?.toLocaleString() ?? '—'}</span>
        <span>→ {trend?.current?.toLocaleString() ?? '—'}</span>
      </div>
    </div>
  );
}

interface TopTraderItem {
  address: string;
  buyUsd: number;
  sellUsd: number;
  realizedPnlUsd?: number | null;
  botLike?: boolean;
  explorerUrl?: string;
}

export function TopTradersChart({
  topTraders,
}: {
  topTraders?: {
    items?: TopTraderItem[];
    sellDominance?: { top1?: number; top3?: number } | null;
  } | null;
}) {
  const items = (topTraders?.items ?? []).slice(0, 5);
  if (!items.length) return null;

  const maxVol = Math.max(...items.map((t) => Math.max(t.buyUsd ?? 0, t.sellUsd ?? 0)), 1);

  return (
    <div className="space-y-2.5">
      {items.map((t) => {
        const buyW = Math.min(100, Math.round(((t.buyUsd ?? 0) / maxVol) * 100));
        const sellW = Math.min(100, Math.round(((t.sellUsd ?? 0) / maxVol) * 100));
        const pnl = t.realizedPnlUsd;
        return (
          <div key={t.address} className="rounded-[8px] border border-[#1d2433] bg-[#121827] p-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <a
                  href={t.explorerUrl ?? `https://solscan.io/account/${t.address}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-mono font-medium text-[#e6ebf2] hover:text-[#3b82f6] hover:underline"
                >
                  {shortAddr(t.address, 5, 4)}
                  <ExternalLink className="h-3 w-3" />
                </a>
                {t.botLike && (
                  <span className="rounded bg-[#1d2534] px-1.5 py-0.5 font-mono text-[10px] text-[#8a93a4]">
                    Bot
                  </span>
                )}
              </div>
              {typeof pnl === 'number' && Number.isFinite(pnl) && (
                <span className={cn('font-mono text-[11px] font-medium', pnl >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]')}>
                  PnL {pnl >= 0 ? '+' : ''}
                  {formatCompactUsd(pnl)}
                </span>
              )}
            </div>

            <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
              <div>
                <div className="mb-1 flex justify-between text-[#22c55e]">
                  <span>Buy</span>
                  <span>{formatCompactUsd(t.buyUsd)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2433]">
                  <div style={{ width: `${buyW}%` }} className="h-full bg-[#22c55e]" />
                </div>
              </div>
              <div>
                <div className="mb-1 flex justify-between text-[#ef4444]">
                  <span>Sell</span>
                  <span>{formatCompactUsd(t.sellUsd)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2433]">
                  <div style={{ width: `${sellW}%` }} className="h-full bg-[#ef4444]" />
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const POOL_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#6b7587'];

export function PoolShareBar({
  pools,
}: {
  pools: Array<{ address?: string; dex?: string; name?: string; sharePct?: number }>;
}) {
  const active = pools.filter((p) => typeof p.sharePct === 'number' && p.sharePct > 0);
  if (!active.length) return null;

  return (
    <div className="mb-4 rounded-[8px] border border-[#1d2433] bg-[#121827] p-3.5">
      <div className="mb-2 flex h-2.5 overflow-hidden rounded-full bg-[#1d2433]">
        {active.slice(0, 4).map((p, idx) => (
          <div
            key={p.address ?? idx}
            style={{ width: `${p.sharePct}%`, backgroundColor: POOL_COLORS[idx % POOL_COLORS.length] }}
            title={`${p.dex ?? p.name ?? 'Pool'}: ${Math.round(p.sharePct ?? 0)}%`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#8a93a4]">
        {active.slice(0, 4).map((p, idx) => (
          <div key={p.address ?? idx} className="inline-flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-sm"
              style={{ backgroundColor: POOL_COLORS[idx % POOL_COLORS.length] }}
            />
            <span className="font-medium capitalize text-[#e6ebf2]">{p.dex ?? p.name ?? 'Pool'}</span>
            <span className="font-mono text-[#6b7587]">{Math.round(p.sharePct ?? 0)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
