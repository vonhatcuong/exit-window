import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowUpRight,
  ExternalLink,
  Radar,
  RefreshCw,
  ShieldAlert,
  TrendingDown,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { TokenAvatar } from '@/components/TokenAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { formatCompactUsd, formatUsd, shortAddr, timeAgo } from '@/lib/markets';
import { cn } from '@/lib/utils';

export interface WhaleSuggestion {
  wallet: string;
  mint: string;
  symbol: string | null;
  tokenName: string | null;
  image: string | null;
  tokenAmount: number;
  positionUsd: number;
  safe24hUsd: number | null;
  safeSingleOrderUsd: number | null;
  overhangRatio: number | null;
  recommendedSlices: number;
  sliceUsd: number;
  bestHours: string | null;
  estDumpSlipPct: number | null;
  estDumpCostUsd: number | null;
  estSplitCostUsd: number | null;
  estSavingsUsd: number | null;
  riskLevel: 'critical' | 'high' | 'moderate';
  verdict: string;
  scannedAt: string;
}

export interface WhaleBigSell {
  tx: string;
  mint: string;
  wallet: string | null;
  symbol: string | null;
  tokenName: string | null;
  image: string | null;
  pool: string | null;
  dex: string | null;
  tradedAt: string;
  fillUsd: number;
  fillPriceUsd: number | null;
  refPriceUsd: number | null;
  refSource: string | null;
  slippagePct: number | null;
  hiddenCostUsd: number | null;
  estLadderCostUsd: number | null;
  estSavingsUsd: number | null;
  source: string;
}

interface RadarPayload {
  updatedAt: string | null;
  heliusEnabled: boolean;
  totals: {
    bigSellsCount: number;
    totalBigSoldUsd: number;
    totalRealizedSlipUsd: number;
    totalAvoidableSlipUsd: number;
    suggestionsCount: number;
    criticalCount: number;
    totalOverhangUsd: number;
    totalPotentialSavingsUsd: number;
  };
  suggestions: WhaleSuggestion[];
  bigSells: WhaleBigSell[];
}

const MIN_FILTERS = [
  { label: 'All ≥ $500', value: 0 },
  { label: '≥ $2.5K', value: 2_500 },
  { label: '≥ $10K', value: 10_000 },
] as const;

function riskBadge(level: string) {
  if (level === 'critical') return { label: 'Critical', variant: 'coral' as const };
  if (level === 'high') return { label: 'High', variant: 'amber' as const };
  return { label: 'Moderate', variant: 'outline' as const };
}

export default function RadarPage() {
  const [data, setData] = useState<RadarPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [mintFilter, setMintFilter] = useState<string>('ALL');
  const [minUsd, setMinUsd] = useState<number>(0);

  const loadRadar = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    else setRefreshing(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (mintFilter !== 'ALL') qs.set('mint', mintFilter);
      if (minUsd > 0) qs.set('minUsd', String(minUsd));
      const res = await fetch(`/api/whale-radar?${qs.toString()}`);
      const json = await res.json().catch(() => null);
      if (!res.ok) throw new Error(json?.error || 'Could not load Whale Radar.');
      setData(json);
    } catch (err: any) {
      setError(err?.message ?? 'Could not load Whale Radar.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [mintFilter, minUsd]);

  useEffect(() => {
    loadRadar();
    const timer = setInterval(() => loadRadar(true), 45_000);
    return () => clearInterval(timer);
  }, [loadRadar]);

  const tokenOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of data?.suggestions ?? []) {
      if (s.mint && !map.has(s.mint)) map.set(s.mint, s.symbol || shortAddr(s.mint, 4, 4));
    }
    for (const b of data?.bigSells ?? []) {
      if (b.mint && !map.has(b.mint)) map.set(b.mint, b.symbol || shortAddr(b.mint, 4, 4));
    }
    return [...map.entries()].map(([mint, symbol]) => ({ mint, symbol }));
  }, [data]);

  const totals = data?.totals;

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] space-y-5 px-4 pt-20 pb-14 sm:px-6">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-[#1d2433] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#3b82f6]">
              Proactive On-Chain Radar
            </p>
            <h1 className="mt-1 text-[28px] font-medium tracking-[-0.9px] text-[#e6ebf2]">
              Whale Radar <span className="text-[#6b7587]">big sells &amp; holder exit plans</span>
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#8a93a4]">
              Tracks large realized exits with slippage loss alongside wallets currently holding heavy SPL bags, with live Jupiter split-order suggestions.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 font-mono text-[11px] font-medium',
                data?.heliusEnabled
                  ? 'border-[#22c55e]/25 bg-[#22c55e]/12 text-[#22c55e]'
                  : 'border-[#f59e0b]/30 bg-[#f59e0b]/12 text-[#f59e0b]',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  data?.heliusEnabled ? 'bg-[#22c55e]' : 'bg-[#f59e0b]',
                )}
              />
              {data?.heliusEnabled ? 'Helius RPC active' : 'Limited feed'}
            </span>
            {data?.updatedAt && (
              <span className="font-mono text-[11px] text-[#6b7587]">
                Updated {timeAgo(data.updatedAt)}
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={refreshing}
              onClick={() => loadRadar(true)}
            >
              <RefreshCw className={cn('mr-1.5 h-3.5 w-3.5', refreshing && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Radar className="h-3.5 w-3.5 text-[#3b82f6]" />
                Whale bags with exit plans
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {totals ? `${totals.suggestionsCount} wallets` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {totals
                ? `${formatCompactUsd(totals.totalOverhangUsd)} held across ${totals.criticalCount} critical-risk positions.`
                : 'Scanning top SPL holders via Helius RPC…'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Activity className="h-3.5 w-3.5 text-[#22c55e]" />
                Est. saveable by splitting
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-[#22c55e]">
                {totals ? `+${formatUsd(totals.totalPotentialSavingsUsd)}` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              Live Jupiter 1-shot dump quote vs. recommended split-order ladder.
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <TrendingDown className="h-3.5 w-3.5 text-[#ef4444]" />
                Realized big sells tracked
              </CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {totals ? `${totals.bigSellsCount} exits` : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {totals
                ? `${formatCompactUsd(totals.totalBigSoldUsd)} sold · ${formatUsd(totals.totalRealizedSlipUsd)} slippage recorded.`
                : 'Pulling swap history from Helius & pools…'}
            </CardContent>
          </Card>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setMintFilter('ALL')}
              className={cn(
                'h-7 rounded-[28px] border px-3 font-mono text-[11px] font-medium transition-colors',
                mintFilter === 'ALL'
                  ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                  : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
              )}
            >
              All tokens
            </button>
            {tokenOptions.slice(0, 8).map((opt) => (
              <button
                key={opt.mint}
                type="button"
                onClick={() => setMintFilter(opt.mint)}
                className={cn(
                  'h-7 rounded-[28px] border px-3 font-mono text-[11px] font-medium transition-colors',
                  mintFilter === opt.mint
                    ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                    : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                )}
              >
                {opt.symbol}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-[8px] border border-[#1d2433] bg-[#101523] p-1">
            {MIN_FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setMinUsd(f.value)}
                className={cn(
                  'rounded-[6px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors',
                  minUsd === f.value
                    ? 'bg-[#1d2534] text-[#e6ebf2]'
                    : 'text-[#8a93a4] hover:text-[#e6ebf2]',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <Card className="border-[#ef4444]/35 bg-[#ef4444]/10">
            <CardContent className="flex items-center gap-2.5 p-4 text-xs text-[#fca5a5]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#ef4444]" />
              <span>{error}</span>
            </CardContent>
          </Card>
        )}

        {/* Tabbed Radar Tables */}
        <Tabs defaultValue="suggestions" className="overflow-hidden rounded-[12px] border border-[#1d2433] bg-[#0e121d]">
          <div className="border-b border-[#1d2433] bg-[#141a28] px-4 py-2.5">
            <TabsList className="border-0 bg-transparent p-0">
              <TabsTrigger value="suggestions" className="h-7 rounded-[6px] px-3 text-xs">
                Whale Exit Suggestions ({data?.suggestions.length ?? 0})
              </TabsTrigger>
              <TabsTrigger value="big-sells" className="h-7 rounded-[6px] px-3 text-xs">
                Live Big Sells ({data?.bigSells.length ?? 0})
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="suggestions" className="mt-0 p-4 sm:p-[18px]">
            {loading && !data ? (
              <div className="space-y-2.5 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 w-full animate-pulse rounded bg-[#141a28]" />
                ))}
              </div>
            ) : data?.suggestions.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Wallet</TableHead>
                      <TableHead>Token</TableHead>
                      <TableHead>Position USD</TableHead>
                      <TableHead>1-Shot Dump Cost</TableHead>
                      <TableHead>Suggested Split</TableHead>
                      <TableHead>Est. Savings</TableHead>
                      <TableHead>Risk</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.suggestions.map((row) => {
                      const badge = riskBadge(row.riskLevel);
                      return (
                        <TableRow key={`${row.wallet}-${row.mint}`}>
                          <TableCell className="font-mono text-xs">
                            <div className="flex items-center gap-2">
                              <Link
                                to={`/app/wallet?wallet=${encodeURIComponent(row.wallet)}`}
                                className="font-medium text-[#e6ebf2] hover:text-[#3b82f6] hover:underline"
                              >
                                {shortAddr(row.wallet, 5, 4)}
                              </Link>
                              <a
                                href={`https://solscan.io/account/${row.wallet}`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#6b7587] hover:text-[#e6ebf2]"
                                title="View on Solscan"
                              >
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <TokenAvatar
                                symbol={row.symbol ?? 'SPL'}
                                mint={row.mint}
                                image={row.image}
                                size="xs"
                              />
                              <span className="font-medium text-[#e6ebf2]">
                                {row.symbol ?? shortAddr(row.mint, 4, 4)}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs font-medium text-white">
                            {formatCompactUsd(row.positionUsd)}
                            {row.overhangRatio !== null && (
                              <span className="ml-1.5 text-[10.5px] text-[#6b7587]">
                                ({row.overhangRatio}x P10)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-[#ef4444]">
                            {row.estDumpCostUsd !== null
                              ? `-${formatUsd(row.estDumpCostUsd)}`
                              : '—'}
                            {row.estDumpSlipPct !== null && (
                              <span className="ml-1 text-[10.5px] text-[#6b7587]">
                                ({row.estDumpSlipPct.toFixed(2)}%)
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-[#e6ebf2]">
                            {row.recommendedSlices} × {formatUsd(row.sliceUsd)}
                            {row.bestHours && (
                              <span className="block text-[10.5px] text-[#6b7587]">
                                {row.bestHours}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs font-semibold text-[#22c55e]">
                            {row.estSavingsUsd !== null && row.estSavingsUsd > 0
                              ? `+${formatUsd(row.estSavingsUsd)}`
                              : 'Optimal'}
                          </TableCell>
                          <TableCell>
                            <Badge variant={badge.variant}>{badge.label}</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button asChild size="sm" variant="outline">
                              <Link
                                to={`/app/markets/${row.mint}?size=${Math.min(10_000_000, Math.max(100, Math.round(row.positionUsd)))}`}
                              >
                                Open Plan <ArrowUpRight className="ml-1 h-3 w-3" />
                              </Link>
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-[#8a93a4]">
                Scanning top Solana token holders via Helius RPC… check back in a few seconds or hit Refresh.
              </p>
            )}
          </TabsContent>

          <TabsContent value="big-sells" className="mt-0 p-4 sm:p-[18px]">
            {loading && !data ? (
              <div className="space-y-2.5 py-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 w-full animate-pulse rounded bg-[#141a28]" />
                ))}
              </div>
            ) : data?.bigSells.length ? (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Token</TableHead>
                      <TableHead>Wallet</TableHead>
                      <TableHead>DEX</TableHead>
                      <TableHead>Sold USD</TableHead>
                      <TableHead>Realized Slip</TableHead>
                      <TableHead>4-Slice Savings</TableHead>
                      <TableHead className="text-right">Verify</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.bigSells.map((sell) => (
                      <TableRow key={`${sell.tx}-${sell.mint}`}>
                        <TableCell className="whitespace-nowrap font-mono text-[11px] text-[#6b7587]">
                          {timeAgo(sell.tradedAt)}
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/app/markets/${sell.mint}?size=${Math.min(10_000_000, Math.max(100, Math.round(sell.fillUsd)))}`}
                            className="inline-flex items-center gap-2 font-medium text-[#e6ebf2] hover:text-[#3b82f6]"
                          >
                            <TokenAvatar
                              symbol={sell.symbol ?? 'SPL'}
                              mint={sell.mint}
                              image={sell.image}
                              size="xs"
                            />
                            <span>{sell.symbol ?? shortAddr(sell.mint, 4, 4)}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {sell.wallet ? (
                            <Link
                              to={`/app/wallet?wallet=${encodeURIComponent(sell.wallet)}`}
                              className="text-[#8a93a4] hover:text-[#3b82f6] hover:underline"
                            >
                              {shortAddr(sell.wallet, 5, 4)}
                            </Link>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell className="text-xs capitalize text-[#8a93a4]">
                          {sell.dex ? sell.dex.replace(/_/g, ' ') : 'DEX'}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-medium text-white">
                          {formatUsd(sell.fillUsd)}
                        </TableCell>
                        <TableCell className="font-mono text-xs">
                          {sell.hiddenCostUsd !== null ? (
                            <span className={sell.hiddenCostUsd > 10 ? 'font-medium text-[#ef4444]' : 'text-[#8a93a4]'}>
                              -{formatUsd(sell.hiddenCostUsd)}
                              {sell.slippagePct !== null ? ` (${sell.slippagePct.toFixed(2)}%)` : ''}
                            </span>
                          ) : (
                            <span className="text-[#6b7587]">Quote only</span>
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs font-semibold text-[#22c55e]">
                          {sell.estSavingsUsd !== null && sell.estSavingsUsd > 0
                            ? `+${formatUsd(sell.estSavingsUsd)}`
                            : 'Optimal'}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          <a
                            href={`https://solscan.io/tx/${sell.tx}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 text-[#3b82f6] hover:border-[#3b82f6]"
                          >
                            Tx <ExternalLink className="h-3 w-3" />
                          </a>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-[#8a93a4]">
                No big sells recorded yet for this filter. Background scans run continuously via Helius &amp; pool feeds.
              </p>
            )}
          </TabsContent>
        </Tabs>
      </main>

      <Footer />
    </div>
  );
}
