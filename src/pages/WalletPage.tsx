import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Search,
  Share2,
  ShieldAlert,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ShareCardDialog } from '@/components/ShareCardDialog';
import { TokenAvatar } from '@/components/TokenAvatar';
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
import { apiFetch, useSession, walletOf } from '@/lib/auth';
import { formatUsd, shortAddr, SOLANA_MINT_RE, timeAgo } from '@/lib/markets';
import { cn } from '@/lib/utils';

interface ExecutionReport {
  asOf: string;
  wallet: string;
  window: { days: number };
  coverage?: { tradesFetched?: number; sellsScored?: number; complete?: boolean; note?: string | null };
  totals?: {
    sells: number;
    soldUsd: number;
    hiddenCostUsd: number;
    hiddenCostPct: number | null;
    worst?: { tx: string | null; slippagePct: number | null; hiddenCostUsd: number | null } | null;
  };
  byToken?: Array<{
    mint: string;
    symbol: string | null;
    sells: number;
    soldUsd: number;
    hiddenCostUsd: number;
    hiddenCostPct: number | null;
  }>;
  ladderComparison?: Array<{
    mint: string;
    symbol: string | null;
    soldUsd: number;
    actualCostUsd: number;
    ladderCostUsd: number | null;
    note: string | null;
  }>;
  trades?: Array<{
    at: string;
    tx: string | null;
    pool: string | null;
    dex: string | null;
    token: { mint: string; symbol: string | null };
    fillUsd: number;
    slippagePct: number | null;
    hiddenCostUsd: number | null;
  }>;
  reasons?: { trades?: string | null; ladderComparison?: string | null };
}

const DAY_WINDOWS = [7, 30, 90] as const;

const DEMO_WALLETS = [
  { name: 'Cented', handle: '@Cented7', wallet: 'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o' },
  { name: 'Gake', handle: '@Ga__ke', wallet: 'DNfuF1L62WWyW3pNakVkyGGFzVVhj4Yr52jSmdTyeBHm' },
  { name: 'Cupsey', handle: '@Cupseyy', wallet: '2fg5QD1eD7rzNNCsvnhmXFm5hqNgwTTG8p7kQ6f3rx6f' },
] as const;

export default function WalletPage() {
  const location = useLocation();
  const sessionState = useSession();
  const signedWallet = walletOf(sessionState.session);

  const queryParams = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const queryWallet = useMemo(() => {
    const w = queryParams.get('wallet')?.trim() ?? '';
    return SOLANA_MINT_RE.test(w) ? w : '';
  }, [queryParams]);
  const queryDays = useMemo<7 | 30 | 90>(() => {
    const d = Number(queryParams.get('days'));
    return d === 7 || d === 30 || d === 90 ? d : 30;
  }, [queryParams]);

  const [walletInput, setWalletInput] = useState(queryWallet);
  const [mintFilter, setMintFilter] = useState('');
  const [days, setDays] = useState<7 | 30 | 90>(queryDays);
  const [report, setReport] = useState<ExecutionReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedTx, setCopiedTx] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const autoCheckedRef = useRef(false);

  const loginHref = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;

  useEffect(() => {
    if (queryWallet) {
      setWalletInput(queryWallet);
      setDays(queryDays);
      autoCheckedRef.current = false;
    } else if (signedWallet && !walletInput) {
      setWalletInput(signedWallet);
    }
  }, [queryWallet, queryDays, signedWallet, walletInput]);

  const runReport = useCallback(
    async (addr: string, windowDays: number, mint?: string) => {
      const cleaned = addr.trim();
      if (!SOLANA_MINT_RE.test(cleaned)) {
        setError('Paste a valid Solana wallet address (32–44 characters).');
        return;
      }
      if (mint && !SOLANA_MINT_RE.test(mint.trim())) {
        setError('Optional token filter must be a valid Solana mint address.');
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams({
          wallet: cleaned,
          days: String(windowDays),
        });
        if (mint?.trim()) qs.set('mint', mint.trim());

        const res = await apiFetch(`/api/execution-report?${qs.toString()}`);
        if (res.status === 401) {
          setError('Sign in with your Solana wallet to audit past sells.');
          setReport(null);
          return;
        }
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          setError(data?.error ?? 'Could not inspect this wallet right now.');
          setReport(null);
          return;
        }
        setReport(data);
      } catch {
        setError('Network error while checking wallet trades.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // Auto-run immediately when ?wallet= is provided or when user is already signed in
  useEffect(() => {
    if (sessionState.mode === 'loading' || autoCheckedRef.current) return;
    const targetWallet = queryWallet || signedWallet;
    if (!targetWallet) return;
    autoCheckedRef.current = true;
    runReport(targetWallet, queryWallet ? queryDays : days);
  }, [sessionState.mode, queryWallet, queryDays, signedWallet, days, runReport]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runReport(walletInput, days, mintFilter);
  };

  const copyAddr = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTx(text);
      setTimeout(() => setCopiedTx(null), 1500);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#171717]">
      <Navbar />

      <main className="mx-auto max-w-[1260px] px-4 pt-24 pb-20 sm:px-6 lg:px-12">
        <div className="border-b border-[#e6e6e1] pb-6">
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#737373]">
            Wallet Execution Check
          </p>
          <h1 className="mt-1.5 text-3xl font-semibold tracking-tight sm:text-4xl">
            See how much slippage cost your past sells
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#5c5c5c] sm:text-base">
            Paste any Solana wallet address. We compare each sell fill price against the pool price
            right before your order and show what splitting into 4 chunks would have saved.
          </p>
        </div>

        <Card className="mt-6">
          <CardContent className="p-4 sm:p-6">
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
              <div className="md:col-span-5">
                <label className="mb-1.5 block text-xs font-medium text-[#5c5c5c]">
                  Solana wallet address
                </label>
                <div className="relative">
                  <Wallet className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#737373]" />
                  <Input
                    value={walletInput}
                    onChange={(e) => setWalletInput(e.target.value)}
                    placeholder="Paste Solana wallet address..."
                    className="pl-9 font-mono text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="mb-1.5 block text-xs font-medium text-[#5c5c5c]">
                  Filter by token (optional)
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#737373]" />
                  <Input
                    value={mintFilter}
                    onChange={(e) => setMintFilter(e.target.value)}
                    placeholder="All tokens"
                    className="pl-9 font-mono text-xs sm:text-sm"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#5c5c5c]">
                  Lookback
                </label>
                <div className="flex rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] p-1">
                  {DAY_WINDOWS.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDays(d)}
                      className={cn(
                        'flex-1 rounded-md py-1.5 font-mono text-xs font-medium transition-colors',
                        days === d ? 'bg-[#171717] text-white' : 'text-[#5c5c5c] hover:text-[#171717]',
                      )}
                    >
                      {d}d
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-2">
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Checking…' : 'Audit wallet'}
                </Button>
              </div>
            </form>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f0eb] pt-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#737373]">Try live wallet:</span>
                {DEMO_WALLETS.map((demo) => (
                  <button
                    key={demo.wallet}
                    type="button"
                    onClick={() => {
                      setWalletInput(demo.wallet);
                      runReport(demo.wallet, days, mintFilter);
                    }}
                    className={cn(
                      'rounded-full border px-3 py-1 font-medium transition-colors',
                      walletInput.trim() === demo.wallet
                        ? 'border-[#171717] bg-[#171717] text-white'
                        : 'border-[#e6e6e1] bg-[#f7f7f4] text-[#171717] hover:border-[#c8c8c0]',
                    )}
                  >
                    {demo.name}{' '}
                    <span className={walletInput.trim() === demo.wallet ? 'text-white/75' : 'text-[#737373]'}>
                      {demo.handle}
                    </span>
                  </button>
                ))}
                {signedWallet && (
                  <button
                    type="button"
                    onClick={() => {
                      setWalletInput(signedWallet);
                      runReport(signedWallet, days, mintFilter);
                    }}
                    className="rounded-full border border-[#dfd9f6] bg-[#f3f0fc] px-3 py-1 font-mono font-medium text-[#5b45b8] hover:border-[#b5aaee]"
                  >
                    My wallet ({shortAddr(signedWallet, 4, 4)})
                  </button>
                )}
              </div>
              <Link to="/kols" className="font-medium text-[#635bff] hover:underline">
                See all 12 KOLs →
              </Link>
            </div>
          </CardContent>
        </Card>

        {error && (
          <Card className="mt-6 border-[#f5c2c7] bg-[#fdf2f2]">
            <CardContent className="flex items-start gap-2.5 p-5 text-sm text-[#7a271a]">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#b42318]" />
              <span>{error}</span>
            </CardContent>
          </Card>
        )}

        {report && (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-mono text-[#737373]">
                Audited {shortAddr(report.wallet, 6, 4)} · {report.window.days}d lookback
              </p>
              <Button type="button" size="sm" variant="outline" onClick={() => setShareOpen(true)} className="bg-white">
                <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share receipt
              </Button>
            </div>

            {/* 3-Metric Summary */}
            <div className="mt-3 grid grid-cols-1 gap-5 md:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Total sold ({report.window.days}d)</CardDescription>
                  <CardTitle className="font-mono text-3xl">
                    {formatUsd(report.totals?.soldUsd)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-[#5c5c5c]">
                  Across {report.totals?.sells ?? 0} on-chain sell transactions.
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Estimated exit slippage cost</CardDescription>
                  <CardTitle className="font-mono text-3xl text-[#b42318]">
                    {formatUsd(report.totals?.hiddenCostUsd)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-[#5c5c5c]">
                  {typeof report.totals?.hiddenCostPct === 'number'
                    ? `Average ${report.totals.hiddenCostPct.toFixed(2)}% below pre-trade pool price.`
                    : 'Compared against pool prices right before each sell.'}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription>Worst single sell</CardDescription>
                  <CardTitle className="font-mono text-3xl">
                    {report.totals?.worst ? formatUsd(report.totals.worst.hiddenCostUsd) : '$0'}
                  </CardTitle>
                </CardHeader>
                <CardContent className="text-xs text-[#5c5c5c]">
                  {report.totals?.worst?.tx ? (
                    <a
                      href={`https://solscan.io/tx/${report.totals.worst.tx}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-[#635bff] hover:underline"
                    >
                      Inspect tx {shortAddr(report.totals.worst.tx, 6, 4)}
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    'No large slippage events found.'
                  )}
                </CardContent>
              </Card>
            </div>

            {report.coverage?.note && (
              <p className="mt-3 text-xs text-[#737373]">{report.coverage.note}</p>
            )}

            {/* 4-Slice Ladder Savings Comparison */}
            <Card className="mt-6">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-lg">
                  <TrendingDown className="h-4 w-4 text-[#0a7f56]" />
                  What splitting into 4 orders would have cost
                </CardTitle>
                <CardDescription>
                  Tokens with at least 3 sells are compared against live 4-slice Jupiter exit quotes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {report.ladderComparison?.length ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Token</TableHead>
                          <TableHead>Total sold</TableHead>
                          <TableHead>Actual slip cost</TableHead>
                          <TableHead>4-slice estimate</TableHead>
                          <TableHead>Notes</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.ladderComparison.map((row) => (
                          <TableRow key={row.mint}>
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-2.5">
                                <TokenAvatar symbol={row.symbol} mint={row.mint} size="sm" />
                                <div>
                                  <div>{row.symbol ?? shortAddr(row.mint)}</div>
                                  <div className="font-mono text-[11px] text-[#737373]">
                                    {shortAddr(row.mint, 5, 4)}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono">{formatUsd(row.soldUsd)}</TableCell>
                            <TableCell className="font-mono text-[#b42318]">
                              {formatUsd(row.actualCostUsd)}
                            </TableCell>
                            <TableCell className="font-mono text-[#0a7f56]">
                              {typeof row.ladderCostUsd === 'number'
                                ? formatUsd(row.ladderCostUsd)
                                : '—'}
                            </TableCell>
                            <TableCell className="max-w-xs text-xs text-[#5c5c5c]">
                              {row.note ?? '—'}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p className="text-sm text-[#5c5c5c]">
                    {report.reasons?.ladderComparison ??
                      'Need at least 3 sells of the same token to run the 4-slice comparison.'}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Trade-by-Trade Audit */}
            <Card className="mt-6">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg">Verified on-chain sells</CardTitle>
                    <CardDescription>
                      Audited wallet{' '}
                      <button
                        type="button"
                        onClick={() => copyAddr(report.wallet)}
                        className="inline-flex items-center gap-1 font-mono text-[#171717] hover:text-[#635bff]"
                      >
                        {shortAddr(report.wallet, 6, 4)}
                        {copiedTx === report.wallet ? (
                          <Check className="h-3 w-3 text-[#0a7f56]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>{' '}
                      · updated {timeAgo(report.asOf)}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {report.trades?.length ? (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>When</TableHead>
                          <TableHead>Token</TableHead>
                          <TableHead>DEX / Pool</TableHead>
                          <TableHead>Sold (USD)</TableHead>
                          <TableHead>Slip cost</TableHead>
                          <TableHead>Solscan Tx</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {report.trades.slice(0, 40).map((t, idx) => (
                          <TableRow key={t.tx ?? idx}>
                            <TableCell className="whitespace-nowrap text-xs text-[#737373]">
                              {timeAgo(t.at)}
                            </TableCell>
                            <TableCell className="font-medium">
                              <div className="inline-flex items-center gap-2">
                                <TokenAvatar symbol={t.token.symbol} mint={t.token.mint} size="xs" />
                                <span>{t.token.symbol ?? shortAddr(t.token.mint, 4, 4)}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-xs text-[#5c5c5c]">
                              <span className="capitalize">{t.dex ?? 'Pool'}</span>
                              {t.pool ? ` · ${shortAddr(t.pool, 4, 4)}` : ''}
                            </TableCell>
                            <TableCell className="font-mono">{formatUsd(t.fillUsd)}</TableCell>
                            <TableCell className="font-mono text-xs">
                              {t.hiddenCostUsd !== null ? (
                                <span
                                  className={
                                    t.hiddenCostUsd > 20 ? 'font-medium text-[#b42318]' : 'text-[#5c5c5c]'
                                  }
                                >
                                  {formatUsd(t.hiddenCostUsd)}
                                  {typeof t.slippagePct === 'number'
                                    ? ` (${t.slippagePct.toFixed(2)}%)`
                                    : ''}
                                </span>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                            <TableCell className="font-mono text-xs">
                              {t.tx ? (
                                <a
                                  href={`https://solscan.io/tx/${t.tx}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 text-[#635bff] hover:underline"
                                >
                                  {shortAddr(t.tx, 5, 4)}
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : (
                                '—'
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : (
                  <p className="text-sm text-[#5c5c5c]">
                    {report.reasons?.trades ?? 'No sells found for this wallet in the selected window.'}
                  </p>
                )}
              </CardContent>
            </Card>

            {sessionState.mode === 'accounts' && !signedWallet && (
              <div className="mt-6 flex flex-col gap-3 rounded-xl border border-[#dfd9f6] bg-[#faf9fe] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-[#171717]">
                    Want automatic 5-minute exit alerts and bot API keys?
                  </p>
                  <p className="mt-0.5 text-xs text-[#5c5c5c]">
                    Sign in with Solana for free — read-only, never touches your funds.
                  </p>
                </div>
                <Button asChild size="sm" className="shrink-0">
                  <Link to={loginHref}>Sign in with Solana</Link>
                </Button>
              </div>
            )}
          </>
        )}
      </main>

      <Footer />

      <ShareCardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={
          report
            ? {
                kind: 'wallet',
                wallet: report.wallet,
                days: report.window.days,
                sells: report.totals?.sells ?? 0,
                soldUsd: report.totals?.soldUsd ?? 0,
                hiddenCostUsd: report.totals?.hiddenCostUsd ?? 0,
                hiddenCostPct: report.totals?.hiddenCostPct ?? null,
                ladderSavingsUsd: (report.ladderComparison ?? []).reduce(
                  (sum, r) =>
                    typeof r.ladderCostUsd === 'number'
                      ? sum + Math.max(0, r.actualCostUsd - r.ladderCostUsd)
                      : sum,
                  0,
                ),
              }
            : null
        }
      />
    </div>
  );
}
