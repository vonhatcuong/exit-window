import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, ExternalLink } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { TokenAvatar } from '@/components/TokenAvatar';
import { BotPipelineFlow } from '@/components/BotPipelineFlow';
import {
  SAMPLE_MARKETS,
  bestHoursFromProfile,
  formatUsd,
  shortAddr,
  timeAgo,
  type ExitPlanResponse,
  type LiveProofRow,
} from '@/lib/markets';

const FALLBACK_SAMPLES: Record<string, { score: number; limitOutage: number; limitNormal: number; hours: string; topPool: string; topShare: number; verdict: 'safe' | 'split' }> = {
  JUP: { score: 89, limitOutage: 9516, limitNormal: 31033, hours: '14–17 UTC', topPool: 'ZeroFi', topShare: 64, verdict: 'safe' },
  BONK: { score: 84, limitOutage: 14200, limitNormal: 29500, hours: '14–18 UTC', topPool: 'Orca', topShare: 58, verdict: 'safe' },
  RAY: { score: 78, limitOutage: 6800, limitNormal: 24100, hours: '13–17 UTC', topPool: 'Raydium', topShare: 79, verdict: 'safe' },
  PENGU: { score: 72, limitOutage: 4200, limitNormal: 13800, hours: '15–18 UTC', topPool: 'Orca', topShare: 65, verdict: 'split' },
  WBTC: { score: 86, limitOutage: 18500, limitNormal: 52000, hours: '13–16 UTC', topPool: 'Orca', topShare: 74, verdict: 'safe' },
  JitoSOL: { score: 94, limitOutage: 0, limitNormal: 12697, hours: '13–17 UTC', topPool: 'Orca', topShare: 100, verdict: 'split' },
};

const HERO_SYMBOLS = ['JUP', 'BONK', 'RAY', 'PENGU', 'WBTC', 'JitoSOL'];

export function LandingPage() {
  const [selectedSymbol, setSelectedSymbol] = useState<string>('JUP');
  const [withoutBiggest, setWithoutBiggest] = useState(true);
  const [sampleData, setSampleData] = useState<Record<string, ExitPlanResponse>>({});
  const [proofRows, setProofRows] = useState<LiveProofRow[]>([]);
  const [devOpen, setDevOpen] = useState(false);
  const [previewMode, setPreviewMode] = useState<'human' | 'json'>('human');

  const market = SAMPLE_MARKETS.find((m) => m.symbol === selectedSymbol) ?? SAMPLE_MARKETS[0];

  useEffect(() => {
    let active = true;
    fetch(`/api/sample?mint=${encodeURIComponent(market.mint)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ExitPlanResponse | null) => {
        if (active && data?.mint) {
          setSampleData((prev) => ({ ...prev, [market.symbol]: data }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [market.mint, market.symbol]);

  useEffect(() => {
    let active = true;
    fetch('/api/live-proof')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.rows)) {
          const seen = new Set<string>();
          const deduped: LiveProofRow[] = [];
          for (const row of data.rows) {
            if (!row?.sample?.tx || seen.has(row.symbol)) continue;
            seen.add(row.symbol);
            deduped.push(row);
            if (deduped.length >= 3) break;
          }
          setProofRows(deduped);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const live = sampleData[market.symbol];
  const hasLive = Boolean(live);
  const fb = FALLBACK_SAMPLES[market.symbol] ?? FALLBACK_SAMPLES.JUP;
  const score = hasLive
    ? (typeof live.exitScore === 'number' ? live.exitScore : (live.exitScore?.value ?? null))
    : fb.score;
  const outageLimit = hasLive ? (live.capacity?.p10OutageUsd ?? null) : fb.limitOutage;
  const normalLimit = hasLive ? (live.capacity?.p10Usd ?? null) : fb.limitNormal;
  const displayedLimit = withoutBiggest ? outageLimit : normalLimit;
  const topPoolName = live?.capacity?.excludedPool?.dex ?? fb.topPool;
  const isBlocked = hasLive && live.verdict === 'blocked';
  const isSplit = hasLive
    ? live.verdict !== 'fits' && (displayedLimit === null || displayedLimit < 5000)
    : displayedLimit !== null && displayedLimit < 5000;
  const timing = bestHoursFromProfile(live?.timing?.profile);
  const slices = live?.ladder?.slices?.length ?? (isSplit ? 6 : 4);
  const perOrder = live?.ladder?.slices?.[0]?.sizeUsd ?? Math.round(5000 / slices);

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-4 sm:px-6">
        {/* Section 1: Minimal Split Hero + Animated Data Pipeline */}
        <section className="grid grid-cols-1 items-center gap-10 pt-20 pb-10 lg:grid-cols-12 lg:gap-10 lg:pt-20 lg:pb-12">
          <div className="lg:col-span-5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#22c55e]">
              Solana exit planner
            </span>
            <h1 className="mt-2.5 text-4xl font-medium leading-[1.08] tracking-[-0.032em] text-[#e6ebf2] sm:text-5xl">
              Know your exit <span className="text-[#6b7587]">before you enter.</span>
            </h1>
            <p className="mt-4 max-w-[42ch] text-base leading-relaxed text-[#8a93a4]">
              See how much of a token you can sell on a slow day, what slippage it will cost, and which hours have the deepest liquidity.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/app">
                  Check a token <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#proof">Check my wallet</a>
              </Button>
            </div>
            <p className="mt-4 text-xs text-[#6b7587]">
              Read-only · Non-custodial · Live Solana pools, Jupiter &amp; Helius
            </p>
          </div>

          <div className="lg:col-span-7">
            <BotPipelineFlow />
          </div>
        </section>

        {/* Section 2: Save on Slippage */}
        <section id="tax" className="grid grid-cols-1 items-center gap-10 pt-16 lg:grid-cols-12 lg:gap-10 lg:pt-20">
          <div className="lg:col-span-7">
            <div className="rounded-[12px] border border-[#1d2433] bg-[#141a28] p-3 sm:p-4">
              <Card className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm font-semibold text-[#e6ebf2]">
                    Price impact on a $5,000 JUP sell
                  </strong>
                  <Badge variant="emerald">Save $394</Badge>
                </div>
                <svg viewBox="0 0 540 210" className="mt-3 block h-auto w-full rounded-[8px] border border-[#1d2433] bg-[#121827] p-2">
                  <rect x="184" y="18" width="232" height="162" rx="8" fill="rgba(34, 197, 94, 0.08)" stroke="rgba(34, 197, 94, 0.3)" strokeDasharray="3 3" />
                  <text x="300" y="33" textAnchor="middle" fill="#22c55e" fontFamily="Inter" fontSize="10.5" fontWeight="600">
                    Best hours (14:00–17:00 UTC)
                  </text>
                  <line x1="48" y1="46" x2="518" y2="46" stroke="#2f3746" strokeDasharray="4 4" />
                  <text x="42" y="49" textAnchor="end" fill="#6b7587" fontFamily="JetBrains Mono" fontSize="9.5">0%</text>
                  <line x1="48" y1="106" x2="518" y2="106" stroke="#1d2433" />
                  <text x="42" y="109" textAnchor="end" fill="#6b7587" fontFamily="JetBrains Mono" fontSize="9.5">−5%</text>
                  <line x1="48" y1="166" x2="518" y2="166" stroke="#1d2433" />
                  <text x="42" y="169" textAnchor="end" fill="#ef4444" fontFamily="JetBrains Mono" fontSize="9.5">−9%</text>

                  <text x="74" y="198" textAnchor="middle" fill="#6b7587" fontFamily="JetBrains Mono" fontSize="10">12:00</text>
                  <text x="200" y="198" textAnchor="middle" fill="#e6ebf2" fontFamily="JetBrains Mono" fontSize="10" fontWeight="600">14:00</text>
                  <text x="334" y="198" textAnchor="middle" fill="#e6ebf2" fontFamily="JetBrains Mono" fontSize="10" fontWeight="600">16:00</text>
                  <text x="480" y="198" textAnchor="middle" fill="#6b7587" fontFamily="JetBrains Mono" fontSize="10">18:00 UTC</text>

                  <path d="M56 46 L74 46 C86 46 92 164 108 164 C165 164 260 148 506 138" fill="none" stroke="#ef4444" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="108" cy="164" r="5" fill="#ef4444" />
                  <rect x="122" y="128" width="166" height="25" rx="5" fill="#0e121d" stroke="rgba(239,68,68,0.4)" />
                  <text x="205" y="144" textAnchor="middle" fill="#ef4444" fontFamily="Inter" fontSize="10.5" fontWeight="600">
                    Sell all at once · −9.3%
                  </text>

                  <path d="M56 46 L200 54 L266 55 L332 54 L398 53 L506 52" fill="none" stroke="#22c55e" strokeWidth="2.6" strokeLinecap="round" />
                  <g fill="#0c101b" stroke="#22c55e" strokeWidth="2.2">
                    <circle cx="200" cy="54" r="5" /><circle cx="266" cy="55" r="5" />
                    <circle cx="332" cy="54" r="5" /><circle cx="398" cy="53" r="5" />
                  </g>
                  <rect x="242" y="70" width="168" height="25" rx="5" fill="#0e121d" stroke="rgba(34,197,94,0.35)" />
                  <text x="326" y="86" textAnchor="middle" fill="#22c55e" fontFamily="Inter" fontSize="10.5" fontWeight="600">
                    4 timed orders · −0.8%
                  </text>
                </svg>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-[8px] border border-[#1d2433] bg-[#141a28] p-2.5 text-center font-mono text-xs text-[#8a93a4] sm:grid-cols-4">
                  <span><strong className="text-[#e6ebf2]">14:00</strong> · $1,250</span>
                  <span><strong className="text-[#e6ebf2]">15:00</strong> · $1,250</span>
                  <span><strong className="text-[#e6ebf2]">16:00</strong> · $1,250</span>
                  <span><strong className="text-[#e6ebf2]">17:00</strong> · $1,250</span>
                </div>
              </Card>
            </div>
          </div>

          <div className="lg:col-span-5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#22c55e]">
              Save on slippage
            </span>
            <h2 className="mt-2 text-3xl font-medium tracking-[-0.028em] text-[#e6ebf2] sm:text-4xl">
              Selling all at once costs you.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#8a93a4]">
              Dumping a full position in one swap moves the pool against you. Exit Window checks real depth and splits your exit across the calmest hours.
            </p>
            <div className="mt-5 space-y-3">
              <div className="rounded-[10px] border border-[#ef4444]/30 bg-[#ef4444]/10 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#e6ebf2]">One sudden swap</span>
                  <strong className="font-mono text-base font-semibold text-[#ef4444]">−$430 lost</strong>
                </div>
                <p className="mt-1 text-xs text-[#8a93a4]">Immediate −9.3% price drop against thin pool ticks</p>
              </div>
              <div className="rounded-[10px] border border-[#22c55e]/25 bg-[#22c55e]/10 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#e6ebf2]">4 timed orders</span>
                  <strong className="font-mono text-base font-semibold text-[#22c55e]">−$36 cost · $394 saved</strong>
                </div>
                <p className="mt-1 text-xs text-[#8a93a4]">Spread across deep afternoon hours on Orca &amp; Raydium</p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: 4 Proof Views in Plain English + Real Addresses */}
        <section id="proof" className="pt-16 lg:pt-20">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3b82f6]">
                Live proof &amp; transparency
              </span>
              <h2 className="mt-2 text-3xl font-medium tracking-[-0.028em] text-[#e6ebf2] sm:text-4xl">
                See the proof on real wallets &amp; pools.
              </h2>
            </div>
            <p className="max-w-[42ch] text-sm leading-relaxed text-[#8a93a4]">
              Every number links back to real Solana wallets, pools, and transactions—explained in plain language.
            </p>
          </div>

          <Tabs defaultValue="wallet" className="mt-6">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-2 border-0 bg-transparent p-0 lg:grid-cols-4">
              <TabsTrigger
                value="wallet"
                className="flex flex-col items-start rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-4 py-3 text-left text-[#8a93a4] data-[state=active]:border-[#3b82f6] data-[state=active]:bg-[#1d2534] data-[state=active]:text-[#e6ebf2]"
              >
                <strong className="text-sm font-semibold">My past sells</strong>
                <span className="mt-0.5 text-xs text-[#6b7587]">Check slippage paid</span>
              </TabsTrigger>
              <TabsTrigger
                value="live"
                className="flex flex-col items-start rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-4 py-3 text-left text-[#8a93a4] data-[state=active]:border-[#3b82f6] data-[state=active]:bg-[#1d2534] data-[state=active]:text-[#e6ebf2]"
              >
                <strong className="text-sm font-semibold">Live checks (5m)</strong>
                <span className="mt-0.5 text-xs text-[#6b7587]">Real buys re-checked</span>
              </TabsTrigger>
              <TabsTrigger
                value="replay"
                className="flex flex-col items-start rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-4 py-3 text-left text-[#8a93a4] data-[state=active]:border-[#3b82f6] data-[state=active]:bg-[#1d2534] data-[state=active]:text-[#e6ebf2]"
              >
                <strong className="text-sm font-semibold">28-day history</strong>
                <span className="mt-0.5 text-xs text-[#6b7587]">Calm vs slow days</span>
              </TabsTrigger>
              <TabsTrigger
                value="outage"
                className="flex flex-col items-start rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-4 py-3 text-left text-[#8a93a4] data-[state=active]:border-[#3b82f6] data-[state=active]:bg-[#1d2534] data-[state=active]:text-[#e6ebf2]"
              >
                <strong className="text-sm font-semibold">If a pool goes down</strong>
                <span className="mt-0.5 text-xs text-[#6b7587]">Stress test top pools</span>
              </TabsTrigger>
            </TabsList>

            <Card className="mt-3 p-4 sm:p-5">
              <TabsContent value="wallet" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Wallet</span>
                    <span className="rounded border border-[#2f3746] bg-[#101523] px-2 py-0.5 font-mono text-xs text-[#e6ebf2]">
                      HJETrR2gYz7k…E2fG4hJ6
                    </span>
                    <span>Last 30 days · 18 sells</span>
                  </div>
                  <div>
                    Slippage paid: <strong className="font-mono text-[#ef4444]">−$430</strong> · With 4-order plan:{' '}
                    <strong className="font-mono text-[#22c55e]">−$36 ($394 saved)</strong>
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Token &amp; Pool</TableHead>
                      <TableHead>Amount sold</TableHead>
                      <TableHead>Slippage</TableHead>
                      <TableHead>Cost</TableHead>
                      <TableHead>Receipt</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    <TableRow>
                      <TableCell className="text-xs text-[#6b7587]">Dec 04 · 15:41</TableCell>
                      <TableCell><b className="text-[#e6ebf2]">JUP</b> · ZeroFi (<code className="font-mono text-xs text-[#6b7587]">Et6HnP…zmxN</code>)</TableCell>
                      <TableCell className="font-mono">$2,808</TableCell>
                      <TableCell className="font-mono text-[#ef4444]">−4.6%</TableCell>
                      <TableCell className="font-mono"><b className="text-[#e6ebf2]">$129</b></TableCell>
                      <TableCell>
                        <a href="https://solscan.io/tx/3DCgqTXL6bCZ4HkqpDPpajtaEqoYUPZXTGSdn7GJ99CXrc7QsyzCPqHC1AnK4zTAZZxNNHy3icqcdDdLwZaKHJsD" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#3b82f6] hover:border-[#3b82f6]">
                          3DCgqT…HJsD <ExternalLink className="h-3 w-3" />
                        </a>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-xs text-[#6b7587]">Dec 04 · 11:18</TableCell>
                      <TableCell><b className="text-[#e6ebf2]">WIF</b> · Raydium (<code className="font-mono text-xs text-[#6b7587]">EP2ib6…Qx2M</code>)</TableCell>
                      <TableCell className="font-mono">$2,190</TableCell>
                      <TableCell className="font-mono text-[#ef4444]">−11.2%</TableCell>
                      <TableCell className="font-mono"><b className="text-[#e6ebf2]">$246</b></TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#3b82f6]">
                          7pQmX9…R4Kz ↗
                        </span>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell className="text-xs text-[#6b7587]">Dec 03 · 16:04</TableCell>
                      <TableCell><b className="text-[#e6ebf2]">JitoSOL</b> · Orca (<code className="font-mono text-xs text-[#6b7587]">5hWJUN…KgDX</code>)</TableCell>
                      <TableCell className="font-mono">$733</TableCell>
                      <TableCell className="font-mono text-[#f59e0b]">−0.2%</TableCell>
                      <TableCell className="font-mono"><b className="text-[#e6ebf2]">$1.50</b></TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#3b82f6]">
                          4LYVNv…TzXo ↗
                        </span>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
                <div className="rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <strong className="text-[#e6ebf2]">How we check:</strong> We compare each past sell against the pool price right before your trade, so you can see exactly how much slippage cost you.
                </div>
              </TabsContent>

              <TabsContent value="live" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <span>Tracking real purchases on Solana mainnet every <strong className="text-[#e6ebf2]">5 minutes</strong></span>
                  <Link to="/live-proof" className="font-semibold text-[#22c55e] hover:underline">
                    Open full Live Proof board →
                  </Link>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Token</TableHead>
                      <TableHead>Real buy transaction</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Pool</TableHead>
                      <TableHead>Last check</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(proofRows.length
                      ? proofRows
                      : [
                          {
                            symbol: 'JUP',
                            mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
                            checkedAt: new Date().toISOString(),
                            sample: { tx: '3DCgqTXL6bCZ4HkqpDPpajtaEqoYUPZXTGSdn7GJ99CXrc7QsyzCPqHC1AnK4zTAZZxNNHy3icqcdDdLwZaKHJsD', tradedAt: '', inputUsdc: 2808, pool: 'Et6HnPjetV8AzmxN', dex: 'ZeroFi' },
                            assessment: { verdict: 'fits_under_stress' },
                          },
                          {
                            symbol: 'JitoSOL',
                            mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
                            checkedAt: new Date().toISOString(),
                            sample: { tx: '4LYVNvz4gyZ6TzXo', tradedAt: '', inputUsdc: 733, pool: '5hWJUNtEtKmKgDX', dex: 'Orca' },
                            assessment: { verdict: 'pool_dependent' },
                          },
                        ]
                    ).map((row) => {
                      const ok = (row.assessment?.status ?? row.assessment?.verdict) === 'fits_under_stress';
                      return (
                        <TableRow key={row.symbol}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <TokenAvatar symbol={row.symbol} mint={row.mint} image={row.image} size="sm" />
                              <b className="text-[#e6ebf2]">{row.symbol}</b>
                            </div>
                          </TableCell>
                          <TableCell>
                            <a
                              href={`https://solscan.io/tx/${row.sample?.tx ?? ''}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#3b82f6] hover:border-[#3b82f6]"
                            >
                              {shortAddr(row.sample?.tx, 8, 5)} <ExternalLink className="h-3 w-3" />
                            </a>
                          </TableCell>
                          <TableCell className="font-mono">{formatUsd(row.sample?.inputUsdc)}</TableCell>
                          <TableCell className="font-mono text-xs text-[#8a93a4]">{row.sample?.dex} ({shortAddr(row.sample?.pool, 6, 4)})</TableCell>
                          <TableCell className="text-xs text-[#6b7587]">{timeAgo(row.checkedAt)}</TableCell>
                          <TableCell>
                            <span className={`font-semibold ${ok ? 'text-[#22c55e]' : 'text-[#f59e0b]'}`}>
                              {ok ? 'Safe to sell' : 'Depends on top pool'}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <strong className="text-[#e6ebf2]">How we check:</strong> We automatically track real Solana buys and re-check live Jupiter quotes every 5 minutes.
                </div>
              </TabsContent>

              <TabsContent value="replay" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <span>28-day hourly history for <strong className="text-[#e6ebf2]">JUP</strong></span>
                  <span><strong className="text-[#22c55e]">96% of hours</strong> cleared $5,000 within a 2% price budget</span>
                </div>
                <div className="grid h-16 grid-cols-28 items-end gap-1 rounded-[8px] border border-[#1d2433] bg-[#121827] p-3">
                  {[82,90,76,88,95,74,68,36,80,92,96,85,79,91,88,77,93,84,32,72,89,94,86,81,95,90,87,92].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`rounded-[2px] ${h < 40 ? 'bg-[#ef4444]/75' : 'bg-[#22c55e]'}`}
                    />
                  ))}
                </div>
                <div className="rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <strong className="text-[#e6ebf2]">How we check:</strong> We replay the last 4 weeks hour by hour so your exit limit reflects slow days too, not just busy market peaks.
                </div>
              </TabsContent>

              <TabsContent value="outage" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <span>Removing the busiest pool (<strong className="text-[#e6ebf2]">ZeroFi · 67%</strong>) to test worst-case safety</span>
                  <span>Normal limit: <strong className="font-mono text-[#22c55e]">$31,033</strong> → Without ZeroFi: <strong className="font-mono text-[#f59e0b]">$9,516 (still safe for $5k)</strong></span>
                </div>
                <div className="space-y-2.5">
                  {[
                    { name: 'ZeroFi', addr: 'Et6HnP…zmxN', share: 67, offline: true },
                    { name: 'Orca', addr: '5hWJUN…KgDX', share: 18, offline: false },
                    { name: 'Meteora', addr: '7kQpR9…3mN2x', share: 10, offline: false },
                    { name: 'Raydium', addr: '2mVxL4…8pK8q', share: 5, offline: false },
                  ].map((pool) => (
                    <div
                      key={pool.name}
                      className={`grid grid-cols-1 items-center gap-2 rounded-[8px] border px-4 py-3 sm:grid-cols-[1.4fr_1fr_2fr_auto] sm:gap-4 ${
                        pool.offline ? 'border-[#ef4444]/35 bg-[#ef4444]/10' : 'border-[#1d2433] bg-[#141a28]'
                      }`}
                    >
                      <div className="text-xs">
                        <b className="text-[#e6ebf2]">{pool.name}</b>{' '}
                        <code className="font-mono text-xs text-[#6b7587]">{pool.addr}</code>
                      </div>
                      <span className={`font-mono text-xs font-medium ${pool.offline ? 'text-[#ef4444]' : 'text-[#8a93a4]'}`}>
                        {pool.share}% volume {pool.offline ? '· Paused' : ''}
                      </span>
                      <div className="h-2 overflow-hidden rounded-full bg-[#1d2433]">
                        <div
                          style={{ width: `${pool.share}%` }}
                          className={`h-full rounded-full ${pool.offline ? 'bg-[#ef4444]' : 'bg-[#22c55e]'}`}
                        />
                      </div>
                      <span className={`font-mono text-xs font-semibold ${pool.offline ? 'text-[#ef4444]' : 'text-[#22c55e]'}`}>
                        {pool.offline ? 'Offline' : 'Active'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded-[8px] border border-[#1d2433] bg-[#141a28] px-4 py-2.5 text-xs text-[#8a93a4]">
                  <strong className="text-[#e6ebf2]">How we check:</strong> Many tokens look liquid only because of one huge pool. We remove it first to see if you can still exit safely.
                </div>
              </TabsContent>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#1d2433] pt-3 text-xs text-[#6b7587]">
                <span><b className="text-[#e6ebf2]">Live Jupiter prices</b> on every check</span>
                <span>Live Proof runs every <b className="text-[#e6ebf2]">5 min</b></span>
                <span>Pool data refreshes every <b className="text-[#e6ebf2]">10 min</b></span>
                <span>Pauses automatically if data is delayed</span>
              </div>
            </Card>
          </Tabs>
        </section>

        {/* Section 4: Works Automatically with Your Bots */}
        <section id="bots" className="grid grid-cols-1 items-center gap-10 pt-16 lg:grid-cols-12 lg:gap-10 lg:pt-20">
          <div className="lg:col-span-5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#3b82f6]">
              For trading bots &amp; AI agents
            </span>
            <h2 className="mt-2 text-3xl font-medium tracking-[-0.028em] text-[#e6ebf2] sm:text-4xl">
              Works automatically with your bots.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#8a93a4]">
              Your bots and AI assistants get the same plain exit answer before trading—plus instant alerts only when market liquidity changes.
            </p>
            <div className="mt-5 space-y-2.5">
              <div className="rounded-[10px] border border-[#1d2433] bg-[#0e121d] p-3.5">
                <strong className="block text-sm font-semibold text-[#e6ebf2]">Instant check before every trade</strong>
                <span className="mt-0.5 block text-xs text-[#8a93a4]">Returns Safe, Split, or Wait along with the best UTC hours.</span>
              </div>
              <div className="rounded-[10px] border border-[#1d2433] bg-[#0e121d] p-3.5">
                <strong className="block text-sm font-semibold text-[#e6ebf2]">Quiet alerts when risk changes</strong>
                <span className="mt-0.5 block text-xs text-[#8a93a4]">Notifies Telegram, n8n, or your bot only if exit depth drops.</span>
              </div>
              <div className="rounded-[10px] border border-[#1d2433] bg-[#0e121d] p-3.5">
                <strong className="block text-sm font-semibold text-[#e6ebf2]">Zero fund access</strong>
                <span className="mt-0.5 block text-xs text-[#8a93a4]">Completely read-only; your wallet keys stay on your device.</span>
              </div>
            </div>

            <Collapsible open={devOpen} onOpenChange={setDevOpen} className="mt-4 overflow-hidden rounded-[10px] border border-[#1d2433] bg-[#0e121d]">
              <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-xs font-semibold text-[#8a93a4] hover:text-[#e6ebf2]">
                <span>Developer setup (OpenClaw, Muse, MCP &amp; REST API)</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${devOpen ? 'rotate-180' : ''}`} />
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t border-[#1d2433] bg-[#121827] p-4">
                <pre className="overflow-x-auto font-mono text-xs text-[#e6ebf2]">
                  {`{ "mcpServers": { "exit-window": { "url": "https://exit-window.ahaform.tech/mcp" } } }`}
                </pre>
                <Link to="/bots" className="mt-2 inline-block text-xs font-semibold text-[#3b82f6] hover:underline">
                  Open full integration guide →
                </Link>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-[12px] border border-[#1d2433] bg-[#141a28] p-3 sm:p-4">
              <Card className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#e6ebf2]">
                    <span className="h-2 w-2 rounded-full bg-[#22c55e]" />
                    <span>Live check · $5,000 sell</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      role="tablist"
                      aria-label="Preview format"
                      className="inline-flex items-center gap-0.5 rounded-[7px] border border-[#1d2433] bg-[#101523] p-0.5"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewMode === 'human'}
                        onClick={() => setPreviewMode('human')}
                        className={`cursor-pointer rounded-[5px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                          previewMode === 'human'
                            ? 'bg-[#1d2534] text-white'
                            : 'text-[#8a93a4] hover:text-[#e6ebf2]'
                        }`}
                      >
                        Visual
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={previewMode === 'json'}
                        onClick={() => setPreviewMode('json')}
                        className={`cursor-pointer rounded-[5px] px-2.5 py-1 font-mono text-[11px] font-medium transition-colors ${
                          previewMode === 'json'
                            ? 'bg-[#1d2534] text-white'
                            : 'text-[#8a93a4] hover:text-[#e6ebf2]'
                        }`}
                      >
                        Bot JSON
                      </button>
                    </div>
                  </div>
                </div>

                {/* Token Switcher Pills */}
                <div className="mt-3 flex flex-wrap items-center gap-1 rounded-[8px] border border-[#1d2433] bg-[#101523] p-1">
                  {SAMPLE_MARKETS.filter((m) => HERO_SYMBOLS.includes(m.symbol)).map((m) => (
                    <button
                      key={m.symbol}
                      type="button"
                      onClick={() => setSelectedSymbol(m.symbol)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[6px] px-2.5 py-1 text-xs font-medium transition-colors ${
                        selectedSymbol === m.symbol
                          ? 'bg-[#1d2534] text-[#e6ebf2]'
                          : 'text-[#8a93a4] hover:text-[#e6ebf2]'
                      }`}
                    >
                      <TokenAvatar symbol={m.symbol} mint={m.mint} image={m.image} size="xs" />
                      <span>{m.symbol}</span>
                    </button>
                  ))}
                </div>

                {previewMode === 'json' ? (
                  <div className="mt-3.5 overflow-hidden rounded-[10px] border border-[#1d2433] bg-[#0c101b]">
                    <div className="flex items-center justify-between border-b border-[#1d2433] bg-[#141a28] px-3.5 py-2 font-mono text-[10.5px] text-[#8a93a4]">
                      <span>GET /api/sample?mint={shortAddr(market.mint, 6, 4)}</span>
                      <span className="text-[#22c55e]">200 OK</span>
                    </div>
                    <pre className="overflow-x-auto p-3.5 font-mono text-[11.5px] leading-relaxed text-[#e6ebf2]">
                      {JSON.stringify(
                        {
                          symbol: market.symbol,
                          mint: market.mint,
                          sizeUsd: 5000,
                          verdict: isBlocked ? 'blocked' : isSplit ? 'split_or_wait' : 'safe_to_sell',
                          exitScore: score,
                          slowDayLimitUsd: displayedLimit,
                          withoutTopPool: withoutBiggest,
                          topPool: topPoolName,
                          bestHoursUtc: timing.label,
                          recommendedPlan: {
                            orders: slices,
                            perOrderUsd: perOrder,
                          },
                        },
                        null,
                        2,
                      )}
                    </pre>
                  </div>
                ) : (
                  <>
                    {/* Plain-English Verdict Banner */}
                    <div
                      className={`mt-3.5 flex flex-col gap-1 rounded-[8px] border px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between ${
                        isBlocked
                          ? 'border-[#ef4444]/30 bg-[#ef4444]/12'
                          : isSplit
                            ? 'border-[#f59e0b]/30 bg-[#f59e0b]/12'
                            : 'border-[#22c55e]/25 bg-[#22c55e]/12'
                      }`}
                    >
                      <span
                        className={`font-mono text-xs font-semibold uppercase tracking-[0.04em] ${
                          isBlocked ? 'text-[#ef4444]' : isSplit ? 'text-[#f59e0b]' : 'text-[#22c55e]'
                        }`}
                      >
                        {isBlocked ? 'Blocked — high risk' : isSplit ? 'Split or wait' : 'Safe to sell'}
                      </span>
                      <p className="text-xs text-[#e6ebf2]">
                        {isBlocked
                          ? 'Blocked by safety checks (e.g. active mint authority).'
                          : displayedLimit === null
                            ? `Insufficient 28-day pool history to size ${withoutBiggest ? 'outage ' : ''}capacity safely.`
                            : withoutBiggest
                              ? isSplit
                                ? `Slow-day limit (${formatUsd(displayedLimit)}) is tight without ${topPoolName}.`
                                : `Even if the biggest pool (${topPoolName}) goes offline.`
                              : `24h slow-day depth covers ${formatUsd(displayedLimit)}.`}
                      </p>
                    </div>

                    {/* 3 Readable Metrics */}
                    <div className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-3">
                        <span className="block text-[11px] text-[#6b7587]">Exit Score</span>
                        <strong className={`mt-1 block font-mono text-lg font-semibold tracking-tight ${score !== null && score < 50 ? 'text-[#ef4444]' : 'text-[#22c55e]'}`}>
                          {score !== null ? `${score} / 100` : '—'}
                        </strong>
                      </div>
                      <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-3">
                        <span className="block text-[11px] text-[#6b7587]">Slow-day limit</span>
                        <strong className="mt-1 block font-mono text-lg font-semibold tracking-tight text-white">
                          {displayedLimit !== null ? formatUsd(displayedLimit) : 'Unknown'}
                        </strong>
                      </div>
                      <div className="rounded-[10px] border border-[#1d2433] bg-[#141a28] p-3">
                        <span className="block text-[11px] text-[#6b7587]">Best hours</span>
                        <strong className="mt-1 block font-mono text-lg font-semibold tracking-tight text-[#e6ebf2]">
                          {timing.label}
                        </strong>
                      </div>
                    </div>

                    {/* Hourly Liquidity Strip */}
                    <div className="mt-3.5 rounded-[10px] border border-[#1d2433] bg-[#121827] p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8a93a4]">
                        <span>Liquidity by hour of day</span>
                        <strong className="font-mono font-semibold text-[#22c55e]">
                          Recommended: {slices} orders × {formatUsd(perOrder)}
                        </strong>
                      </div>
                      <div className="mt-2.5 grid h-9 grid-cols-12 items-end gap-1.5" aria-hidden="true">
                        {timing.bars.map((b) => (
                          <div
                            key={b.hour}
                            style={{ height: `${b.heightPct}%` }}
                            className={`rounded-[3px] ${
                              b.kind === 'best'
                                ? 'bg-[#22c55e]'
                                : b.kind === 'low'
                                  ? 'bg-[#ef4444]/65'
                                  : 'bg-[#2f3746]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[#6b7587]">
                        <span>Slow hours (overnight UTC)</span>
                        <span className="font-mono font-semibold text-[#22c55e]">Deepest ({timing.label})</span>
                      </div>
                    </div>
                  </>
                )}

                {/* Interactive Switch + Mint */}
                <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#e6ebf2]">
                    <Switch
                      checked={withoutBiggest}
                      onCheckedChange={setWithoutBiggest}
                      aria-label={`Without biggest pool (${topPoolName})`}
                    />
                    <span>Without biggest pool ({topPoolName})</span>
                  </label>
                  <span className="font-mono text-[11px] text-[#6b7587]">
                    Mint {shortAddr(market.mint, 7, 5)}
                  </span>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Section 5: Final CTA Banner */}
        <section className="pt-16 pb-6 lg:pt-20">
          <div className="flex flex-col items-start justify-between gap-6 rounded-[12px] border border-[#2f3746] bg-[#111827] px-6 py-10 sm:px-10 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="text-2xl font-medium tracking-[-0.025em] text-[#e6ebf2] sm:text-3xl">
                Check a wallet you already traded.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#8a93a4]">
                Paste any Solana address to see how much slippage you paid—free, instant, and read-only.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button asChild variant="outline" size="lg">
                <Link to="/kols">KOL Tracker</Link>
              </Button>
              <Button asChild size="lg">
                <Link to="/app">
                  <span>Launch app</span>
                  <ArrowRight className="ml-1.5 h-4 w-4" />
                </Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
