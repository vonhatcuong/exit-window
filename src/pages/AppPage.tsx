import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Bell,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  ExternalLink,
  Flame,
  RefreshCw,
  Radar,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { ShareCardDialog } from '@/components/ShareCardDialog';
import { TokenAvatar } from '@/components/TokenAvatar';
import type { WhaleSuggestion } from './RadarPage';
import {
  FlowPressureVisual,
  HoldersTrendChart,
  PoolShareBar,
  PriceAreaChart,
  TopTradersChart,
} from '@/components/CoinVisuals';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { apiFetch, useSession, walletOf } from '@/lib/auth';
import {
  bestHoursFromProfile,
  formatCompactUsd,
  formatPrice,
  formatUsd,
  SAMPLE_MARKETS,
  shortAddr,
  SOLANA_MINT_RE,
  timeAgo,
} from '@/lib/markets';
import { cn } from '@/lib/utils';

interface PoolEntry {
  address?: string;
  dex?: string;
  name?: string;
  sharePct?: number;
  volume24hUsd?: number | null;
  volumeUsd?: number | null;
  tvlUsd?: number | null;
  liquidityUsd?: number | null;
  error?: string;
}

interface DiscoveredToken {
  mint: string;
  symbol: string | null;
  name: string | null;
  image?: string | null;
  tvlUsd: number;
  volume24hUsd: number;
  poolCount?: number;
  largestPoolShare?: number;
  largestPool?: { address?: string; dex?: string };
}

interface DiscoveryPoolToken {
  mint: string;
  symbol: string;
  name: string;
  image?: string | null;
  priceUsd?: number | null;
  priceChange24hPct?: number | null;
  tvlUsd: number;
  volume24hUsd: number;
  dex?: string;
}

interface WalletHolding {
  mint: string;
  symbol: string;
  name: string;
  image?: string | null;
  amount: number;
  decimals: number;
  priceUsd: number | null;
  valueUsd: number;
  isNativeSol?: boolean;
}

interface WalletHoldingsResponse {
  wallet: string;
  asOf: string;
  totalUsd: number;
  solBalance: number;
  solUsd: number;
  usdcBalance: number;
  totalTokenAccounts: number;
  holdings: WalletHolding[];
}

function formatTokenAmount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  if (n >= 1) return n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return n.toPrecision(3);
}

interface WatchItem {
  id: string;
  active: boolean;
  createdAt?: string;
  nextCheckAt?: string | null;
  plan?: {
    mint: string;
    positionUsd: number;
    horizonHours: number;
    participationPct: number;
    maxGapBps: number | null;
  };
  lastCheck?: {
    checkedAt?: string;
    status?: string;
    plan?: { verdict?: string } | null;
  } | null;
}

const QUICK_SIZES = [2500, 10000, 50000, 100000];
const HORIZON_OPTIONS = [1, 6, 24, 72] as const;
const PREVIEW_HOLDING_WALLETS = [
  { label: 'Cented', address: 'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o' },
  { label: 'Jijo', address: '4BdKaxN8G6ka4GYtQQWk4G4dZRUTX2vQH9GcXdBREFUk' },
  { label: 'Letterbomb', address: 'BtMBMPkoNbnLF9Xn552guQqG2wkk6DJyzSLs3ZCGeC1E' },
];

function friendlyVerdict(verdict?: string, _blockersCount = 0) {
  const v = (verdict ?? '').toLowerCase();
  if (v === 'blocked' || v.includes('avoid') || v.includes('block')) {
    return {
      label: 'Blocked — high risk',
      tone: 'border-[#ef4444]/30 bg-[#ef4444]/12 text-[#ef4444]',
      scoreTone: 'text-[#ef4444]',
      icon: ShieldAlert,
    };
  }
  if (v === 'tight' || v.includes('split') || v.includes('slice') || v.includes('wait')) {
    return {
      label: 'Split or wait',
      tone: 'border-[#f59e0b]/30 bg-[#f59e0b]/14 text-[#f59e0b]',
      scoreTone: 'text-[#f59e0b]',
      icon: AlertTriangle,
    };
  }
  if (v === 'fits' || v.includes('easy') || v.includes('clear') || v.includes('clean') || v.includes('ready')) {
    return {
      label: 'Safe to sell',
      tone: 'border-[#22c55e]/25 bg-[#22c55e]/12 text-[#22c55e]',
      scoreTone: 'text-[#22c55e]',
      icon: ShieldCheck,
    };
  }
  return {
    label: verdict || 'Checked',
    tone: 'border-[#3b82f6]/30 bg-[#3b82f6]/12 text-[#3b82f6]',
    scoreTone: 'text-[#e6ebf2]',
    icon: ShieldCheck,
  };
}

export default function AppPage() {
  const params = useParams<{ mint?: string; feature?: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const sessionState = useSession();
  const signedWallet = walletOf(sessionState.session);

  const initialMint = useMemo(() => {
    const q = new URLSearchParams(location.search).get('mint');
    if (params.mint && SOLANA_MINT_RE.test(params.mint)) return params.mint;
    if (q && SOLANA_MINT_RE.test(q)) return q;
    return SAMPLE_MARKETS[0].mint;
  }, [params.mint, location.search]);

  const initialSize = useMemo(() => {
    const q = Number(new URLSearchParams(location.search).get('size'));
    return Number.isFinite(q) && q >= 100 && q <= 10_000_000 ? q : 50000;
  }, [location.search]);

  const [mintInput, setMintInput] = useState(initialMint);
  const [activeMint, setActiveMint] = useState(initialMint);
  const [sizeInput, setSizeInput] = useState(String(initialSize));
  const [activeSize, setActiveSize] = useState(initialSize);
  const [maxLossInput, setMaxLossInput] = useState('3');
  const [simulateOutage, setSimulateOutage] = useState(
    () => new URLSearchParams(location.search).get('outage') === '1',
  );
  const [shareOpen, setShareOpen] = useState(false);

  const [plan, setPlan] = useState<any | null>(null);
  const [pools, setPools] = useState<PoolEntry[]>([]);
  const [discoveredTokens, setDiscoveredTokens] = useState<DiscoveredToken[]>([]);
  const [trendingTokens, setTrendingTokens] = useState<DiscoveryPoolToken[]>([]);
  const [discoveryTab, setDiscoveryTab] = useState<'trending' | 'traps'>('trending');
  const [searchResults, setSearchResults] = useState<DiscoveryPoolToken[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [walletHoldings, setWalletHoldings] = useState<WalletHoldingsResponse | null>(null);
  const [previewWallet, setPreviewWallet] = useState<{ label: string; address: string } | null>(null);
  const [holdingsLoading, setHoldingsLoading] = useState(false);
  const [holdingsError, setHoldingsError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [needsSignInForCustom, setNeedsSignInForCustom] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [execBusy, setExecBusy] = useState(false);
  const [execHalf, setExecHalf] = useState(false);
  const [execMsg, setExecMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [watches, setWatches] = useState<WatchItem[]>([]);
  const [watchHorizon, setWatchHorizon] = useState<1 | 6 | 24 | 72>(24);
  const [watchBusy, setWatchBusy] = useState(false);
  const [watchNote, setWatchNote] = useState<string | null>(null);
  const [tokenWhales, setTokenWhales] = useState<WhaleSuggestion[]>([]);

  const loginHref = `/login?next=${encodeURIComponent(location.pathname + location.search)}`;

  useEffect(() => {
    let active = true;
    fetch(`/api/whale-radar?mint=${encodeURIComponent(activeMint)}&limit=6`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data?.suggestions)) {
          setTokenWhales(data.suggestions);
        }
      })
      .catch(() => {
        if (active) setTokenWhales([]);
      });
    return () => {
      active = false;
    };
  }, [activeMint]);

  useEffect(() => {
    fetch('/api/discover')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.tokens)) {
          const clean = (data.tokens as DiscoveredToken[]).filter(
            (t) =>
              (!t.symbol || /^[\x20-\x7E]+$/.test(t.symbol)) &&
              Number.isFinite(t.tvlUsd) &&
              t.tvlUsd <= 10_000_000_000,
          );
          setDiscoveredTokens(clean.slice(0, 8));
        }
      })
      .catch(() => {});

    fetch('/api/trending')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (Array.isArray(data?.tokens)) {
          setTrendingTokens((data.tokens as DiscoveryPoolToken[]).slice(0, 8));
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = mintInput.trim();
    if (SOLANA_MINT_RE.test(q) || q.length < 2) {
      setSearchResults([]);
      setSearching(false);
      return;
    }
    let active = true;
    setSearching(true);
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active) return;
          setSearchResults(Array.isArray(data?.tokens) ? data.tokens : []);
        })
        .catch(() => {
          if (active) setSearchResults([]);
        })
        .finally(() => {
          if (active) setSearching(false);
        });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [mintInput]);

  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDocClick);
    return () => document.removeEventListener('mousedown', handleDocClick);
  }, []);

  const fetchHoldings = useCallback(async (wallet: string) => {
    setHoldingsLoading(true);
    setHoldingsError(null);
    try {
      const res = await fetch(`/api/wallet/holdings?wallet=${encodeURIComponent(wallet)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setHoldingsError(data?.error ?? 'Could not load wallet balances right now.');
        setWalletHoldings(null);
        return;
      }
      setWalletHoldings(data as WalletHoldingsResponse);
    } catch {
      setHoldingsError('Could not load wallet balances right now.');
    } finally {
      setHoldingsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!signedWallet) {
      setWalletHoldings(null);
      setPreviewWallet(null);
      setHoldingsError(null);
      setHoldingsLoading(false);
      return;
    }
    fetchHoldings(previewWallet?.address ?? signedWallet);
  }, [signedWallet, previewWallet, fetchHoldings]);

  const fetchPlan = useCallback(
    async (mint: string, size: number, maxLoss: number) => {
      setLoading(true);
      setError(null);
      setNeedsSignInForCustom(false);
      setExecMsg(null);

      const isAnonymous = sessionState.mode === 'accounts' && !signedWallet;
      const isPublicAllowed =
        SAMPLE_MARKETS.some((m) => m.mint === mint) ||
        discoveredTokens.some((t) => t.mint === mint) ||
        trendingTokens.some((t) => t.mint === mint) ||
        searchResults.some((t) => t.mint === mint) ||
        Boolean(walletHoldings?.holdings.some((h) => h.mint === mint));

      if (isAnonymous && !isPublicAllowed) {
        setPlan(null);
        setPools([]);
        setNeedsSignInForCustom(true);
        setLoading(false);
        return;
      }

      try {
        if (isAnonymous && isPublicAllowed) {
          const sampleRes = await fetch(
            `/api/sample?mint=${encodeURIComponent(mint)}&size=${encodeURIComponent(
              String(size),
            )}&maxLossPct=${encodeURIComponent(String(maxLoss))}`,
          );
          const sampleData = await sampleRes.json().catch(() => null);
          if (!sampleRes.ok) {
            setError(sampleData?.error ?? 'Could not load an exit plan for this token right now.');
            setPlan(null);
            setLoading(false);
            return;
          }
          setPlan(sampleData);
          setPools(Array.isArray(sampleData?.pools) ? sampleData.pools : []);
          setLoading(false);
          return;
        }

        const [planRes, marketRes] = await Promise.all([
          apiFetch(
            `/api/exit-plan?mint=${encodeURIComponent(mint)}&size=${encodeURIComponent(
              String(size),
            )}&maxLossPct=${encodeURIComponent(String(maxLoss))}`,
          ),
          apiFetch(`/api/market?mint=${encodeURIComponent(mint)}`),
        ]);

        if (planRes.status === 401) {
          setNeedsSignInForCustom(true);
          setPlan(null);
          setLoading(false);
          return;
        }

        const planData = await planRes.json().catch(() => null);
        if (!planRes.ok) {
          setError(planData?.error ?? 'Could not load an exit plan for this token right now.');
          setPlan(null);
          setLoading(false);
          return;
        }
        setPlan(planData);

        if (marketRes.ok) {
          const marketData = await marketRes.json().catch(() => null);
          const list = Array.isArray(marketData?.pools) && marketData.pools.length
            ? marketData.pools
            : Array.isArray(planData?.pools)
              ? planData.pools
              : [];
          setPools(list);
        } else {
          setPools(Array.isArray(planData?.pools) ? planData.pools : []);
        }
      } catch {
        setError('Network error while checking Solana liquidity. Please try again.');
        setPlan(null);
      } finally {
        setLoading(false);
      }
    },
    [sessionState.mode, signedWallet, discoveredTokens, trendingTokens, searchResults, walletHoldings],
  );

  const fetchWatches = useCallback(
    async (mint: string) => {
      if (sessionState.mode === 'accounts' && !signedWallet) {
        setWatches([]);
        return;
      }
      try {
        const res = await apiFetch(`/api/watches?mint=${encodeURIComponent(mint)}`);
        if (!res.ok) return;
        const data = await res.json();
        setWatches(Array.isArray(data?.watches) ? data.watches : []);
      } catch {
        // Silent fallback if watches are unavailable
      }
    },
    [sessionState.mode, signedWallet, discoveredTokens, trendingTokens, searchResults, walletHoldings],
  );

  useEffect(() => {
    setMintInput(initialMint);
    setActiveMint(initialMint);
  }, [initialMint]);

  useEffect(() => {
    if (sessionState.mode === 'loading') return;
    const ml = Number(maxLossInput);
    const maxLoss = Number.isFinite(ml) && ml >= 0.5 && ml <= 20 ? ml : 3;
    fetchPlan(activeMint, activeSize, maxLoss);
    fetchWatches(activeMint);
  }, [activeMint, activeSize, maxLossInput, sessionState.mode, sessionState.session, fetchPlan, fetchWatches]);

  const selectMint = (mint: string, sizeOverride?: number) => {
    const nextSize = typeof sizeOverride === 'number' ? sizeOverride : activeSize;
    setMintInput(mint);
    setActiveMint(mint);
    if (typeof sizeOverride === 'number') {
      setSizeInput(String(nextSize));
      setActiveSize(nextSize);
    }
    setSearchOpen(false);
    navigate(`/app/markets/${mint}?size=${nextSize}`, { replace: true });
  };

  const selectHolding = (holding: WalletHolding) => {
    const clampedSize = Math.min(10_000_000, Math.max(100, Math.round(holding.valueUsd)));
    selectMint(holding.mint, clampedSize);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = mintInput.trim();
    if (!SOLANA_MINT_RE.test(cleaned)) {
      if (searchResults.length > 0) {
        selectMint(searchResults[0].mint);
        return;
      }
      setError('Search a coin name (e.g. BONK, RAY) or paste a valid Solana token mint.');
      return;
    }
    const parsedSize = Number(sizeInput.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsedSize) || parsedSize < 100 || parsedSize > 10_000_000) {
      setError('Enter a position size between $100 and $10,000,000.');
      return;
    }
    setActiveMint(cleaned);
    setActiveSize(parsedSize);
    if (params.mint !== cleaned) {
      navigate(`/app/markets/${cleaned}?size=${parsedSize}`, { replace: true });
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleStartWatch = async () => {
    if (sessionState.mode === 'accounts' && !signedWallet) {
      navigate(loginHref);
      return;
    }
    setWatchBusy(true);
    setWatchNote(null);
    try {
      const res = await apiFetch('/api/watches', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          mint: activeMint,
          positionUsd: activeSize,
          horizonHours: watchHorizon,
          participationPct: 5,
          maxGapBps: activeSize > 100 ? 150 : null,
        }),
      });
      const data = await res.json().catch(() => null);
      if (res.status === 401) {
        navigate(loginHref);
        return;
      }
      if (!res.ok) {
        setWatchNote(data?.error ?? 'Could not start watch.');
        return;
      }
      setWatchNote('Watch active — checked every 5 minutes.');
      await fetchWatches(activeMint);
    } catch {
      setWatchNote('Failed to create watch.');
    } finally {
      setWatchBusy(false);
    }
  };

  const handleStopWatch = async (id: string) => {
    try {
      const res = await apiFetch(`/api/watches/${id}/stop`, { method: 'POST' });
      if (res.ok) {
        setWatches((prev) => prev.map((w) => (w.id === id ? { ...w, active: false } : w)));
      }
    } catch {
      // Ignore
    }
  };

  const handleBuildSolanaTx = async (sliceUsd: number) => {
    setExecBusy(true);
    setExecMsg(null);
    try {
      let account = signedWallet;
      if (!account) {
        const w = (window as any).phantom?.solana ?? (window as any).solana;
        if (!w || typeof w.connect !== 'function') {
          setExecMsg({
            ok: false,
            text: 'No Solana wallet extension found in this browser — use "Execute via Solana Blink" to inspect & sign cleanly.',
          });
          setExecBusy(false);
          return;
        }
        const connected = await w.connect();
        account = connected?.publicKey?.toBase58?.() ?? connected?.publicKey?.toString?.() ?? '';
      }
      if (!account) {
        setExecMsg({ ok: false, text: 'Could not read your Solana public key.' });
        setExecBusy(false);
        return;
      }
      const res = await fetch(
        `/actions/exit?mint=${encodeURIComponent(activeMint)}&usd=${encodeURIComponent(String(sliceUsd))}`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ account }),
        },
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setExecMsg({ ok: false, text: data?.message ?? 'Could not build Solana swap transaction.' });
        setExecBusy(false);
        return;
      }
      setExecMsg({
        ok: true,
        text: `${data.message} Ready in wallet (${shortAddr(account, 4, 4)}).`,
      });
    } catch {
      setExecMsg({ ok: false, text: 'Wallet connection or swap build cancelled.' });
    } finally {
      setExecBusy(false);
    }
  };

  const symbol = plan?.token?.symbol ?? SAMPLE_MARKETS.find((m) => m.mint === activeMint)?.symbol ?? 'Token';
  const tokenName = plan?.token?.name ?? SAMPLE_MARKETS.find((m) => m.mint === activeMint)?.name ?? '';
  const slices = Array.isArray(plan?.ladder?.slices) ? plan.ladder.slices : [];
  const recommendedSlice =
    plan?.ladder?.recommendedSliceUsd ??
    slices[0]?.sizeUsd ??
    (simulateOutage ? plan?.capacity?.hourlyP10OutageUsd : plan?.capacity?.hourlyP10Usd);
  const safe24hRoom = simulateOutage
    ? (plan?.capacity?.p10OutageUsd ?? plan?.capacity?.p10Usd)
    : plan?.capacity?.p10Usd;
  const safeHourlyRoom = simulateOutage
    ? (plan?.capacity?.hourlyP10OutageUsd ?? plan?.capacity?.hourlyP10Usd)
    : plan?.capacity?.hourlyP10Usd;
  const blockers: Array<{ code?: string; severity?: string; text?: string }> = Array.isArray(plan?.blockers)
    ? plan.blockers
    : [];
  const verdict = friendlyVerdict(plan?.verdict, blockers.length);
  const VerdictIcon = verdict.icon;

  const timing = bestHoursFromProfile(plan?.timing?.profile);
  const scoreValue =
    typeof plan?.exitScore === 'number'
      ? plan.exitScore
      : typeof plan?.exitScore?.value === 'number'
        ? plan.exitScore.value
        : null;

  const totalOutUsd = plan?.ladder?.totalOutUsd;
  const estCostUsd =
    typeof totalOutUsd === 'number' && typeof activeSize === 'number'
      ? Math.max(0, activeSize - totalOutUsd)
      : null;
  const splitCostUsd =
    typeof plan?.ladder?.splitCostUsd === 'number' ? plan.ladder.splitCostUsd : estCostUsd;
  const splitImpactPct =
    typeof plan?.ladder?.avgImpactPct === 'number'
      ? Math.max(0, plan.ladder.avgImpactPct)
      : splitCostUsd !== null && activeSize > 0
        ? (splitCostUsd / activeSize) * 100
        : null;
  const lumpSumCostUsd =
    typeof plan?.ladder?.lumpSumCostUsd === 'number' ? plan.ladder.lumpSumCostUsd : estCostUsd;
  const lumpSumImpactPct =
    typeof plan?.ladder?.lumpSumImpactPct === 'number'
      ? Math.max(0, plan.ladder.lumpSumImpactPct)
      : lumpSumCostUsd !== null && activeSize > 0
        ? (lumpSumCostUsd / activeSize) * 100
        : null;
  const savingsUsd =
    typeof plan?.ladder?.savingsUsd === 'number'
      ? plan.ladder.savingsUsd
      : lumpSumCostUsd !== null && splitCostUsd !== null
        ? Math.max(0, lumpSumCostUsd - splitCostUsd)
        : null;

  const topPool = pools.find((p) => !p.error) ?? null;

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] space-y-4 px-4 pt-20 pb-14 sm:px-6">
        {/* Header & Presets */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] leading-[1.15] font-medium tracking-[-0.9px] text-[#e6ebf2]">
              Plan your exit <span className="text-[#6b7587]">before you sell</span>
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Quick tokens">
            {SAMPLE_MARKETS.map((m) => (
              <button
                key={m.mint}
                type="button"
                onClick={() => {
                  setMintInput(m.mint);
                  setActiveMint(m.mint);
                  navigate(`/app/markets/${m.mint}?size=${activeSize}`, { replace: true });
                }}
                className={cn(
                  'inline-flex h-7 items-center gap-1.5 rounded-[28px] border px-2.5 font-mono text-[11px] font-medium transition-colors',
                  activeMint === m.mint
                    ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                    : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                )}
              >
                <TokenAvatar symbol={m.symbol} mint={m.mint} image={m.image} size="xs" />
                <span>{m.symbol}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Input Controls */}
        <Card className="bg-[#0e121d]">
          <CardContent className="p-3 sm:px-3.5 sm:py-3">
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 md:grid-cols-12 md:items-end">
              <div className="md:col-span-5" ref={searchBoxRef}>
                <label className="mb-1 block text-[11px] font-medium text-[#6b7587]">
                  Search Solana coin or paste mint
                </label>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7587]" />
                  <Input
                    value={mintInput}
                    onFocus={() => setSearchOpen(true)}
                    onChange={(e) => {
                      setMintInput(e.target.value);
                      setSearchOpen(true);
                    }}
                    placeholder="Search symbol (BONK, POPCAT) or paste mint..."
                    className="pl-8 font-mono text-xs"
                  />

                  {searchOpen && !SOLANA_MINT_RE.test(mintInput.trim()) && mintInput.trim().length >= 2 && (
                    <div className="absolute inset-x-0 top-full z-30 mt-1.5 max-h-72 overflow-y-auto rounded-[10px] border border-[#2f3746] bg-[#0e121d] p-1.5 shadow-2xl">
                      {searching ? (
                        <div className="px-3 py-2.5 text-xs text-[#6b7587]">Searching Solana pools…</div>
                      ) : searchResults.length === 0 ? (
                        <div className="px-3 py-2.5 text-xs text-[#6b7587]">
                          No Solana coins matched “{mintInput.trim()}”.
                        </div>
                      ) : (
                        searchResults.map((item) => (
                          <button
                            key={item.mint}
                            type="button"
                            onClick={() => selectMint(item.mint)}
                            className="flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left text-xs transition-colors hover:bg-[#141a28]"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <TokenAvatar symbol={item.symbol} mint={item.mint} image={item.image} size="sm" />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold text-[#e6ebf2]">{item.symbol}</span>
                                  <span className="truncate text-[#6b7587]">{item.name}</span>
                                </div>
                                <div className="font-mono text-[10px] text-[#6b7587]">
                                  {item.dex ?? 'DEX'} · TVL {formatCompactUsd(item.tvlUsd)}
                                </div>
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono">
                              <div className="font-medium text-[#e6ebf2]">
                                {formatPrice(item.priceUsd)}
                              </div>
                              {typeof item.priceChange24hPct === 'number' && (
                                <div
                                  className={cn(
                                    'text-[10px]',
                                    item.priceChange24hPct >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]',
                                  )}
                                >
                                  {item.priceChange24hPct > 0 ? '+' : ''}
                                  {item.priceChange24hPct.toFixed(1)}%
                                </div>
                              )}
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="md:col-span-3">
                <label className="mb-1 block text-[11px] font-medium text-[#6b7587]">
                  Your position (USD)
                </label>
                <Input
                  type="number"
                  min={100}
                  max={10000000}
                  value={sizeInput}
                  onChange={(e) => setSizeInput(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-1 block text-[11px] font-medium text-[#6b7587]">
                  Max slip (%)
                </label>
                <Input
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={20}
                  value={maxLossInput}
                  onChange={(e) => setMaxLossInput(e.target.value)}
                  className="font-mono"
                />
              </div>

              <div className="md:col-span-2">
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? 'Checking…' : 'Check exit'}
                </Button>
              </div>
            </form>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-[#1d2433] pt-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11px] text-[#6b7587]">Quick sizes:</span>
                {QUICK_SIZES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => {
                      setSizeInput(String(s));
                      setActiveSize(s);
                    }}
                    className={cn(
                      'rounded-[5px] border px-2 py-0.5 font-mono text-[11px] font-medium transition-colors',
                      activeSize === s
                        ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                        : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                    )}
                  >
                    {formatUsd(s)}
                  </button>
                ))}
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-[8px] border border-[#1d2433] bg-[#101523] px-2.5 py-1.5 text-[11px] font-medium text-[#8a93a4] hover:text-[#e6ebf2]">
                <Switch checked={simulateOutage} onCheckedChange={setSimulateOutage} />
                <span>Simulate top-pool outage</span>
              </label>
            </div>
          </CardContent>
        </Card>

        {/* Your Holdings (Connected Wallet Balances from Solana RPC) */}
        {signedWallet && (() => {
          const displayedWallet = previewWallet?.address ?? signedWallet;
          return (
            <div className="rounded-[12px] border border-[#2f3746] bg-[#0e121d] px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Wallet className="h-3.5 w-3.5 text-[#3b82f6]" />
                  <span className="font-semibold text-[#e6ebf2]">
                    {previewWallet ? `Holdings preview · ${previewWallet.label}` : 'Your holdings'}
                  </span>
                  <span className="rounded border border-[#2f3746] bg-[#1d2534] px-2 py-0.5 font-mono text-[11px] font-medium text-[#e6ebf2]">
                    {shortAddr(displayedWallet, 4, 4)}
                  </span>
                  {previewWallet && (
                    <button
                      type="button"
                      onClick={() => setPreviewWallet(null)}
                      className="rounded border border-[#2f3746] bg-[#101523] px-2 py-0.5 text-[11px] font-medium text-[#8a93a4] hover:text-[#e6ebf2]"
                    >
                      Back to my wallet
                    </button>
                  )}
                  {walletHoldings && (
                    <>
                      <span className="font-mono font-semibold text-[#e6ebf2]">
                        {formatCompactUsd(walletHoldings.totalUsd)}
                      </span>
                      {walletHoldings.usdcBalance >= 1 && (
                        <span className="font-mono text-[11px] text-[#6b7587]">
                          · {formatCompactUsd(walletHoldings.usdcBalance)} USDC cash
                        </span>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => fetchHoldings(displayedWallet)}
                    disabled={holdingsLoading}
                    className="inline-flex items-center gap-1 text-[#8a93a4] transition-colors hover:text-[#e6ebf2]"
                    title="Refresh wallet balances"
                  >
                    <RefreshCw className={cn('h-3 w-3', holdingsLoading && 'animate-spin')} />
                    <span>{holdingsLoading ? 'Syncing…' : 'Refresh'}</span>
                  </button>
                  <Link
                    to={`/app/wallet?wallet=${encodeURIComponent(displayedWallet)}`}
                    className="inline-flex items-center gap-1 font-medium text-[#3b82f6] hover:underline"
                  >
                    Audit past sells <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>

              {holdingsLoading && !walletHoldings ? (
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-8 w-32 animate-pulse rounded-lg bg-[#141a28]" />
                  ))}
                </div>
              ) : holdingsError ? (
                <p className="mt-2 text-xs text-[#ef4444]">{holdingsError}</p>
              ) : walletHoldings?.holdings?.length ? (
                <>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {walletHoldings.holdings.map((h) => {
                      const selected = activeMint === h.mint;
                      return (
                        <button
                          key={h.mint}
                          type="button"
                          onClick={() => selectHolding(h)}
                          className={cn(
                            'inline-flex items-center gap-2 rounded-[8px] border px-2.5 py-1.5 text-xs transition-colors',
                            selected
                              ? 'border-[#3b82f6] bg-[#1d2534] font-semibold text-[#e6ebf2]'
                              : 'border-[#1d2433] bg-[#101523] text-[#e6ebf2] hover:border-[#2f3746]',
                          )}
                        >
                          <TokenAvatar symbol={h.symbol} mint={h.mint} image={h.image} size="xs" />
                          <span>{h.symbol}</span>
                          <span className="font-mono font-semibold text-[#e6ebf2]">
                            {formatCompactUsd(h.valueUsd)}
                          </span>
                          <span className="font-mono text-[11px] text-[#6b7587]">
                            ({formatTokenAmount(h.amount)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <p className="mt-2 text-[11px] text-[#6b7587]">
                    Click any coin to prefill its exact USD balance and calculate an exit plan.
                  </p>
                </>
              ) : walletHoldings ? (
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8a93a4]">
                  <span>
                    No SPL tokens over $1 found in this wallet yet. Search any coin above or test 1-click holdings on a live Solana wallet:
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {PREVIEW_HOLDING_WALLETS.map((pw) => (
                      <button
                        key={pw.address}
                        type="button"
                        onClick={() => setPreviewWallet(pw)}
                        className="rounded-md border border-[#2f3746] bg-[#1d2534] px-2.5 py-1 font-medium text-[#e6ebf2] transition-colors hover:border-[#3b82f6]"
                      >
                        Try {pw.label}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })()}

        {/* Soft Prompt for Custom Mints */}
        {needsSignInForCustom && (
          <Card className="border-[#2f3746] bg-[#0e121d]">
            <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-[#e6ebf2]">
                  Sign in with Solana to plan custom token mints
                </p>
                <p className="mt-0.5 text-xs text-[#8a93a4]">
                  Free and read-only — or pick JUP, WIF, or JitoSOL above to test live liquidity immediately without signing in.
                </p>
              </div>
              <Button asChild size="sm" className="shrink-0">
                <Link to={loginHref}>Sign in with Solana</Link>
              </Button>
            </CardContent>
          </Card>
        )}

        {/* API Error Banner */}
        {error && (
          <Card className="border-[#ef4444]/35 bg-[#ef4444]/10">
            <CardContent className="flex items-start gap-3 p-4">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#ef4444]" />
              <p className="text-xs font-medium text-[#fca5a5]">{error}</p>
            </CardContent>
          </Card>
        )}

        {/* Connect Wallet Strip */}
        {sessionState.mode === 'accounts' && !signedWallet && plan && !needsSignInForCustom && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-3.5 py-2.5 text-xs text-[#8a93a4]">
            <span>
              <strong className="text-[#e6ebf2]">Connect your Solana wallet</strong> to load your real holdings (read-only) and plan exits with 1 click.
            </span>
            <Link to={loginHref} className="font-medium text-[#3b82f6] hover:underline">
              Connect Solana →
            </Link>
          </div>
        )}

        {/* Results */}
        {loading && !plan ? (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <Card key={i}>
                <CardContent className="space-y-3 p-5">
                  <div className="h-4 w-28 animate-pulse rounded bg-[#141a28]" />
                  <div className="h-8 w-36 animate-pulse rounded bg-[#141a28]" />
                  <div className="h-3 w-full animate-pulse rounded bg-[#1d2433]" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : plan ? (
          <>
            {/* ABOVE-THE-FOLD HERO #1: Exit Decision Hero Card */}
            <section
              aria-label="Exit decision summary"
              className="space-y-3.5 rounded-[12px] border border-[#1d2433] bg-[#0e121d] p-4 sm:px-[18px] sm:py-4"
            >
              {/* Top Row: Token Identity + Compact Inline Stats + Safety Score */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <TokenAvatar symbol={symbol} mint={activeMint} image={plan.token?.image} size="lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-semibold tracking-[-0.02em] text-[#e6ebf2]">
                        {symbol}{tokenName && tokenName !== symbol ? ` (${tokenName})` : ''}
                      </h2>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-[6px] border px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.4px]',
                          verdict.tone,
                        )}
                      >
                        <VerdictIcon className="h-3 w-3" />
                        {verdict.label}
                      </span>
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#6b7587]">
                      {plan.marketStats && (
                        <>
                          <span className="font-medium text-[#e6ebf2]">
                            {formatPrice(plan.marketStats.priceUsd)}
                          </span>
                          {typeof plan.marketStats.priceChange24hPct === 'number' && (
                            <span
                              className={
                                plan.marketStats.priceChange24hPct >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]'
                              }
                            >
                              {plan.marketStats.priceChange24hPct > 0 ? '+' : ''}
                              {plan.marketStats.priceChange24hPct.toFixed(1)}%
                            </span>
                          )}
                          <span>·</span>
                          <span>
                            Liq <span className="font-medium text-[#e6ebf2]">{formatCompactUsd(plan.marketStats.tvlUsd)}</span>
                          </span>
                          <span>·</span>
                          <span>
                            Vol <span className="font-medium text-[#e6ebf2]">{formatCompactUsd(plan.marketStats.volume24hUsd)}</span>
                          </span>
                          {typeof plan.insights?.token?.holders === 'number' && (
                            <>
                              <span>·</span>
                              <span>
                                <span className="font-medium text-[#e6ebf2]">
                                  {plan.insights.token.holders.toLocaleString()}
                                </span>{' '}
                                holders
                              </span>
                            </>
                          )}
                          <span>·</span>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCopy('mint', activeMint)}
                        className="inline-flex items-center gap-1 hover:text-[#e6ebf2]"
                      >
                        <span>{shortAddr(activeMint, 4, 4)}</span>
                        {copiedId === 'mint' ? (
                          <Check className="h-3 w-3 text-[#22c55e]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                      <a
                        href={`https://solscan.io/token/${activeMint}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-[#3b82f6] hover:underline"
                      >
                        Solscan <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {scoreValue !== null && (
                    <div className="flex h-8 items-center gap-2 rounded-[8px] border border-[#1d2433] bg-[#141a28] px-3">
                      <span className="text-[11px] text-[#6b7587]">Exit safety score</span>
                      <span className={cn('font-mono text-[13.5px] font-semibold', verdict.scoreTone)}>
                        {Math.round(scoreValue)}/100
                      </span>
                    </div>
                  )}
                  <Button type="button" variant="outline" size="sm" onClick={() => setShareOpen(true)}>
                    <Share2 className="mr-1.5 h-3.5 w-3.5" /> Share
                  </Button>
                </div>
              </div>

              {/* Side-by-Side Comparison Strip: Lump-Sum Loss vs Split Plan Savings */}
              <div className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#1d2433] bg-[#121827] p-3 md:grid-cols-2">
                <div className="flex flex-col justify-between gap-2 rounded-[10px] border border-[#ef4444]/25 bg-[#ef4444]/[0.06] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#e6ebf2]">
                      Sell all at once ({formatUsd(activeSize)})
                    </span>
                    <span className="rounded-[5px] bg-[#ef4444]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.4px] text-[#ef4444]">
                      {slices.length > 1 ? 'High impact' : '1-shot quote'}
                    </span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-[#ef4444]">
                      {lumpSumCostUsd !== null ? `-${formatUsd(lumpSumCostUsd)}` : 'Quote unavailable'}
                    </span>
                    {lumpSumImpactPct !== null && (
                      <span className="font-mono text-xs font-medium text-[#ef4444]/85">
                        (-{lumpSumImpactPct.toFixed(2)}%)
                      </span>
                    )}
                  </div>
                  <p className="text-[11.5px] text-[#8a93a4]">
                    {slices.length > 1
                      ? 'Estimated single-swap slippage against current Solana pool depth'
                      : 'Direct Jupiter quote for selling your entire position in one swap'}
                  </p>
                </div>

                <div className="flex flex-col justify-between gap-2 rounded-[10px] border border-[#22c55e]/25 bg-[#22c55e]/[0.06] px-4 py-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#e6ebf2]">
                      Recommended Split Plan ({slices.length || 1} × {formatUsd(recommendedSlice ?? activeSize)} · {timing.label})
                    </span>
                    {savingsUsd !== null && savingsUsd >= 1 && (
                      <span className="rounded-[6px] border border-[#22c55e]/30 bg-[#22c55e]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#22c55e]">
                        Save +{formatUsd(savingsUsd)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-white">
                      {splitCostUsd !== null ? `-${formatUsd(splitCostUsd)}` : 'Live quote'}
                    </span>
                    {splitImpactPct !== null && (
                      <span className="font-mono text-xs font-medium text-[#22c55e]">
                        (-{splitImpactPct.toFixed(2)}%)
                      </span>
                    )}
                  </div>
                  <p className="text-[11.5px] text-[#8a93a4]">
                    {plan.verdictText || 'Staggered Jupiter routes sized for current Solana liquidity depth'}
                  </p>
                </div>
              </div>

              {/* Embedded Solana Execution Bar right inside the Decision Hero Card */}
              {(() => {
                const blinkCapUsd =
                  typeof plan?.actions?.blinkCapUsd === 'number' && plan.actions.blinkCapUsd >= 100
                    ? plan.actions.blinkCapUsd
                    : 50_000;
                const rawSliceUsd =
                  typeof plan?.actions?.blinkUsd === 'number' && plan.actions.blinkUsd >= 100
                    ? plan.actions.blinkUsd
                    : Math.max(100, Math.round(recommendedSlice ?? safeHourlyRoom ?? 500));
                const baseSliceUsd = Math.min(blinkCapUsd, Math.max(100, Math.round(rawSliceUsd)));
                const halfSliceUsd = Math.max(100, Math.round(baseSliceUsd / 2));
                const selectedExecUsd = execHalf && halfSliceUsd < baseSliceUsd ? halfSliceUsd : baseSliceUsd;
                const estOutForSelected =
                  typeof slices[0]?.outUsd === 'number' && typeof slices[0]?.sizeUsd === 'number' && slices[0].sizeUsd > 0
                    ? (slices[0].outUsd / slices[0].sizeUsd) * selectedExecUsd
                    : null;
                const blinkOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://exit-window.ahaform.tech';
                const useServerBlink = selectedExecUsd === baseSliceUsd && typeof plan?.actions?.blink === 'string';
                const selectedBlinkUrl = useServerBlink
                  ? (plan.actions!.blink as string)
                  : `${blinkOrigin}/actions/exit?mint=${encodeURIComponent(activeMint)}&usd=${selectedExecUsd}`;
                const selectedDialToUrl =
                  selectedExecUsd === baseSliceUsd && typeof plan?.actions?.dialTo === 'string'
                    ? plan.actions.dialTo
                    : `https://dial.to/?action=${encodeURIComponent(`solana-action:${selectedBlinkUrl}`)}`;
                const isBlinkBlocked =
                  plan?.verdict === 'blocked' || blockers.some((b) => b.severity === 'block');

                return (
                  <div className="space-y-2.5 rounded-[10px] border border-[#2f3746] bg-[#111827] px-3.5 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#2f3746] bg-[#1d2534] px-2.5 py-1 font-mono text-[11px] font-medium text-[#e6ebf2]">
                          <Zap className="h-3.5 w-3.5 text-[#3b82f6]" />
                          <span>
                            Sell 1 safe chunk now · {formatUsd(selectedExecUsd)} {symbol}
                            {estOutForSelected ? ` → ≈ ${formatUsd(estOutForSelected)} USDC` : ' → USDC'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setExecHalf(false)}
                            className={cn(
                              'h-[26px] rounded-[6px] border px-2.5 text-[11px] font-medium transition-colors',
                              !execHalf || halfSliceUsd >= baseSliceUsd
                                ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                                : 'border-[#1d2433] bg-[#101625] text-[#8a93a4] hover:text-[#e6ebf2]',
                            )}
                          >
                            Full ({formatUsd(baseSliceUsd)})
                          </button>
                          {halfSliceUsd < baseSliceUsd && (
                            <button
                              type="button"
                              onClick={() => setExecHalf(true)}
                              className={cn(
                                'h-[26px] rounded-[6px] border px-2.5 text-[11px] font-medium transition-colors',
                                execHalf
                                  ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                                  : 'border-[#1d2433] bg-[#101625] text-[#8a93a4] hover:text-[#e6ebf2]',
                              )}
                            >
                              Half ({formatUsd(halfSliceUsd)})
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
                        {isBlinkBlocked ? (
                          <Button size="sm" disabled>
                            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                            Blink paused
                          </Button>
                        ) : (
                          <Button asChild size="sm">
                            <a href={selectedDialToUrl} target="_blank" rel="noreferrer">
                              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                              Sell {formatUsd(selectedExecUsd)} via Wallet (Blink)
                            </a>
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={execBusy || isBlinkBlocked}
                          onClick={() => handleBuildSolanaTx(selectedExecUsd)}
                        >
                          {execBusy ? 'Checking tx…' : 'Verify tx with wallet'}
                        </Button>
                      </div>
                    </div>

                    {execMsg && (
                      <div
                        className={cn(
                          'rounded-[8px] border px-3 py-2 text-xs font-medium',
                          execMsg.ok
                            ? 'border-[#22c55e]/30 bg-[#22c55e]/12 text-[#22c55e]'
                            : 'border-[#f59e0b]/35 bg-[#f59e0b]/12 text-[#f59e0b]',
                        )}
                      >
                        {execMsg.text}
                      </div>
                    )}
                  </div>
                );
              })()}
            </section>

            {/* #2 — Three Decision KPI Cards */}
            <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
              <Card>
                <CardHeader className="px-4 pt-3.5 pb-1.5">
                  <CardDescription>
                    {simulateOutage ? 'Safe single order (top pool offline)' : 'Safe single order'}
                  </CardDescription>
                  <CardTitle className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-white">
                    {formatUsd(recommendedSlice ?? safeHourlyRoom)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-3.5 text-xs leading-relaxed text-[#8a93a4]">
                  {slices.length > 1
                    ? `Split ${formatUsd(activeSize)} into ${slices.length} chunks so you protect your fill.`
                    : `Your ${formatUsd(activeSize)} sell fits comfortably in a single order.`}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="px-4 pt-3.5 pb-1.5">
                  <CardDescription>
                    {simulateOutage ? '24h slow-day room (backup pools only)' : '24h slow-day exit room'}
                  </CardDescription>
                  <CardTitle className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-white">
                    {formatUsd(safe24hRoom)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-3.5 text-xs leading-relaxed text-[#8a93a4]">
                  Quietest 10% of trading days over the last {plan.capacity?.windowDays ?? 28} days.
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="px-4 pt-3.5 pb-1.5">
                  <CardDescription>Best exit window</CardDescription>
                  <CardTitle className="font-mono text-[22px] font-semibold tracking-[-0.02em] text-white">
                    {timing.label}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-3.5 text-xs leading-relaxed text-[#8a93a4]">
                  {typeof totalOutUsd === 'number'
                    ? `Est. Jupiter payout: ${formatUsd(totalOutUsd)} across ${slices.length || 1} order${slices.length > 1 ? 's' : ''}.`
                    : 'Deepest daily UTC hours on Solana DEX pools.'}
                </CardContent>
              </Card>
            </div>

            {/* Blockers / Warnings */}
            {blockers.length > 0 && (
              <Card className="border-[#f59e0b]/35 bg-[#f59e0b]/10">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-[#f59e0b]">
                    <AlertTriangle className="h-4 w-4" />
                    Heads up before selling
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs text-[#fde68a]">
                  {blockers.map((b, idx) => (
                    <p key={b.code ?? idx}>• {b.text}</p>
                  ))}
                </CardContent>
              </Card>
            )}

            {/* Tabbed Deep-Dive Workspace */}
            <Tabs defaultValue="ladder" className="overflow-hidden rounded-[12px] border border-[#1d2433] bg-[#0e121d]">
              <div className="border-b border-[#1d2433] bg-[#141a28] px-4 py-2.5">
                <TabsList className="w-full justify-start overflow-x-auto border-0 bg-transparent p-0 sm:w-auto">
                  <TabsTrigger value="ladder" className="h-7 rounded-[6px] px-3 text-xs">
                    Split Ladder ({slices.length || 1})
                  </TabsTrigger>
                  <TabsTrigger value="timing" className="h-7 rounded-[6px] px-3 text-xs">
                    Price &amp; Flow
                  </TabsTrigger>
                  <TabsTrigger value="pools" className="h-7 rounded-[6px] px-3 text-xs">
                    Whale Risk &amp; Pools ({pools.length})
                  </TabsTrigger>
                  <TabsTrigger value="watch" className="h-7 rounded-[6px] px-3 text-xs">
                    Alerts ({watches.filter((w) => w.active).length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="ladder" className="mt-0 space-y-4 p-4 sm:p-[18px]">

                <div>
                  <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#8a93a4]">
                      Split-order ladder
                    </h3>
                    <span className="text-[11px] text-[#6b7587]">
                      Space each chunk during active trading hours to protect your fill price
                    </span>
                  </div>
                  {slices.length ? (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Chunk</TableHead>
                            <TableHead>Order size</TableHead>
                            <TableHead>Est. USDC received</TableHead>
                            <TableHead>Est. slippage</TableHead>
                            <TableHead>Status</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {slices.slice(0, 10).map((s: any, i: number) => (
                            <TableRow key={i}>
                              <TableCell className="font-mono text-xs text-[#6b7587]">
                                #{i + 1}
                              </TableCell>
                              <TableCell className="font-mono text-xs font-medium text-[#e6ebf2]">
                                {formatUsd(s.sizeUsd)}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-[#e6ebf2]">
                                {typeof s.outUsd === 'number' ? formatUsd(s.outUsd) : '—'}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-[#8a93a4]">
                                {typeof s.priceImpactPct === 'number'
                                  ? `${s.priceImpactPct.toFixed(2)}%`
                                  : 'Low'}
                              </TableCell>
                              <TableCell className="font-mono text-[10.5px]">
                                <span
                                  className={cn(
                                    'inline-flex items-center gap-1.5',
                                    i === 0 ? 'text-[#22c55e]' : 'text-[#6b7587]',
                                  )}
                                >
                                  <span
                                    className={cn(
                                      'h-1.5 w-1.5 rounded-full',
                                      i === 0 ? 'bg-[#22c55e]' : 'bg-[#6b7587]',
                                    )}
                                  />
                                  {i === 0 ? 'Ready' : 'Queued'}
                                </span>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                      {slices.length > 10 && (
                        <p className="mt-2.5 text-xs text-[#6b7587]">
                          Showing first 10 of {slices.length} equal chunks ({formatUsd(slices[0].sizeUsd)} each).
                        </p>
                      )}
                    </div>
                  ) : (
                    <p className="py-4 text-xs text-[#8a93a4]">
                      Live quote slices will appear here once Jupiter returns a quote for this pair.
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="timing" className="mt-0 space-y-4 p-4 sm:p-[18px]">
                {/* 7-day Price Chart moved here so Decision Hero stays above the fold */}
                {Array.isArray(plan.priceHistory) && plan.priceHistory.length >= 2 && (
                  <PriceAreaChart
                    points={plan.priceHistory}
                    changePct={plan.marketStats?.priceChange7dPct}
                    symbol={symbol}
                  />
                )}

                {/* CoinGecko Onchain Risk & Flow */}
                {plan.insights && (
                  <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
                    <Card>
                      <CardHeader className="pb-2">
                        <CardDescription>24h Buy vs. Sell Flow</CardDescription>
                        <CardTitle className="font-mono text-lg text-[#e6ebf2]">
                          {plan.insights.flow24h
                            ? `${Math.round((plan.insights.flow24h.sellShare ?? 0) * 100)}% sells`
                            : 'Unavailable'}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="text-xs text-[#8a93a4]">
                        {plan.insights.flow24h ? (
                          <FlowPressureVisual flow24h={plan.insights.flow24h} />
                        ) : (
                          <p>Recent trade flow unavailable.</p>
                        )}
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-2">
                        <CardDescription>Token Security &amp; Holders</CardDescription>
                        <CardTitle className="font-mono text-lg text-[#e6ebf2]">
                          {typeof plan.insights.token?.holders === 'number'
                            ? `${plan.insights.token.holders.toLocaleString()} holders`
                            : 'Solana SPL'}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1.5 text-xs text-[#8a93a4]">
                        <div>
                          Mint authority:{' '}
                          <b className="text-[#e6ebf2]">
                            {plan.insights.token?.mintAuthority === false
                              ? 'Revoked'
                              : plan.insights.token?.mintAuthority === true
                                ? 'Enabled'
                                : 'Unknown'}
                          </b>{' '}
                          · Freeze:{' '}
                          <b className="text-[#e6ebf2]">
                            {plan.insights.token?.freezeAuthority === false
                              ? 'Revoked'
                              : plan.insights.token?.freezeAuthority === true
                                ? 'Enabled'
                                : 'Unknown'}
                          </b>
                        </div>
                        {typeof plan.insights.token?.top10HolderPct === 'number' && (
                          <div>
                            Top 10 holders own{' '}
                            <b className="font-mono text-[#e6ebf2]">
                              {plan.insights.token.top10HolderPct.toFixed(1)}%
                            </b>
                          </div>
                        )}
                        <HoldersTrendChart
                          trend={plan.insights.holdersTrend}
                          totalHolders={plan.insights.token?.holders}
                        />
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-2">
                        <CardDescription>Concentration &amp; Stampede Risk</CardDescription>
                        <CardTitle className="font-mono text-lg capitalize text-[#e6ebf2]">
                          {plan.stampede?.level ?? 'Monitored'}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-1.5 text-xs text-[#8a93a4]">
                        {plan.insights.concentration && (
                          <div>
                            Top pool holds{' '}
                            <b className="font-mono text-[#e6ebf2]">
                              {Math.round(plan.insights.concentration.largestPoolShare * 100)}%
                            </b>{' '}
                            of 24h volume
                          </div>
                        )}
                        {plan.insights.topTraders?.sellDominance && (
                          <div>
                            Top 3 sellers account for{' '}
                            <b className="font-mono text-[#e6ebf2]">
                              {Math.round(plan.insights.topTraders.sellDominance.top3 * 100)}%
                            </b>{' '}
                            of top-trader sells
                          </div>
                        )}
                        <p className="text-[11px] text-[#6b7587]">
                          Source: {plan.attribution?.text ?? 'Data by CoinGecko'}
                        </p>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {plan.insights?.topTraders?.items?.length > 0 && (
                  <Card>
                    <CardHeader className="pb-3">
                      <CardTitle className="text-base">Top traders &amp; whale flow</CardTitle>
                      <CardDescription>
                        Largest wallets trading {symbol} and their buy vs. sell ratio.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <TopTradersChart topTraders={plan.insights.topTraders} />
                    </CardContent>
                  </Card>
                )}

                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <CardTitle className="text-base">Best trading hours</CardTitle>
                        <CardDescription>
                          Deepest exit window is usually around{' '}
                          <span className="font-medium text-[#e6ebf2]">{timing.label}</span>.
                        </CardDescription>
                      </div>
                      <Badge variant="outline" className="font-mono">
                        <Clock className="mr-1 h-3 w-3" /> {timing.label}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="flex h-36 items-end gap-2 pt-3">
                      {timing.bars.map((bar) => (
                        <div key={bar.hour} className="flex flex-1 flex-col items-center gap-1.5">
                          <div className="flex h-24 w-full items-end">
                            <div
                              style={{ height: `${bar.heightPct}%` }}
                              className={cn(
                                'w-full rounded-t-sm transition-all',
                                bar.kind === 'best'
                                  ? 'bg-[#3b82f6]'
                                  : bar.kind === 'low'
                                    ? 'bg-[#1d2433]'
                                    : 'bg-[#1d4ed8]/60',
                              )}
                              title={`${String(bar.hour).padStart(2, '0')}:00 UTC`}
                            />
                          </div>
                          <span className="font-mono text-[10px] text-[#6b7587]">
                            {String(bar.hour).padStart(2, '0')}
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="pools" className="mt-0 space-y-5 p-4 sm:p-[18px]">
                {tokenWhales.length > 0 && (
                  <div>
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="flex items-center gap-2 text-sm font-semibold text-[#e6ebf2]">
                          <Radar className="h-4 w-4 text-[#3b82f6]" />
                          Top holders at exit risk (Helius live)
                        </h3>
                        <p className="mt-0.5 text-xs text-[#6b7587]">
                          Real SPL wallets holding {symbol} and what they save by splitting sells instead of dumping 1-shot.
                        </p>
                      </div>
                      <Link to="/radar" className="text-xs font-medium text-[#3b82f6] hover:underline">
                        Open full Whale Radar →
                      </Link>
                    </div>
                    <div className="space-y-2">
                      {tokenWhales.map((h) => {
                        const clampedUsd = Math.min(10_000_000, Math.max(100, Math.round(h.positionUsd)));
                        return (
                          <div
                            key={`${h.wallet}-${h.mint}`}
                            className="flex flex-col gap-2 rounded-[10px] border border-[#1d2433] bg-[#121827] px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex flex-wrap items-center gap-2.5 text-xs">
                              <Link
                                to={`/app/wallet?wallet=${encodeURIComponent(h.wallet)}`}
                                className="font-mono font-medium text-[#e6ebf2] hover:text-[#3b82f6] hover:underline"
                              >
                                {shortAddr(h.wallet, 5, 4)}
                              </Link>
                              <span className="font-mono font-semibold text-white">
                                {formatCompactUsd(h.positionUsd)}
                              </span>
                              <span className="font-mono text-[11px] text-[#8a93a4]">
                                → {h.recommendedSlices} × {formatUsd(h.sliceUsd)}
                              </span>
                              {h.estSavingsUsd !== null && h.estSavingsUsd > 0 && (
                                <span className="font-mono text-[11px] font-medium text-[#22c55e]">
                                  Save +{formatUsd(h.estSavingsUsd)}
                                </span>
                              )}
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSizeInput(String(clampedUsd));
                                setActiveSize(clampedUsd);
                              }}
                            >
                              Simulate this bag
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <div className="mb-3">
                    <h3 className="text-sm font-semibold text-[#e6ebf2]">Direct USDC liquidity pools</h3>
                    <p className="mt-0.5 text-xs text-[#6b7587]">
                      {topPool
                        ? `Largest direct USDC pool is ${topPool.dex ?? topPool.name ?? 'top pool'}. Note: Jupiter also routes multi-hop through SOL pairs.`
                        : 'Direct token / USDC pools tracked on Solana (Jupiter routes multi-hop through SOL automatically).'}
                    </p>
                  </div>
                  {pools.length ? (
                    <>
                      <PoolShareBar pools={pools} />
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>DEX</TableHead>
                              <TableHead>Pool address</TableHead>
                              <TableHead>24h volume</TableHead>
                              <TableHead>Share</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {pools.map((pool, idx) => (
                              <TableRow key={pool.address ?? idx}>
                                <TableCell className="font-medium capitalize text-[#e6ebf2]">
                                  {pool.dex ?? pool.name ?? 'DEX pool'}
                                </TableCell>
                                <TableCell className="font-mono text-xs">
                                  {pool.address ? (
                                    <a
                                      href={`https://solscan.io/account/${pool.address}`}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="inline-flex items-center gap-1 text-[#3b82f6] hover:underline"
                                    >
                                      {shortAddr(pool.address, 6, 4)}
                                      <ExternalLink className="h-3 w-3" />
                                    </a>
                                  ) : (
                                    '—'
                                  )}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-[#e6ebf2]">
                                  {formatUsd(pool.volume24hUsd ?? pool.volumeUsd)}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-[#8a93a4]">
                                  {typeof pool.sharePct === 'number' ? `${Math.round(pool.sharePct)}%` : '—'}
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-[#8a93a4]">
                      No individual pool breakdown was returned for this check.
                    </p>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="watch" className="mt-0 space-y-4 p-4 sm:p-[18px]">
                <div>
                  <h3 className="text-sm font-semibold text-[#e6ebf2]">Exit alerts (checked every 5 minutes)</h3>
                  <p className="mt-0.5 text-xs text-[#6b7587]">
                    Get alerted automatically if pool depth shrinks or slippage spikes above your target.
                  </p>
                </div>

                <div className="flex flex-col gap-3 rounded-[10px] border border-[#1d2433] bg-[#141a28] p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-[#8a93a4]">Target window:</span>
                    {HORIZON_OPTIONS.map((h) => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setWatchHorizon(h)}
                        className={cn(
                          'rounded-[6px] border px-2.5 py-1 font-mono text-xs transition-colors',
                          watchHorizon === h
                            ? 'border-[#3b82f6] bg-[#1d2534] text-[#e6ebf2]'
                            : 'border-[#2f3746] bg-[#101523] text-[#8a93a4] hover:text-[#e6ebf2]',
                        )}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                  <Button onClick={handleStartWatch} disabled={watchBusy} size="sm">
                    <Bell className="mr-1.5 h-3.5 w-3.5" />
                    {watchBusy ? 'Starting…' : 'Start live watch'}
                  </Button>
                </div>

                {watchNote && (
                  <p className="text-xs font-medium text-[#22c55e]">{watchNote}</p>
                )}

                {watches.length > 0 ? (
                  <div className="space-y-2.5">
                    {watches.map((w) => (
                      <div
                        key={w.id}
                        className="flex flex-col gap-2 rounded-[10px] border border-[#1d2433] bg-[#121827] p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[10.5px] font-medium',
                                w.active
                                  ? 'bg-[#22c55e]/12 text-[#22c55e]'
                                  : 'bg-[#1d2534] text-[#6b7587]',
                              )}
                            >
                              {w.active ? 'Active' : 'Stopped'}
                            </span>
                            <span className="font-mono text-xs font-medium text-[#e6ebf2]">
                              {formatUsd(w.plan?.positionUsd)} over {w.plan?.horizonHours}h
                            </span>
                          </div>
                          <p className="text-xs text-[#6b7587]">
                            {w.lastCheck?.checkedAt
                              ? `Last check ${timeAgo(w.lastCheck.checkedAt)} · ${w.lastCheck.plan?.verdict ?? w.lastCheck.status ?? 'ok'}`
                              : 'Queued for first 5-minute check.'}
                          </p>
                        </div>
                        {w.active && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleStopWatch(w.id)}
                          >
                            Stop
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#6b7587]">
                    No watches on this token yet. Start one above to monitor exit safety around the clock.
                  </p>
                )}
              </TabsContent>
            </Tabs>

            {/* Discovery Bar placed below workspace so Exit Decision Hero stays above the fold */}
            {(trendingTokens.length > 0 || discoveredTokens.length > 0) && (
              <div className="rounded-[12px] border border-[#1d2433] bg-[#0e121d] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {trendingTokens.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiscoveryTab('trending')}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors',
                          discoveryTab === 'trending' || !discoveredTokens.length
                            ? 'border-[#2f3746] bg-[#1d2534] text-[#e6ebf2]'
                            : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:text-[#e6ebf2]',
                        )}
                      >
                        <Flame className="h-3 w-3 text-[#f59e0b]" />
                        Trending Solana
                      </button>
                    )}
                    {discoveredTokens.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setDiscoveryTab('traps')}
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[11px] font-medium transition-colors',
                          discoveryTab === 'traps' || !trendingTokens.length
                            ? 'border-[#2f3746] bg-[#1d2534] text-[#e6ebf2]'
                            : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:text-[#e6ebf2]',
                        )}
                      >
                        <Radar className="h-3 w-3 text-[#3b82f6]" />
                        Thin-Liquidity Watch
                      </button>
                    )}
                    <span className="ml-1 text-[11px] text-[#6b7587]">
                      {discoveryTab === 'trending' && trendingTokens.length
                        ? '· Most active Solana pairs right now'
                        : '· Tokens where one pool holds 70%+ of volume'}
                    </span>
                  </div>
                  <span className="font-mono text-[10.5px] text-[#6b7587]">
                    {discoveryTab === 'trending' && trendingTokens.length
                      ? `${trendingTokens.length} live coins`
                      : `${discoveredTokens.length} live traps found`}
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {discoveryTab === 'trending' && trendingTokens.length
                    ? trendingTokens.slice(0, 8).map((t) => (
                        <button
                          key={t.mint}
                          type="button"
                          onClick={() => selectMint(t.mint)}
                          className={cn(
                            'inline-flex h-[26px] items-center gap-1.5 rounded-[20px] border px-2.5 text-[11px] transition-colors',
                            activeMint === t.mint
                              ? 'border-[#3b82f6] bg-[#1d2534] font-medium text-[#e6ebf2]'
                              : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                          )}
                        >
                          <TokenAvatar symbol={t.symbol} mint={t.mint} image={t.image} size="xs" />
                          <span>{t.symbol}</span>
                          {typeof t.priceChange24hPct === 'number' && (
                            <span
                              className={cn(
                                'font-mono text-[10.5px]',
                                t.priceChange24hPct >= 0 ? 'text-[#22c55e]' : 'text-[#ef4444]',
                              )}
                            >
                              {t.priceChange24hPct > 0 ? '+' : ''}
                              {t.priceChange24hPct.toFixed(1)}%
                            </span>
                          )}
                          <span className="font-mono text-[10.5px] text-[#6b7587]">
                            {formatCompactUsd(t.tvlUsd)}
                          </span>
                        </button>
                      ))
                    : discoveredTokens.slice(0, 6).map((t) => (
                        <button
                          key={t.mint}
                          type="button"
                          onClick={() => selectMint(t.mint)}
                          className={cn(
                            'inline-flex h-[26px] items-center gap-1.5 rounded-[20px] border px-2.5 text-[11px] transition-colors',
                            activeMint === t.mint
                              ? 'border-[#3b82f6] bg-[#1d2534] font-medium text-[#e6ebf2]'
                              : 'border-[#1d2433] bg-[#101523] text-[#8a93a4] hover:border-[#2f3746] hover:text-[#e6ebf2]',
                          )}
                        >
                          <TokenAvatar symbol={t.symbol} mint={t.mint} image={t.image} size="xs" />
                          <span>{t.symbol ?? shortAddr(t.mint, 4, 4)}</span>
                          {typeof t.largestPoolShare === 'number' && (
                            <span className="font-mono text-[10.5px] text-[#f59e0b]">
                              {Math.round(t.largestPoolShare * 100)}% 1-pool
                            </span>
                          )}
                          <span className="font-mono text-[10.5px] text-[#6b7587]">
                            {formatUsd(t.tvlUsd)}
                          </span>
                        </button>
                      ))}
                </div>
              </div>
            )}

            {/* Quick cross-links */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#1d2433] bg-[#0e121d] px-4 py-3 text-xs">
              <span className="text-[#8a93a4]">
                Want to see how much slippage you already paid on past sells?
              </span>
              <div className="flex items-center gap-4">
                <Link
                  to="/app/wallet"
                  className="inline-flex items-center gap-1 font-medium text-[#e6ebf2] hover:text-[#3b82f6]"
                >
                  Open Wallet Check <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
                <Link
                  to="/live-proof"
                  className="inline-flex items-center gap-1 font-medium text-[#8a93a4] hover:text-[#e6ebf2]"
                >
                  View live proof
                </Link>
              </div>
            </div>
          </>
        ) : null}
      </main>

      <Footer />

      <ShareCardDialog
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        payload={
          plan
            ? {
                kind: 'market',
                symbol,
                name: tokenName,
                mint: activeMint,
                sizeUsd: activeSize,
                verdictLabel: verdict.label,
                scoreValue,
                safeLimitUsd: safe24hRoom ?? null,
                bestHours: timing.label,
                simulateOutage,
                slicesCount: slices.length || 1,
                recommendedSliceUsd: recommendedSlice ?? null,
                blinkUrl: plan.actions?.blink,
              }
            : null
        }
      />
    </div>
  );
}
