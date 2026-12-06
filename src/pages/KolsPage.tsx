import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Database,
  ExternalLink,
  Search,
  Share2,
  ShieldAlert,
  TrendingDown,
  Users,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ShareCardDialog, type SharePayload } from '@/components/ShareCardDialog';
import { TokenAvatar } from '@/components/TokenAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatUsd, shortAddr, timeAgo } from '@/lib/markets';
import { cn } from '@/lib/utils';

interface KolEntry {
  name: string;
  handle: string;
  wallet: string;
  source: string;
  scannedAt: string | null;
  windowDays: number;
  sells: number;
  soldUsd: number;
  hiddenCostUsd: number;
  hiddenCostPct: number | null;
  estLadderSavingsUsd: number;
  worst: {
    tx: string | null;
    slippagePct: number | null;
    hiddenCostUsd: number | null;
  } | null;
  status: 'ready' | 'pending' | 'error';
  issue: string | null;
}

interface BigSlipTrade {
  tx: string;
  wallet: string;
  kolName: string;
  kolHandle: string;
  tokenMint: string;
  tokenSymbol: string | null;
  tradedAt: string;
  pool: string | null;
  dex: string | null;
  fillUsd: number;
  slippagePct: number | null;
  hiddenCostUsd: number;
}

interface KolTrackerResponse {
  enabled: boolean;
  checkEveryMinutes: number;
  updatedAt: string | null;
  totals: {
    kolsTracked: number;
    kolsScanned: number;
    totalSoldUsd: number;
    totalHiddenCostUsd: number;
    totalLadderSavingsUsd: number;
    accumulatedTrades: number;
    accumulatedSnapshots: number;
    biggestSlip: {
      wallet: string;
      name: string;
      handle: string;
      tx: string | null;
      hiddenCostUsd: number;
      slippagePct: number | null;
    } | null;
  };
  kols: KolEntry[];
  recentBigSlips: BigSlipTrade[];
}

type SortKey = 'slippage' | 'cleanest' | 'volume';

export default function KolsPage() {
  const [data, setData] = useState<KolTrackerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('slippage');
  const [sharePayload, setSharePayload] = useState<SharePayload | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch('/api/kol-tracker');
      if (!res.ok) throw new Error('Could not load KOL tracker right now.');
      const json: KolTrackerResponse = await res.json();
      setData(json);
      setError(null);
    } catch {
      setError('Could not load the KOL leaderboard right now. Please refresh.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 60_000);
    return () => clearInterval(timer);
  }, [loadData]);

  const filteredKols = useMemo(() => {
    if (!data?.kols) return [];
    const q = query.trim().toLowerCase();
    const matched = q
      ? data.kols.filter(
          (k) =>
            k.name.toLowerCase().includes(q) ||
            k.handle.toLowerCase().includes(q) ||
            k.wallet.toLowerCase().includes(q),
        )
      : [...data.kols];

    matched.sort((a, b) => {
      // Always place ready rows ahead of pending/queued rows
      if (a.status === 'ready' && b.status !== 'ready') return -1;
      if (b.status === 'ready' && a.status !== 'ready') return 1;
      if (sortBy === 'cleanest') {
        const pctA = a.hiddenCostPct ?? 999;
        const pctB = b.hiddenCostPct ?? 999;
        return pctA - pctB || b.soldUsd - a.soldUsd;
      }
      if (sortBy === 'volume') {
        return b.soldUsd - a.soldUsd;
      }
      return b.hiddenCostUsd - a.hiddenCostUsd || b.soldUsd - a.soldUsd;
    });

    return matched;
  }, [data, query, sortBy]);

  const totals = data?.totals;

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-4 pt-20 pb-14 sm:px-6">
        {/* Header */}
        <div className="flex flex-col gap-4 border-b border-[#1d2433] pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#3b82f6]">
              Solana KOL Exit Leaderboard
            </p>
            <h1 className="mt-1 text-[28px] font-medium tracking-[-0.9px] text-[#e6ebf2]">
              How cleanly do top KOLs exit?
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-[#8a93a4]">
              We audit public Solana KOL wallets against pre-trade pool prices to track the real
              slippage paid on every exit.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b7587]">
            <Badge variant="outline" className="font-mono">
              <Database className="mr-1.5 h-3 w-3 text-[#22c55e]" />
              {totals ? `${totals.accumulatedTrades.toLocaleString()} verified sells` : 'Loading…'}
            </Badge>
            {data?.updatedAt && <span>Updated {timeAgo(data.updatedAt)}</span>}
          </div>
        </div>

        {/* 3 Summary KPI Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Tracked KOL volume (30d)</CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {totals ? formatUsd(totals.totalSoldUsd) : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {totals
                ? `${totals.kolsScanned} of ${totals.kolsTracked} public KOL wallets audited.`
                : 'Loading tracker totals…'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total hidden exit slippage</CardDescription>
              <CardTitle className="font-mono text-2xl text-[#ef4444]">
                {totals ? formatUsd(totals.totalHiddenCostUsd) : '—'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {totals && totals.totalLadderSavingsUsd > 0
                ? `Est. ${formatUsd(totals.totalLadderSavingsUsd)} avoidable by splitting sells into 4 chunks.`
                : 'Measured against the pool close right before each sell.'}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Biggest single-sell slip</CardDescription>
              <CardTitle className="font-mono text-2xl text-white">
                {totals?.biggestSlip ? formatUsd(totals.biggestSlip.hiddenCostUsd) : '$0'}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-[#8a93a4]">
              {totals?.biggestSlip ? (
                <span>
                  {totals.biggestSlip.name} (@{totals.biggestSlip.handle}) ·{' '}
                  {totals.biggestSlip.tx && (
                    <a
                      href={`https://solscan.io/tx/${totals.biggestSlip.tx}`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono text-[#3b82f6] hover:underline"
                    >
                      Solscan <ExternalLink className="inline h-3 w-3" />
                    </a>
                  )}
                </span>
              ) : (
                'Waiting for background scans with scored sells.'
              )}
            </CardContent>
          </Card>
        </div>

        {error && (
          <Card className="mt-5 border-[#ef4444]/35 bg-[#ef4444]/10">
            <CardContent className="flex items-center gap-2.5 p-4 text-sm text-[#fca5a5]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#ef4444]" />
              <span>{error}</span>
            </CardContent>
          </Card>
        )}

        {/* Controls */}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#6b7587]" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter KOL, @handle, or wallet..."
              className="pl-9 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['slippage', 'Most slippage'],
                ['cleanest', 'Cleanest exits'],
                ['volume', 'Highest volume'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortBy(key)}
                className={cn(
                  'rounded-[28px] border px-3 py-1 text-xs font-medium transition-colors',
                  sortBy === key
                    ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                    : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Leaderboard Table */}
        <Card className="mt-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-[#3b82f6]" />
              30-Day KOL Exit Audit
            </CardTitle>
            <CardDescription>
              Publicly attributed community wallets (Kolscan / Dune). Click Share on any row to post a receipt card.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading && !data ? (
              <div className="space-y-3 py-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 w-full animate-pulse rounded bg-[#141a28]" />
                ))}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>KOL / Wallet</TableHead>
                      <TableHead>30d Sold</TableHead>
                      <TableHead>Hidden Slippage</TableHead>
                      <TableHead>4-Slice Savings</TableHead>
                      <TableHead>Worst Sell</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredKols.map((kol) => (
                      <TableRow key={kol.wallet}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-[#e6ebf2]">{kol.name}</span>
                            <a
                              href={`https://x.com/${kol.handle}`}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs font-medium text-[#3b82f6] hover:underline"
                            >
                              @{kol.handle}
                            </a>
                          </div>
                          <div className="mt-0.5 flex items-center gap-2 font-mono text-[11px] text-[#6b7587]">
                            <span>{shortAddr(kol.wallet, 5, 4)}</span>
                            <a
                              href={`https://solscan.io/account/${kol.wallet}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-0.5 hover:text-[#e6ebf2]"
                            >
                              Solscan <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          </div>
                        </TableCell>

                        <TableCell className="font-mono text-sm">
                          {kol.status === 'ready' ? (
                            <div>
                              <div className="font-medium text-[#e6ebf2]">{formatUsd(kol.soldUsd)}</div>
                              <div className="text-[11px] text-[#6b7587]">{kol.sells} sells</div>
                            </div>
                          ) : (
                            <Badge variant="outline" className="text-[11px] text-[#6b7587]">
                              {kol.status === 'pending' ? 'Queued' : 'Retrying'}
                            </Badge>
                          )}
                        </TableCell>

                        <TableCell className="font-mono text-sm">
                          {kol.status === 'ready' ? (
                            <div>
                              <span
                                className={
                                  kol.hiddenCostUsd > 100
                                    ? 'font-semibold text-[#ef4444]'
                                    : 'text-[#e6ebf2]'
                                }
                              >
                                {formatUsd(kol.hiddenCostUsd)}
                              </span>
                              {typeof kol.hiddenCostPct === 'number' && (
                                <span className="ml-1.5 text-xs text-[#6b7587]">
                                  ({kol.hiddenCostPct.toFixed(2)}%)
                                </span>
                              )}
                            </div>
                          ) : (
                            '—'
                          )}
                        </TableCell>

                        <TableCell className="font-mono text-sm text-[#22c55e]">
                          {kol.status === 'ready'
                            ? kol.estLadderSavingsUsd > 0
                              ? `+${formatUsd(kol.estLadderSavingsUsd)}`
                              : '$0'
                            : '—'}
                        </TableCell>

                        <TableCell className="font-mono text-xs">
                          {kol.worst?.tx ? (
                            <a
                              href={`https://solscan.io/tx/${kol.worst.tx}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#ef4444] hover:underline"
                            >
                              {formatUsd(kol.worst.hiddenCostUsd)}
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          ) : (
                            '—'
                          )}
                        </TableCell>

                        <TableCell className="text-right">
                          <div className="inline-flex items-center justify-end gap-2">
                            <Button asChild variant="outline" size="sm">
                              <Link to={`/app/wallet?wallet=${encodeURIComponent(kol.wallet)}&days=30`}>
                                Inspect
                              </Link>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              disabled={kol.status !== 'ready'}
                              onClick={() =>
                                setSharePayload({
                                  kind: 'kol',
                                  name: kol.name,
                                  handle: kol.handle,
                                  wallet: kol.wallet,
                                  days: kol.windowDays,
                                  sells: kol.sells,
                                  soldUsd: kol.soldUsd,
                                  hiddenCostUsd: kol.hiddenCostUsd,
                                  hiddenCostPct: kol.hiddenCostPct,
                                  ladderSavingsUsd: kol.estLadderSavingsUsd,
                                  worstHiddenCostUsd: kol.worst?.hiddenCostUsd,
                                  worstTx: kol.worst?.tx,
                                })
                              }
                            >
                              <Share2 className="mr-1 h-3.5 w-3.5" /> Share
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Accumulated Notable Big Slips */}
        {data && data.recentBigSlips.length > 0 && (
          <Card className="mt-5">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingDown className="h-4 w-4 text-[#ef4444]" />
                Largest single-sell slippages
              </CardTitle>
              <CardDescription>
                Largest individual slippage events across tracked KOL wallets.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>KOL</TableHead>
                      <TableHead>Token</TableHead>
                      <TableHead>DEX</TableHead>
                      <TableHead>Sold (USD)</TableHead>
                      <TableHead>Slip Cost</TableHead>
                      <TableHead>When</TableHead>
                      <TableHead className="text-right">Verify</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.recentBigSlips.map((trade) => (
                      <TableRow key={`${trade.tx}-${trade.tokenMint}`}>
                        <TableCell className="font-medium text-[#e6ebf2]">
                          {trade.kolName}{' '}
                          <span className="text-xs text-[#6b7587]">@{trade.kolHandle}</span>
                        </TableCell>
                        <TableCell>
                          <Link
                            to={`/app/markets/${trade.tokenMint}`}
                            className="inline-flex items-center gap-1.5 font-medium text-[#e6ebf2] hover:text-[#3b82f6] hover:underline"
                          >
                            <TokenAvatar symbol={trade.tokenSymbol} mint={trade.tokenMint} size="xs" />
                            <span>{trade.tokenSymbol ?? shortAddr(trade.tokenMint, 4, 4)}</span>
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs capitalize text-[#8a93a4]">
                          {trade.dex ?? 'DEX'}
                        </TableCell>
                        <TableCell className="font-mono text-[#e6ebf2]">{formatUsd(trade.fillUsd)}</TableCell>
                        <TableCell className="font-mono font-medium text-[#ef4444]">
                          {formatUsd(trade.hiddenCostUsd)}
                          {typeof trade.slippagePct === 'number'
                            ? ` (${trade.slippagePct.toFixed(2)}%)`
                            : ''}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-[#6b7587]">
                          {timeAgo(trade.tradedAt)}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">
                          <a
                            href={`https://solscan.io/tx/${trade.tx}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#3b82f6] hover:underline"
                          >
                            Tx <ExternalLink className="h-3 w-3" />
                          </a>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Compare Your Own Wallet CTA */}
        <div className="mt-5 flex flex-col justify-between gap-4 rounded-[12px] border border-[#1d2433] bg-[#0e121d] p-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold tracking-tight text-[#e6ebf2]">
              Are your exits cleaner than top KOLs?
            </h2>
            <p className="mt-1 text-sm text-[#8a93a4]">
              Run the exact same 30-day execution check on your own wallet and generate a privacy-safe Slippage Receipt.
            </p>
          </div>
          <Button asChild className="shrink-0">
            <Link to="/app/wallet">
              Check my wallet <ArrowUpRight className="ml-1.5 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </main>

      <Footer />

      <ShareCardDialog
        open={Boolean(sharePayload)}
        onClose={() => setSharePayload(null)}
        payload={sharePayload}
      />
    </div>
  );
}
