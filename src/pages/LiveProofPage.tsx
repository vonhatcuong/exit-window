import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Layers,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { TokenAvatar } from '@/components/TokenAvatar';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatUsd, SAMPLE_MARKETS, shortAddr, timeAgo, type LiveProofRow } from '@/lib/markets';
import { cn } from '@/lib/utils';

const TOKENS = ['JUP', 'WIF', 'JitoSOL'] as const;

function statusOf(row: LiveProofRow): string {
  return row.assessment?.status ?? row.assessment?.verdict ?? '';
}

function statusMeta(status: string) {
  if (status === 'fits_under_stress') {
    return { label: 'Safe to sell', variant: 'emerald' as const };
  }
  if (status === 'pool_dependent') {
    return { label: 'Pool dependent', variant: 'amber' as const };
  }
  if (status === 'too_large') {
    return { label: 'Too large', variant: 'outline' as const };
  }
  return { label: 'Checking', variant: 'outline' as const };
}

function spreadPctOf(row: LiveProofRow): number | null {
  const mark = row.positionUsd;
  const quote = row.quote?.outputUsdc;
  if (typeof mark !== 'number' || !(mark > 0) || typeof quote !== 'number' || !(quote > 0)) {
    return null;
  }
  return ((quote - mark) / mark) * 100;
}

function formatSpread(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

function SpreadSparkline({
  points,
  positive,
}: {
  points: number[];
  positive: boolean;
}) {
  if (points.length < 2) {
    return (
      <div className="flex h-14 items-center justify-center rounded-[8px] border border-dashed border-[#2f3746] bg-[#121827] text-[11px] text-[#6b7587]">
        Collecting 5-minute spread history…
      </div>
    );
  }

  const w = 240;
  const h = 56;
  const padX = 6;
  const padY = 8;
  const minVal = Math.min(...points, -0.5);
  const maxVal = Math.max(...points, 0.5);
  const span = Math.max(maxVal - minVal, 0.25);

  const toX = (i: number) =>
    padX + (i / Math.max(points.length - 1, 1)) * (w - padX * 2);
  const toY = (v: number) =>
    padY + (1 - (v - minVal) / span) * (h - padY * 2);

  const zeroY = Math.max(padY, Math.min(h - padY, toY(0)));
  const coords = points.map((v, i) => `${toX(i).toFixed(1)},${toY(v).toFixed(1)}`);
  const lastX = toX(points.length - 1);
  const lastY = toY(points[points.length - 1]);
  const stroke = positive ? '#22c55e' : '#f59e0b';

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-14 w-full overflow-visible rounded-[8px] border border-[#1d2433] bg-[#121827] p-1">
      <line
        x1={padX}
        y1={zeroY}
        x2={w - padX}
        y2={zeroY}
        stroke="#2f3746"
        strokeWidth="1"
        strokeDasharray="3 3"
      />
      <polyline
        fill="none"
        stroke={stroke}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords.join(' ')}
      />
      <circle cx={lastX} cy={lastY} r="3" fill={stroke} />
    </svg>
  );
}

interface LiveProofMarket {
  symbol: string;
  name?: string;
  mint: string;
  image?: string | null;
  dynamic?: boolean;
  issue?: string | null;
}

export function LiveProofPage() {
  const [rows, setRows] = useState<LiveProofRow[]>([]);
  const [marketsList, setMarketsList] = useState<LiveProofMarket[]>(
    SAMPLE_MARKETS.map((m) => ({ symbol: m.symbol, name: m.name, mint: m.mint })),
  );
  const [filter, setFilter] = useState<string>('ALL');
  const [everyMin, setEveryMin] = useState(5);
  const [loading, setLoading] = useState(true);

  const loadProof = useCallback(() => {
    fetch('/api/live-proof')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.checkEveryMinutes) setEveryMin(data.checkEveryMinutes);
        if (Array.isArray(data?.markets) && data.markets.length) {
          setMarketsList(data.markets);
        }
        if (Array.isArray(data?.rows)) setRows(data.rows);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadProof();
    const timer = setInterval(loadProof, 60_000);
    return () => clearInterval(timer);
  }, [loadProof]);

  const metrics = useMemo(() => {
    const quoted = rows.filter((r) => spreadPctOf(r) !== null);
    const safeQuoted = quoted.filter((r) => statusOf(r) === 'fits_under_stress');
    const safeAccurate = safeQuoted.filter((r) => {
      const sp = spreadPctOf(r);
      return sp !== null && sp >= -1.0;
    });
    const avgSpread =
      quoted.length > 0
        ? quoted.reduce((sum, r) => sum + (spreadPctOf(r) ?? 0), 0) / quoted.length
        : null;

    const accuracyPct =
      safeQuoted.length > 0 ? Math.round((safeAccurate.length / safeQuoted.length) * 100) : null;

    const showcaseRow = quoted[0] ?? rows[0] ?? null;

    return {
      totalChecks: rows.length,
      latestAt: rows[0]?.checkedAt ?? null,
      safeQuotedCount: safeQuoted.length,
      safeAccurateCount: safeAccurate.length,
      accuracyPct,
      avgSpread,
      showcaseRow,
    };
  }, [rows]);

  const { imageByMint, imageBySymbol } = useMemo(() => {
    const byMint = new Map<string, string>();
    const bySymbol = new Map<string, string>();
    for (const mkt of marketsList) {
      if (mkt.image) {
        if (mkt.mint) byMint.set(mkt.mint, mkt.image);
        if (mkt.symbol) bySymbol.set(mkt.symbol, mkt.image);
      }
    }
    for (const row of rows) {
      if (row.image) {
        if (row.mint && !byMint.has(row.mint)) byMint.set(row.mint, row.image);
        if (row.symbol && !bySymbol.has(row.symbol)) bySymbol.set(row.symbol, row.image);
      }
    }
    return { imageByMint: byMint, imageBySymbol: bySymbol };
  }, [marketsList, rows]);

  const tokenCards = useMemo(() => {
    return marketsList.map((mkt) => {
      const symbolRows = rows.filter((r) => r.symbol === mkt.symbol || r.mint === mkt.mint);
      const latest = symbolRows[0] ?? null;
      const sparkPoints = symbolRows
        .slice(0, 20)
        .reverse()
        .map((r) => spreadPctOf(r))
        .filter((v): v is number => v !== null && Number.isFinite(v));
      return {
        symbol: mkt.symbol,
        mint: latest?.mint ?? mkt.mint ?? '',
        image: mkt.image ?? latest?.image ?? null,
        dynamic: Boolean(mkt.dynamic),
        marketIssue: mkt.issue ?? null,
        latest,
        sparkPoints,
      };
    });
  }, [rows, marketsList]);

  const marketSymbols = useMemo(() => marketsList.map((m) => m.symbol), [marketsList]);

  const filtered = filter === 'ALL' ? rows : rows.filter((r) => r.symbol === filter);
  const stepRow = metrics.showcaseRow;
  const stepSpread = stepRow ? spreadPctOf(stepRow) : null;

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-4 pt-20 pb-14 sm:px-6">
        {/* Header + Filter */}
        <div className="flex flex-col gap-4 border-b border-[#1d2433] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <span className="inline-flex items-center gap-2 rounded-[6px] border border-[#22c55e]/25 bg-[#22c55e]/12 px-2.5 py-1 font-mono text-[11px] font-semibold text-[#22c55e]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#22c55e]" />
              Live Mainnet Proof · Checks every {everyMin} min
            </span>
            <h1 className="mt-2.5 text-[28px] font-medium tracking-[-0.9px] text-[#e6ebf2]">
              Real purchases, re-checked live
            </h1>
            <p className="mt-1 max-w-[60ch] text-sm text-[#8a93a4]">
              Every 5 minutes we check real Solana trades against live Jupiter sell quotes to verify our exit forecasts.
            </p>
          </div>
          {metrics.latestAt && (
            <div className="font-mono text-xs text-[#6b7587]">
              Updated {timeAgo(metrics.latestAt)}
            </div>
          )}
        </div>

        {/* 1. Accuracy & Heartbeat KPIs */}
        <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#22c55e]" />
                Safe-exit forecast accuracy
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-[#22c55e]">
                {metrics.accuracyPct !== null ? `${metrics.accuracyPct}%` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {metrics.safeQuotedCount > 0
                ? `${metrics.safeAccurateCount} of ${metrics.safeQuotedCount} "Safe to sell" checks received a Jupiter quote within 1% of mark price.`
                : 'Scoring "Safe to sell" predictions against live Jupiter quotes.'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#3b82f6]" />
                Live checks recorded
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {loading ? '—' : metrics.totalChecks}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              Verified across {marketSymbols.length} Solana tokens every {everyMin} minutes.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 text-[#e6ebf2]" />
                Average Jupiter exit spread
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {formatSpread(metrics.avgSpread)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              Difference between live Jupiter USDC payout and on-chain mark value.
            </CardContent>
          </Card>
        </div>

        {/* 2. 3-Step Live Pipeline Strip */}
        {stepRow && (
          <div className="mt-5 rounded-[12px] border border-[#1d2433] bg-[#0e121d] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#6b7587]">
                  How this proof works right now · {stepRow.symbol} sample
                </p>
                <h2 className="mt-0.5 text-base font-semibold tracking-tight text-[#e6ebf2]">
                  From real on-chain buy to live sell-back verification
                </h2>
              </div>
              <span className="font-mono text-xs text-[#6b7587]">{timeAgo(stepRow.checkedAt)}</span>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-4">
                <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#3b82f6]">
                  Step 1 · Pick real buy
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-base font-semibold text-[#e6ebf2]">
                  <TokenAvatar
                    symbol={stepRow.symbol}
                    mint={stepRow.mint}
                    image={stepRow.image ?? imageByMint.get(stepRow.mint)}
                    size="sm"
                  />
                  <span>
                    {formatUsd(stepRow.sample?.inputUsdc)} {stepRow.symbol}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#8a93a4]">
                  Bought on {stepRow.sample?.dex ?? 'Solana DEX'} ·{' '}
                  {stepRow.sample?.tx ? (
                    <a
                      href={`https://solscan.io/tx/${stepRow.sample.tx}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono text-[#3b82f6] hover:underline"
                    >
                      {shortAddr(stepRow.sample.tx, 5, 4)} ↗
                    </a>
                  ) : null}
                </p>
              </div>

              <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-4">
                <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#f59e0b]">
                  Step 2 · Stress-test pools
                </div>
                <div className="mt-1.5 font-mono text-base font-semibold text-[#e6ebf2]">
                  {formatUsd(stepRow.assessment?.baselineP10Usd)} →{' '}
                  {formatUsd(stepRow.assessment?.outageP10Usd)}
                </div>
                <p className="mt-1 text-xs text-[#8a93a4]">
                  {stepRow.assessment?.removedPool?.dex
                    ? `24h slow-day room drops if ${stepRow.assessment.removedPool.dex} (${Math.round(
                        (stepRow.assessment.removedPool.volumeShare ?? 0) * 100,
                      )}%) goes offline.`
                    : 'Tested against quietest 10% of hours + top pool offline.'}
                </p>
              </div>

              <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-4">
                <div className="font-mono text-[10.5px] font-semibold uppercase tracking-wider text-[#22c55e]">
                  Step 3 · Live Jupiter sell quote
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <span className="font-mono text-base font-semibold text-[#e6ebf2]">
                    {stepRow.quote?.outputUsdc ? formatUsd(stepRow.quote.outputUsdc) : 'Pending'}
                  </span>
                  {stepSpread !== null && (
                    <span
                      className={cn(
                        'font-mono text-xs font-semibold',
                        stepSpread >= -1 ? 'text-[#22c55e]' : 'text-[#ef4444]',
                      )}
                    >
                      ({formatSpread(stepSpread)})
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-[#8a93a4]">
                  Re-quoted live against mark {formatUsd(stepRow.positionUsd)}
                  {stepRow.quote?.venues?.length ? ` via ${stepRow.quote.venues.join(' + ')}` : ''}.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* 3. Multi-Market Visual Showcase Cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tokenCards.map(({ symbol, mint, image, dynamic, marketIssue, latest, sparkPoints }) => {
            const st = latest ? statusOf(latest) : '';
            const badge = statusMeta(st);
            const spread = latest ? spreadPctOf(latest) : null;
            const pos = latest?.positionUsd ?? latest?.sample?.inputUsdc ?? 0;
            const base = latest?.assessment?.baselineP10Usd ?? 0;
            const outage = latest?.assessment?.outageP10Usd ?? 0;
            const maxBar = Math.max(base, pos, outage, 1);
            const posW = Math.min(100, Math.round((pos / maxBar) * 100));
            const baseW = Math.min(100, Math.round((base / maxBar) * 100));
            const outageW = Math.min(100, Math.round((outage / maxBar) * 100));

            return (
              <Card key={symbol} className="flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <TokenAvatar symbol={symbol} mint={mint} image={image} size="md" />
                      <CardTitle className="text-lg">{symbol}</CardTitle>
                      {dynamic && (
                        <Badge variant="violet" className="text-[10px]">
                          Long-Tail
                        </Badge>
                      )}
                      {latest?.sample?.dex && (
                        <span className="font-mono text-[11px] text-[#6b7587]">
                          {latest.sample.dex}
                        </span>
                      )}
                    </div>
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </div>
                  <CardDescription className="text-xs leading-relaxed">
                    {latest?.assessment?.reason ??
                      (latest?.issue || marketIssue || 'Waiting for next 5-minute check…')}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Capacity Visual Bars */}
                  <div className="space-y-2 rounded-[10px] border border-[#1d2433] bg-[#141a28] p-3.5 text-xs">
                    <div>
                      <div className="mb-1 flex justify-between text-[#8a93a4]">
                        <span>24h normal limit</span>
                        <span className="font-mono font-semibold text-[#e6ebf2]">
                          {formatUsd(base)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2433]">
                        <div style={{ width: `${baseW}%` }} className="h-full bg-[#e6ebf2]" />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[#8a93a4]">
                        <span>Without top pool</span>
                        <span
                          className={cn(
                            'font-mono font-semibold',
                            outage >= pos ? 'text-[#22c55e]' : 'text-[#f59e0b]',
                          )}
                        >
                          {formatUsd(outage)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2433]">
                        <div
                          style={{ width: `${outageW}%` }}
                          className={cn('h-full', outage >= pos ? 'bg-[#22c55e]' : 'bg-[#f59e0b]')}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1 flex justify-between text-[#8a93a4]">
                        <span>Tracked real buy</span>
                        <span className="font-mono font-semibold text-[#3b82f6]">
                          {formatUsd(pos)}
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-[#1d2433]">
                        <div style={{ width: `${posW}%` }} className="h-full bg-[#3b82f6]" />
                      </div>
                    </div>
                  </div>

                  {/* Sparkline of Jupiter Quote Spread */}
                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="text-[#6b7587]">Jupiter sell-back vs mark ({sparkPoints.length} checks)</span>
                      <span
                        className={cn(
                          'font-mono font-semibold',
                          spread !== null && spread >= -1 ? 'text-[#22c55e]' : 'text-[#f59e0b]',
                        )}
                      >
                        {formatSpread(spread)}
                      </span>
                    </div>
                    <SpreadSparkline
                      points={sparkPoints}
                      positive={st === 'fits_under_stress' || (spread ?? 0) >= -0.5}
                    />
                  </div>

                  {/* Venues + Links */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1d2433] pt-3 text-xs">
                    {latest?.sample?.tx ? (
                      <a
                        href={`https://solscan.io/tx/${latest.sample.tx}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono text-[#8a93a4] hover:text-[#e6ebf2]"
                      >
                        Tx {shortAddr(latest.sample.tx, 5, 4)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-[#6b7587]">—</span>
                    )}

                    {mint && (
                      <Link
                        to={`/app/markets/${mint}`}
                        className="inline-flex items-center gap-1 font-medium text-[#3b82f6] hover:underline"
                      >
                        Open exit plan <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* 4. Detailed Audit Log Table */}
        <Card className="mt-6 p-4 sm:p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-semibold text-[#e6ebf2]">
                <Layers className="h-4 w-4 text-[#3b82f6]" />
                Live verification log
              </h2>
              <p className="text-xs text-[#6b7587]">
                Latest {Math.min(filtered.length, 30)} verified checks.
              </p>
            </div>
            <div className="flex flex-wrap self-start gap-1 rounded-[8px] border border-[#1d2433] bg-[#141a28] p-1">
              {['ALL', ...marketSymbols].map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => setFilter(sym)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors',
                    filter === sym
                      ? 'bg-[#1d2534] text-[#e6ebf2]'
                      : 'text-[#8a93a4] hover:text-[#e6ebf2]',
                  )}
                >
                  {sym !== 'ALL' && (
                    <TokenAvatar symbol={sym} image={imageBySymbol.get(sym)} size="xs" />
                  )}
                  <span>{sym}</span>
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <p className="text-sm text-[#8a93a4]">Loading live checks…</p>
          ) : !filtered.length ? (
            <div className="flex items-center gap-2 text-sm text-[#8a93a4]">
              <ShieldAlert className="h-4 w-4 text-[#6b7587]" />
              No checks recorded yet for this market filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Checked</TableHead>
                    <TableHead>Token</TableHead>
                    <TableHead>Real buy tx</TableHead>
                    <TableHead>Mark value</TableHead>
                    <TableHead>Jupiter quote</TableHead>
                    <TableHead>Spread</TableHead>
                    <TableHead>Pool</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.slice(0, 30).map((row, idx) => {
                    const st = statusOf(row);
                    const badge = statusMeta(st);
                    const sp = spreadPctOf(row);
                    return (
                      <TableRow key={`${row.symbol}-${row.checkedAt}-${idx}`}>
                        <TableCell className="whitespace-nowrap text-xs text-[#6b7587]">
                          {timeAgo(row.checkedAt)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <TokenAvatar
                              symbol={row.symbol}
                              mint={row.mint}
                              image={row.image ?? imageByMint.get(row.mint)}
                              size="sm"
                            />
                            <b className="text-[#e6ebf2]">{row.symbol}</b>
                          </div>
                        </TableCell>
                        <TableCell>
                          {row.sample?.tx ? (
                            <a
                              href={`https://solscan.io/tx/${row.sample.tx}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#3b82f6] hover:border-[#3b82f6]"
                            >
                              {shortAddr(row.sample.tx, 6, 4)} <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[#e6ebf2]">
                          {formatUsd(row.positionUsd ?? row.sample?.inputUsdc)}
                        </TableCell>
                        <TableCell className="font-mono text-xs text-[#e6ebf2]">
                          {row.quote?.outputUsdc ? formatUsd(row.quote.outputUsdc) : 'Pending'}
                        </TableCell>
                        <TableCell
                          className={cn(
                            'font-mono text-xs font-medium',
                            sp === null
                              ? 'text-[#6b7587]'
                              : sp >= -1
                                ? 'text-[#22c55e]'
                                : 'text-[#ef4444]',
                          )}
                        >
                          {formatSpread(sp)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-mono text-xs text-[#8a93a4]">
                          {row.sample?.dex ?? '—'} ({shortAddr(row.sample?.pool, 4, 4)})
                        </TableCell>
                        <TableCell>
                          <Badge variant={badge.variant}>{badge.label}</Badge>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      </main>

      <Footer />
    </div>
  );
}
