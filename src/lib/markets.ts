export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const SOLANA_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export interface MarketMeta {
  symbol: string;
  name: string;
  mint: string;
  image?: string;
  category?: string;
  defaultTopPool: string;
  defaultSharePct: number;
}

export const SAMPLE_MARKETS: MarketMeta[] = [
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    image: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
    category: 'DeFi',
    defaultTopPool: 'ZeroFi',
    defaultSharePct: 64,
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    image: 'https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428',
    category: 'Meme',
    defaultTopPool: 'Raydium',
    defaultSharePct: 72,
  },
  {
    symbol: 'JitoSOL',
    name: 'Jito Staked SOL',
    mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
    image: 'https://coin-images.coingecko.com/coins/images/28046/large/JitoSOL_Token_Logo_Green.png?1779807693',
    category: 'LST',
    defaultTopPool: 'Orca',
    defaultSharePct: 100,
  },
  {
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    image: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587',
    category: 'Meme',
    defaultTopPool: 'Orca',
    defaultSharePct: 58,
  },
  {
    symbol: 'RAY',
    name: 'Raydium',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    image: 'https://coin-images.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg?1696513668',
    category: 'DeFi',
    defaultTopPool: 'Raydium',
    defaultSharePct: 79,
  },
  {
    symbol: 'PENGU',
    name: 'Pudgy Penguins',
    mint: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
    image: 'https://coin-images.coingecko.com/coins/images/52622/large/PUDGY_PENGUINS_PENGU_PFP.png?1733809110',
    category: 'Consumer',
    defaultTopPool: 'Orca',
    defaultSharePct: 65,
  },
  {
    symbol: 'WBTC',
    name: 'Wrapped BTC',
    mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
    image: 'https://coin-images.coingecko.com/coins/images/23004/large/WBTC_wh_small.png?1696522299',
    category: 'Cross-chain',
    defaultTopPool: 'Orca',
    defaultSharePct: 74,
  },
  {
    symbol: 'WETH',
    name: 'Wrapped ETH',
    mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    image: 'https://coin-images.coingecko.com/coins/images/22990/large/ETH_wh_small.png?1696522286',
    category: 'Cross-chain',
    defaultTopPool: 'Orca',
    defaultSharePct: 68,
  },
];

export const TOKEN_LOGO_BY_MINT: Record<string, string> = {
  ...Object.fromEntries(SAMPLE_MARKETS.filter((m) => m.image).map((m) => [m.mint, m.image as string])),
  So11111111111111111111111111111111111111112: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png',
  [USDC_MINT]: 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png',
  '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo': 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD_Logo_%282%29.png',
};

export const TOKEN_LOGO_BY_SYMBOL: Record<string, string> = {
  ...Object.fromEntries(SAMPLE_MARKETS.filter((m) => m.image).map((m) => [m.symbol.toLowerCase(), m.image as string])),
  sol: 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png',
  usdc: 'https://coin-images.coingecko.com/coins/images/6319/large/usdc.png',
  pyusd: 'https://coin-images.coingecko.com/coins/images/31212/large/PYUSD_Logo_%282%29.png',
};

export interface ExitPlanResponse {
  asOf?: string;
  mint: string;
  sizeUsd: number;
  maxLossPct?: number;
  verdict?: string;
  verdictText?: string;
  token?: { symbol?: string; name?: string; image?: string; priceUsd?: number };
  marketStats?: {
    priceUsd?: number | null;
    fdvUsd?: number | null;
    marketCapUsd?: number | null;
    tvlUsd?: number | null;
    volume24hUsd?: number | null;
    priceChange24hPct?: number | null;
    priceChange7dPct?: number | null;
  };
  priceHistory?: Array<{ at: string; priceUsd: number }>;
  capacity?: {
    nowUsd?: number | null;
    p10Usd?: number | null;
    p10OutageUsd?: number | null;
    horizonHours?: number;
    hourlyP10Usd?: number | null;
    hourlyP10OutageUsd?: number | null;
    coveragePct?: number;
    excludedPool?: { dex?: string; address?: string; sharePct?: number };
  };
  timing?: {
    profile?: Array<{ hourUtc: number; medianCapacityUsd: number; p10CapacityUsd: number }>;
  };
  ladder?: {
    source?: string;
    recommendedSliceUsd?: number;
    totalOutUsd?: number | null;
    slices?: Array<{ sizeUsd: number; outUsd: number; priceImpactPct?: number | null; gapBps?: number | null }>;
  };
  actions?: {
    blink?: string;
    blinkUsd?: number;
    blinkCapUsd?: number;
    dialTo?: string;
    watch?: string;
  };
  exitScore?: {
    value?: number;
    band?: string;
    contributions?: Array<{ factor: string; points: number; max: number; text: string }>;
  };
  blockers?: Array<{ code: string; severity: string; text: string }>;
  confidence?: { level?: string; reasons?: string[] };
}

export interface LiveProofRow {
  mint: string;
  symbol: string;
  image?: string | null;
  checkedAt: string;
  issue?: string | null;
  positionUsd?: number | null;
  sample?: {
    tx: string;
    tradedAt: string;
    inputUsdc: number;
    units?: number;
    pool: string;
    dex: string;
    selectedAt?: string;
  } | null;
  assessment?: {
    status?: string;
    verdict?: string;
    label?: string;
    reason?: string;
    baselineP10Usd?: number | null;
    outageP10Usd?: number | null;
    removedPool?: {
      address?: string;
      dex?: string;
      volumeShare?: number;
    } | null;
  } | null;
  quote?: {
    outputUsdc?: number | null;
    receivedAt?: string;
    venues?: string[];
  } | null;
}

export function shortAddr(addr: string | null | undefined, head = 6, tail = 4): string {
  if (!addr) return '—';
  if (addr.length <= head + tail + 2) return addr;
  return `${addr.slice(0, head)}…${addr.slice(-tail)}`;
}

export function formatUsd(n: number | null | undefined, digits?: number): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const resolved = digits ?? (Math.abs(n) > 0 && Math.abs(n) < 10 ? 2 : 0);
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: resolved,
    minimumFractionDigits: resolved,
  }).format(n);
}

export function formatCompactUsd(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `$${(n / 1_000).toFixed(1)}K`;
  return formatUsd(n);
}

export function formatPrice(n: number | null | undefined): string {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return '—';
  if (n >= 100) return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(3)}`;
  if (n >= 0.01) return `$${n.toFixed(4)}`;
  if (n >= 0.0001) return `$${n.toFixed(6)}`;
  return `$${n.toPrecision(3)}`;
}

export function bestHoursFromProfile(
  profile?: Array<{ hourUtc: number; p10CapacityUsd: number }>,
): { label: string; bars: Array<{ hour: number; heightPct: number; kind: 'low' | 'mid' | 'best' }> } {
  if (!profile?.length) {
    const heights = [40, 24, 20, 46, 56, 70, 92, 100, 84, 62, 48, 28];
    return {
      label: '14–17 UTC',
      bars: heights.map((h, idx) => ({
        hour: idx * 2,
        heightPct: h,
        kind: h >= 80 ? 'best' : h <= 30 ? 'low' : 'mid',
      })),
    };
  }
  const twoHour = [];
  for (let h = 0; h < 24; h += 2) {
    const a = profile.find((x) => x.hourUtc === h)?.p10CapacityUsd ?? 0;
    const b = profile.find((x) => x.hourUtc === h + 1)?.p10CapacityUsd ?? a;
    twoHour.push({ hour: h, val: (a + b) / 2 });
  }
  const maxVal = Math.max(...twoHour.map((x) => x.val), 1);
  let bestStart = 14;
  let bestScore = -1;
  for (let i = 0; i < profile.length; i++) {
    const sum = [0, 1, 2].reduce(
      (acc, k) => acc + (profile[(i + k) % profile.length]?.p10CapacityUsd ?? 0),
      0,
    );
    if (sum > bestScore) {
      bestScore = sum;
      bestStart = profile[i].hourUtc;
    }
  }
  const endHour = (bestStart + 3) % 24;
  const pad = (x: number) => String(x).padStart(2, '0');
  const bars = twoHour.map((item) => {
    const pct = Math.max(18, Math.round((item.val / maxVal) * 100));
    const kind: 'low' | 'mid' | 'best' = pct >= 76 ? 'best' : pct <= 36 ? 'low' : 'mid';
    return { hour: item.hour, heightPct: pct, kind };
  });
  return { label: `${pad(bestStart)}–${pad(endHour)} UTC`, bars };
}

export function timeAgo(iso?: string | null): string {
  if (!iso) return 'Just now';
  const diffSec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  return `${hr}h ago`;
}

export const BOT_LOGOS = [
  { name: 'OpenClaw', src: '/assets/bots-light/openclaw.svg' },
  { name: 'Muse', src: '/assets/bots-light/muse.svg' },
  { name: 'Claude', src: '/assets/bots-light/claude.svg' },
  { name: 'Cursor', src: '/assets/bots-light/cursor.svg' },
  { name: 'Codex', src: '/assets/bots-light/openai.svg' },
  { name: 'Manus', src: '/assets/bots-light/manus.svg' },
  { name: 'elizaOS', src: '/assets/bots-light/elizaos.png' },
  { name: 'Telegram', src: '/assets/bots-light/telegram.svg' },
  { name: 'n8n', src: '/assets/bots-light/n8n.svg' },
];
