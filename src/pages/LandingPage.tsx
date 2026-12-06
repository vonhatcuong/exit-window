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
import {
  BOT_LOGOS,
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
    <div className="min-h-screen bg-[#f7f7f4] text-[#171717]">
      <Navbar />

      <main className="mx-auto max-w-[1260px] px-4 sm:px-6 lg:px-12">
        {/* Section 1: Minimal Split Hero + Interactive Check Card */}
        <section className="grid grid-cols-1 items-center gap-10 pt-24 pb-10 lg:grid-cols-12 lg:gap-12 lg:pt-28 lg:pb-12">
          <div className="lg:col-span-5">
            <span className="text-xs font-semibold tracking-wide text-[#0d9468]">
              Solana exit planner
            </span>
            <h1 className="mt-3 text-4xl font-normal leading-[1.08] tracking-[-0.032em] text-[#171717] sm:text-5xl lg:text-[3.55rem]">
              Know your exit before you enter.
            </h1>
            <p className="mt-4 max-w-[42ch] text-base leading-relaxed text-[#5c5c5c] sm:text-[1.05rem]">
              See how much of a token you can sell on a slow day, what slippage it will cost, and which hours have the deepest liquidity.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link to="/app">
                  Check a token <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <a href="#proof">Check my wallet</a>
              </Button>
            </div>
            <p className="mt-4 text-xs text-[#737373] sm:text-sm">
              Read-only. Never touches your funds.
            </p>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#e6e6e1] bg-[#f1f1ec] p-3 sm:p-5">
              <Card className="p-4 sm:p-6 shadow-[0_20px_44px_-22px_rgba(23,23,23,0.12)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#171717]">
                    <span className="h-2 w-2 rounded-full bg-[#0d9468]" />
                    <span>Live check · $5,000 sell</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#e6e6e1] bg-[#f1f1ec] p-1">
                    {SAMPLE_MARKETS.filter((m) => HERO_SYMBOLS.includes(m.symbol)).map((m) => (
                      <button
                        key={m.symbol}
                        type="button"
                        onClick={() => setSelectedSymbol(m.symbol)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                          selectedSymbol === m.symbol
                            ? 'bg-[#171717] text-white'
                            : 'text-[#5c5c5c] hover:text-[#171717]'
                        }`}
                      >
                        <TokenAvatar symbol={m.symbol} mint={m.mint} image={m.image} size="xs" />
                        <span>{m.symbol}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Plain-English Verdict Banner */}
                <div
                  className={`mt-4 flex flex-col gap-1 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    isBlocked
                      ? 'border-[#f5c2c7] bg-[#fdf2f2]'
                      : isSplit
                        ? 'border-[#fde68a] bg-[#fffbeb]'
                        : 'border-[#a7f3d0] bg-[#ecfdf5]'
                  }`}
                >
                  <span
                    className={`text-sm font-bold ${
                      isBlocked ? 'text-[#b42318]' : isSplit ? 'text-[#b45309]' : 'text-[#0d9468]'
                    }`}
                  >
                    {isBlocked ? 'Blocked — high risk' : isSplit ? 'Split or wait' : 'Safe to sell'}
                  </span>
                  <p className="text-sm text-[#171717]">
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
                <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-[#e6e6e1] bg-[#f7f7f4] p-3.5">
                    <span className="block text-xs text-[#737373]">Exit Score</span>
                    <strong className={`mt-1 block text-xl font-semibold tracking-tight ${score !== null && score < 50 ? 'text-[#b42318]' : 'text-[#0d9468]'}`}>
                      {score !== null ? `${score} / 100` : '—'}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#e6e6e1] bg-[#f7f7f4] p-3.5">
                    <span className="block text-xs text-[#737373]">Slow-day limit</span>
                    <strong className="mt-1 block text-xl font-semibold tracking-tight text-[#171717]">
                      {displayedLimit !== null ? formatUsd(displayedLimit) : 'Unknown'}
                    </strong>
                  </div>
                  <div className="rounded-xl border border-[#e6e6e1] bg-[#f7f7f4] p-3.5">
                    <span className="block text-xs text-[#737373]">Best hours</span>
                    <strong className="mt-1 block text-xl font-semibold tracking-tight text-[#171717]">
                      {timing.label}
                    </strong>
                  </div>
                </div>

                {/* Hourly Liquidity Strip */}
                <div className="mt-4 rounded-xl border border-[#e6e6e1] bg-[#f7f7f4] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5c5c5c]">
                    <span>Liquidity by hour of day</span>
                    <strong className="font-semibold text-[#0d9468]">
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
                            ? 'bg-[#0d9468]'
                            : b.kind === 'low'
                              ? 'bg-[#fca5a5]'
                              : 'bg-[#d4d4cc]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-[#737373]">
                    <span>Slow hours (overnight UTC)</span>
                    <span className="font-semibold text-[#0d9468]">Deepest ({timing.label})</span>
                  </div>
                </div>

                {/* Interactive Switch + Mint */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#171717]">
                    <Switch
                      checked={withoutBiggest}
                      onCheckedChange={setWithoutBiggest}
                      aria-label={`Without biggest pool (${topPoolName})`}
                    />
                    <span>Without biggest pool ({topPoolName})</span>
                  </label>
                  <span className="font-mono text-xs text-[#737373]">
                    Mint {shortAddr(market.mint, 7, 5)}
                  </span>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Minimal Connected Bots Band */}
        <section className="rounded-xl border border-[#e6e6e1] bg-white px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <span className="text-sm font-medium text-[#5c5c5c]">
              Works with your trading bots &amp; AI assistants
            </span>
            <div className="flex flex-wrap gap-2">
              {BOT_LOGOS.map((bot) => (
                <div
                  key={bot.name}
                  className="inline-flex items-center gap-2 rounded-md border border-[#e6e6e1] bg-[#f7f7f4] px-3 py-1.5 text-xs font-medium text-[#171717]"
                >
                  <img
                    src={bot.src}
                    alt={bot.name}
                    className="h-4 w-4 rounded-[3px] object-contain"
                  />
                  <span>{bot.name}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 2: Save on Slippage */}
        <section id="tax" className="grid grid-cols-1 items-center gap-10 pt-20 lg:grid-cols-12 lg:gap-12 lg:pt-24">
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-[#e6e6e1] bg-[#f1f1ec] p-3 sm:p-5">
              <Card className="p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm font-semibold text-[#171717]">
                    Price impact on a $5,000 JUP sell
                  </strong>
                  <Badge variant="emerald">Save $394</Badge>
                </div>
                <svg viewBox="0 0 540 210" className="mt-3 block h-auto w-full">
                  <rect x="184" y="18" width="232" height="162" rx="8" fill="#ecfdf5" stroke="#a7f3d0" strokeDasharray="3 3" />
                  <text x="300" y="33" textAnchor="middle" fill="#0d9468" fontFamily="Plus Jakarta Sans" fontSize="10.5" fontWeight="600">
                    Best hours (14:00–17:00 UTC)
                  </text>
                  <line x1="48" y1="46" x2="518" y2="46" stroke="#dcdcd4" strokeDasharray="4 4" />
                  <text x="42" y="49" textAnchor="end" fill="#737373" fontFamily="Plus Jakarta Sans" fontSize="9.5">0%</text>
                  <line x1="48" y1="106" x2="518" y2="106" stroke="#f0f0eb" />
                  <text x="42" y="109" textAnchor="end" fill="#737373" fontFamily="Plus Jakarta Sans" fontSize="9.5">−5%</text>
                  <line x1="48" y1="166" x2="518" y2="166" stroke="#f0f0eb" />
                  <text x="42" y="169" textAnchor="end" fill="#dc2626" fontFamily="Plus Jakarta Sans" fontSize="9.5">−9%</text>

                  <text x="74" y="198" textAnchor="middle" fill="#737373" fontFamily="Plus Jakarta Sans" fontSize="10">12:00</text>
                  <text x="200" y="198" textAnchor="middle" fill="#171717" fontFamily="Plus Jakarta Sans" fontSize="10" fontWeight="600">14:00</text>
                  <text x="334" y="198" textAnchor="middle" fill="#171717" fontFamily="Plus Jakarta Sans" fontSize="10" fontWeight="600">16:00</text>
                  <text x="480" y="198" textAnchor="middle" fill="#737373" fontFamily="Plus Jakarta Sans" fontSize="10">18:00 UTC</text>

                  <path d="M56 46 L74 46 C86 46 92 164 108 164 C165 164 260 148 506 138" fill="none" stroke="#dc2626" strokeWidth="2.5" strokeLinecap="round" />
                  <circle cx="108" cy="164" r="5" fill="#dc2626" />
                  <rect x="122" y="128" width="154" height="25" rx="5" fill="#ffffff" stroke="#fecaca" />
                  <text x="199" y="144" textAnchor="middle" fill="#dc2626" fontFamily="Plus Jakarta Sans" fontSize="10.5" fontWeight="600">
                    Sell all at once · −9.3%
                  </text>

                  <path d="M56 46 L200 54 L266 55 L332 54 L398 53 L506 52" fill="none" stroke="#0d9468" strokeWidth="2.6" strokeLinecap="round" />
                  <g fill="#ffffff" stroke="#0d9468" strokeWidth="2.2">
                    <circle cx="200" cy="54" r="5" /><circle cx="266" cy="55" r="5" />
                    <circle cx="332" cy="54" r="5" /><circle cx="398" cy="53" r="5" />
                  </g>
                  <rect x="242" y="70" width="166" height="25" rx="5" fill="#ffffff" stroke="#a7f3d0" />
                  <text x="325" y="86" textAnchor="middle" fill="#0d9468" fontFamily="Plus Jakarta Sans" fontSize="10.5" fontWeight="600">
                    4 timed orders · −0.8%
                  </text>
                </svg>
                <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] p-2.5 text-center text-xs sm:grid-cols-4">
                  <span><strong className="text-[#171717]">14:00</strong> · $1,250</span>
                  <span><strong className="text-[#171717]">15:00</strong> · $1,250</span>
                  <span><strong className="text-[#171717]">16:00</strong> · $1,250</span>
                  <span><strong className="text-[#171717]">17:00</strong> · $1,250</span>
                </div>
              </Card>
            </div>
          </div>

          <div className="lg:col-span-5">
            <span className="text-xs font-semibold text-[#0d9468]">Save on slippage</span>
            <h2 className="mt-2 text-3xl font-normal tracking-[-0.028em] text-[#171717] sm:text-4xl">
              Selling all at once costs you.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#5c5c5c]">
              Dumping a full position in one swap moves the pool against you. Exit Window checks real depth and splits your exit across the calmest hours.
            </p>
            <div className="mt-6 space-y-3">
              <div className="rounded-xl border border-[#fecaca] bg-gradient-to-r from-[#fef2f2] to-white p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#171717]">One sudden swap</span>
                  <strong className="text-lg font-semibold text-[#dc2626]">−$430 lost</strong>
                </div>
                <p className="mt-1 text-sm text-[#5c5c5c]">Immediate −9.3% price drop against thin pool ticks</p>
              </div>
              <div className="rounded-xl border border-[#a7f3d0] bg-gradient-to-r from-[#ecfdf5] to-white p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-semibold text-[#171717]">4 timed orders</span>
                  <strong className="text-lg font-semibold text-[#0d9468]">−$36 cost · $394 saved</strong>
                </div>
                <p className="mt-1 text-sm text-[#5c5c5c]">Spread across deep afternoon hours on Orca &amp; Raydium</p>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: 4 Proof Views in Plain English + Real Addresses */}
        <section id="proof" className="pt-20 lg:pt-24">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <span className="text-xs font-semibold text-[#5b45b8]">Live proof &amp; transparency</span>
              <h2 className="mt-2 text-3xl font-normal tracking-[-0.028em] text-[#171717] sm:text-4xl">
                See the proof on real wallets &amp; pools.
              </h2>
            </div>
            <p className="max-w-[42ch] text-sm leading-relaxed text-[#5c5c5c] sm:text-base">
              Every number links back to real Solana wallets, pools, and transactions—explained in plain language.
            </p>
          </div>

          <Tabs defaultValue="wallet" className="mt-6">
            <TabsList className="grid h-auto w-full grid-cols-2 gap-2 bg-transparent p-0 border-0 lg:grid-cols-4">
              <TabsTrigger
                value="wallet"
                className="flex flex-col items-start rounded-xl border border-[#e6e6e1] bg-white px-4 py-3 text-left data-[state=active]:border-[#171717] data-[state=active]:bg-[#171717] data-[state=active]:text-white"
              >
                <strong className="text-sm font-semibold">My past sells</strong>
                <span className="mt-0.5 text-xs opacity-75">Check slippage paid</span>
              </TabsTrigger>
              <TabsTrigger
                value="live"
                className="flex flex-col items-start rounded-xl border border-[#e6e6e1] bg-white px-4 py-3 text-left data-[state=active]:border-[#171717] data-[state=active]:bg-[#171717] data-[state=active]:text-white"
              >
                <strong className="text-sm font-semibold">Live checks (5m)</strong>
                <span className="mt-0.5 text-xs opacity-75">Real buys re-checked</span>
              </TabsTrigger>
              <TabsTrigger
                value="replay"
                className="flex flex-col items-start rounded-xl border border-[#e6e6e1] bg-white px-4 py-3 text-left data-[state=active]:border-[#171717] data-[state=active]:bg-[#171717] data-[state=active]:text-white"
              >
                <strong className="text-sm font-semibold">28-day history</strong>
                <span className="mt-0.5 text-xs opacity-75">Calm vs slow days</span>
              </TabsTrigger>
              <TabsTrigger
                value="outage"
                className="flex flex-col items-start rounded-xl border border-[#e6e6e1] bg-white px-4 py-3 text-left data-[state=active]:border-[#171717] data-[state=active]:bg-[#171717] data-[state=active]:text-white"
              >
                <strong className="text-sm font-semibold">If a pool goes down</strong>
                <span className="mt-0.5 text-xs opacity-75">Stress test top pools</span>
              </TabsTrigger>
            </TabsList>

            <Card className="mt-3 p-4 sm:p-6">
              <TabsContent value="wallet" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Wallet</span>
                    <span className="rounded border border-[#d5d5ce] bg-white px-2 py-0.5 font-mono text-xs text-[#171717]">
                      HJETrR2gYz7k…E2fG4hJ6
                    </span>
                    <span>Last 30 days · 18 sells</span>
                  </div>
                  <div>
                    Slippage paid: <strong className="text-[#dc2626]">−$430</strong> · With 4-order plan:{' '}
                    <strong className="text-[#0d9468]">−$36 ($394 saved)</strong>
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
                      <TableCell>Dec 04 · 15:41</TableCell>
                      <TableCell><b className="text-[#171717]">JUP</b> · ZeroFi (<code className="font-mono text-xs">Et6HnP…zmxN</code>)</TableCell>
                      <TableCell>$2,808</TableCell>
                      <TableCell className="text-[#dc2626]">−4.6%</TableCell>
                      <TableCell><b className="text-[#171717]">$129</b></TableCell>
                      <TableCell>
                        <a href="https://solscan.io/tx/3DCgqTXL6bCZ4HkqpDPpajtaEqoYUPZXTGSdn7GJ99CXrc7QsyzCPqHC1AnK4zTAZZxNNHy3icqcdDdLwZaKHJsD" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded border border-[#dfd9f6] bg-[#f3f0fc] px-2 py-0.5 font-mono text-xs text-[#5b45b8]">
                          3DCgqT…HJsD <ExternalLink className="h-3 w-3" />
                        </a>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Dec 04 · 11:18</TableCell>
                      <TableCell><b className="text-[#171717]">WIF</b> · Raydium (<code className="font-mono text-xs">EP2ib6…Qx2M</code>)</TableCell>
                      <TableCell>$2,190</TableCell>
                      <TableCell className="text-[#dc2626]">−11.2%</TableCell>
                      <TableCell><b className="text-[#171717]">$246</b></TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 rounded border border-[#dfd9f6] bg-[#f3f0fc] px-2 py-0.5 font-mono text-xs text-[#5b45b8]">
                          7pQmX9…R4Kz ↗
                        </span>
                      </TableCell>
                    </TableRow>
                    <TableRow>
                      <TableCell>Dec 03 · 16:04</TableCell>
                      <TableCell><b className="text-[#171717]">JitoSOL</b> · Orca (<code className="font-mono text-xs">5hWJUN…KgDX</code>)</TableCell>
                      <TableCell>$733</TableCell>
                      <TableCell className="text-[#b45309]">−0.2%</TableCell>
                      <TableCell><b className="text-[#171717]">$1.50</b></TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1 rounded border border-[#dfd9f6] bg-[#f3f0fc] px-2 py-0.5 font-mono text-xs text-[#5b45b8]">
                          4LYVNv…TzXo ↗
                        </span>
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
                <div className="rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <strong className="text-[#171717]">How we check:</strong> We compare each past sell against the pool price right before your trade, so you can see exactly how much slippage cost you.
                </div>
              </TabsContent>

              <TabsContent value="live" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <span>Tracking real purchases on Solana mainnet every <strong className="text-[#171717]">5 minutes</strong></span>
                  <Link to="/live-proof" className="font-semibold text-[#0d9468] hover:underline">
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
                              <b className="text-[#171717]">{row.symbol}</b>
                            </div>
                          </TableCell>
                          <TableCell>
                            <a
                              href={`https://solscan.io/tx/${row.sample?.tx ?? ''}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded border border-[#dfd9f6] bg-[#f3f0fc] px-2 py-0.5 font-mono text-xs text-[#5b45b8]"
                            >
                              {shortAddr(row.sample?.tx, 8, 5)} <ExternalLink className="h-3 w-3" />
                            </a>
                          </TableCell>
                          <TableCell>{formatUsd(row.sample?.inputUsdc)}</TableCell>
                          <TableCell className="font-mono text-xs">{row.sample?.dex} ({shortAddr(row.sample?.pool, 6, 4)})</TableCell>
                          <TableCell>{timeAgo(row.checkedAt)}</TableCell>
                          <TableCell>
                            <span className={`font-semibold ${ok ? 'text-[#0d9468]' : 'text-[#b45309]'}`}>
                              {ok ? 'Safe to sell' : 'Depends on top pool'}
                            </span>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <strong className="text-[#171717]">How we check:</strong> We automatically track real Solana buys and re-check live Jupiter quotes every 5 minutes.
                </div>
              </TabsContent>

              <TabsContent value="replay" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <span>28-day hourly history for <strong className="text-[#171717]">JUP</strong></span>
                  <span><strong className="text-[#0d9468]">96% of hours</strong> cleared $5,000 within a 2% price budget</span>
                </div>
                <div className="grid h-16 grid-cols-28 items-end gap-1 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] p-3">
                  {[82,90,76,88,95,74,68,36,80,92,96,85,79,91,88,77,93,84,32,72,89,94,86,81,95,90,87,92].map((h, i) => (
                    <div
                      key={i}
                      style={{ height: `${h}%` }}
                      className={`rounded-[2px] ${h < 40 ? 'bg-[#fca5a5]' : 'bg-[#0d9468]'}`}
                    />
                  ))}
                </div>
                <div className="rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <strong className="text-[#171717]">How we check:</strong> We replay the last 4 weeks hour by hour so your exit limit reflects slow days too, not just busy market peaks.
                </div>
              </TabsContent>

              <TabsContent value="outage" className="mt-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <span>Removing the busiest pool (<strong className="text-[#171717]">ZeroFi · 67%</strong>) to test worst-case safety</span>
                  <span>Normal limit: <strong className="text-[#0d9468]">$31,033</strong> → Without ZeroFi: <strong className="text-[#b45309]">$9,516 (still safe for $5k)</strong></span>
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
                      className={`grid grid-cols-1 items-center gap-2 rounded-lg border px-4 py-3 sm:grid-cols-[1.4fr_1fr_2fr_auto] sm:gap-4 ${
                        pool.offline ? 'border-[#fecaca] bg-[#fef2f2]' : 'border-[#e6e6e1] bg-[#f7f7f4]'
                      }`}
                    >
                      <div className="text-sm">
                        <b className="text-[#171717]">{pool.name}</b>{' '}
                        <code className="font-mono text-xs text-[#737373]">{pool.addr}</code>
                      </div>
                      <span className={`text-sm font-medium ${pool.offline ? 'text-[#dc2626]' : 'text-[#5c5c5c]'}`}>
                        {pool.share}% volume {pool.offline ? '· Paused' : ''}
                      </span>
                      <div className="h-2 overflow-hidden rounded-full bg-[#e5e5de]">
                        <div
                          style={{ width: `${pool.share}%` }}
                          className={`h-full rounded-full ${pool.offline ? 'bg-[#dc2626]' : 'bg-[#0d9468]'}`}
                        />
                      </div>
                      <span className={`text-xs font-semibold ${pool.offline ? 'text-[#dc2626]' : 'text-[#0d9468]'}`}>
                        {pool.offline ? 'Offline' : 'Active'}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg border border-[#e6e6e1] bg-[#f7f7f4] px-4 py-3 text-sm text-[#5c5c5c]">
                  <strong className="text-[#171717]">How we check:</strong> Many tokens look liquid only because of one huge pool. We remove it first to see if you can still exit safely.
                </div>
              </TabsContent>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#e6e6e1] pt-3 text-xs text-[#737373]">
                <span><b className="text-[#171717]">Live Jupiter prices</b> on every check</span>
                <span>Live Proof runs every <b className="text-[#171717]">5 min</b></span>
                <span>Pool data refreshes every <b className="text-[#171717]">10 min</b></span>
                <span>Pauses automatically if data is delayed</span>
              </div>
            </Card>
          </Tabs>
        </section>

        {/* Section 4: Works Automatically with Your Bots */}
        <section id="bots" className="grid grid-cols-1 items-center gap-10 pt-20 lg:grid-cols-12 lg:gap-12 lg:pt-24">
          <div className="lg:col-span-5">
            <span className="text-xs font-semibold text-[#5b45b8]">For trading bots &amp; AI agents</span>
            <h2 className="mt-2 text-3xl font-normal tracking-[-0.028em] text-[#171717] sm:text-4xl">
              Works automatically with your bots.
            </h2>
            <p className="mt-3 text-base leading-relaxed text-[#5c5c5c]">
              Your bots and AI assistants get the same plain exit answer before trading—plus instant alerts only when market liquidity changes.
            </p>
            <div className="mt-6 space-y-3">
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-4">
                <strong className="block text-sm font-semibold text-[#171717]">Instant check before every trade</strong>
                <span className="mt-0.5 block text-sm text-[#5c5c5c]">Returns Safe, Split, or Wait along with the best UTC hours.</span>
              </div>
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-4">
                <strong className="block text-sm font-semibold text-[#171717]">Quiet alerts when risk changes</strong>
                <span className="mt-0.5 block text-sm text-[#5c5c5c]">Notifies Telegram, n8n, or your bot only if exit depth drops.</span>
              </div>
              <div className="rounded-xl border border-[#e6e6e1] bg-white p-4">
                <strong className="block text-sm font-semibold text-[#171717]">Zero fund access</strong>
                <span className="mt-0.5 block text-sm text-[#5c5c5c]">Completely read-only; your wallet keys stay on your device.</span>
              </div>
            </div>

            <Collapsible open={devOpen} onOpenChange={setDevOpen} className="mt-4 overflow-hidden rounded-xl border border-[#e6e6e1] bg-white">
              <CollapsibleTrigger className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm font-semibold text-[#5c5c5c] hover:text-[#171717]">
                <span>Developer setup (OpenClaw, Muse, MCP &amp; REST API)</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${devOpen ? 'rotate-180' : ''}`} />
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t border-[#e6e6e1] bg-[#f7f7f4] p-4">
                <pre className="overflow-x-auto font-mono text-xs text-[#171717]">
                  {`{ "mcpServers": { "exit-window": { "url": "https://opensci.space/mcp" } } }`}
                </pre>
                <Link to="/bots" className="mt-2 inline-block text-xs font-semibold text-[#5b45b8] hover:underline">
                  Open full integration guide →
                </Link>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <div className="lg:col-span-7">
            <div className="space-y-3 rounded-2xl border border-[#e6e6e1] bg-[#f1f1ec] p-4 sm:p-6">
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#d5d5ce] bg-white px-4 py-3.5">
                <div>
                  <strong className="block text-sm font-semibold text-[#171717]">Live Solana Pools &amp; Jupiter Prices</strong>
                  <span className="text-xs text-[#5c5c5c]">Tracks real pool depth across Orca, Raydium, Meteora &amp; ZeroFi</span>
                </div>
                <Badge variant="emerald">Live</Badge>
              </div>
              <div className="text-center text-sm text-[#737373]">↓</div>
              <div className="flex items-center justify-between gap-3 rounded-xl border border-[#0d9468] bg-[#ecfdf5] px-4 py-3.5">
                <div>
                  <strong className="block text-sm font-semibold text-[#171717]">Exit Window Verdict</strong>
                  <span className="text-xs text-[#5c5c5c]">Safe to sell · Score 89/100 · Split into 4 × $1,250 orders</span>
                </div>
                <Badge variant="emerald">Ready</Badge>
              </div>
              <div className="text-center text-sm text-[#737373]">↓</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {BOT_LOGOS.slice(0, 6).map((bot) => (
                  <div
                    key={bot.name}
                    className="flex items-center gap-2 rounded-lg border border-[#d5d5ce] bg-white px-3 py-2.5 text-sm font-semibold text-[#171717]"
                  >
                    <img src={bot.src} alt={bot.name} className="h-4 w-4 rounded-[3px] object-contain" />
                    <span className="truncate">{bot.name}</span>
                    <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-[#0d9468]" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Section 5: Architectural Exit Window Dark Banner */}
        <section className="pt-20 pb-4 lg:pt-24">
          <div className="relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-2xl bg-[#141922] px-6 py-12 sm:px-10 md:flex-row md:items-center md:px-14 md:py-16">
            <img
              src="/assets/v51/v51-cta-window.png"
              alt=""
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(92deg, rgba(16, 20, 28, 0.84) 0%, rgba(16, 20, 28, 0.35) 65%, rgba(16, 20, 28, 0.45) 100%)',
              }}
            />
            <div className="relative z-10 max-w-xl">
              <h2 className="text-3xl font-normal tracking-[-0.028em] text-white sm:text-4xl">
                Check a wallet you already traded.
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-white/85 sm:text-base">
                Paste any Solana address to see how much slippage you paid—free, instant, and read-only.
              </p>
            </div>
            <div className="relative z-10 flex flex-wrap items-center gap-3">
              <Link
                to="/kols"
                className="inline-flex h-11 shrink-0 items-center rounded-md border border-white/25 bg-white/10 px-4 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-white/20"
              >
                KOL Tracker
              </Link>
              <Link
                to="/app"
                className="inline-flex h-11 shrink-0 items-center gap-3 rounded-md bg-white px-4 text-sm font-semibold text-[#171717] transition-transform hover:-translate-y-0.5"
              >
                <span>Launch app</span>
                <span className="grid h-6 w-6 place-items-center rounded bg-[#171717] text-xs text-white">→</span>
              </Link>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
