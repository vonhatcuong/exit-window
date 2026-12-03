import { getPoolHistory } from '../public/model.js';
import { SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import {
  cached, checkMint, getMarket, getMegafilterPools, getPoolTrades, getTokenInfo, getTopHolders, PublicError, providerLabel,
} from './data.js';

const WINDOW_MS = 24 * 3600_000;
const LARGE_SELLS = 5;
const FLOW_RETRY_MS = 60_000;
const DISCOVER_CACHE_MS = 15 * 60_000;
const DISCOVER_PAGES = 3;
const DISCOVER_MIN_TVL = 50_000;
const DISCOVER_MIN_SHARE = 0.7;
const insightCache = new Map();
const discoverCache = new Map();
const pct = value => `${Math.round(value * 100)}%`;
const money = value => `$${Math.round(value).toLocaleString('en-US')}`;

function errorMessage(error, fallback) {
  return error instanceof PublicError ? error.message : fallback;
}

function yesNo(value) {
  if (value === 'yes' || value === true) return true;
  if (value === 'no' || value === false) return false;
  return null;
}

function finite(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function summarizeFlow(mint, pools, feeds, now) {
  const available = [];
  let windowStart = now - WINDOW_MS;
  for (const [index, feed] of feeds.entries()) {
    if (feed.status !== 'fulfilled' || !Array.isArray(feed.value)) continue;
    const times = feed.value.map(trade => Date.parse(trade?.block_timestamp)).filter(Number.isFinite);
    // A feed only proves completeness back to its oldest returned trade.
    if (times.length) windowStart = Math.max(windowStart, Math.min(...times));
    available.push({ pool: pools[index], trades: feed.value });
  }
  if (!available.length) return null;
  let buyUsd = 0;
  let sellUsd = 0;
  let trades = 0;
  let anomalousExcluded = 0;
  const sells = [];
  for (const { pool, trades: feed } of available) {
    for (const trade of feed) {
      const at = Date.parse(trade?.block_timestamp);
      const usd = finite(trade?.volume_in_usd);
      if (!Number.isFinite(at) || at < windowStart || at > now || usd === null || usd < 0) continue;
      if (trade.is_anomalous) {
        anomalousExcluded++;
        continue;
      }
      const sell = trade.from_token_address === mint;
      const buy = trade.to_token_address === mint;
      if (!sell && !buy) continue;
      trades++;
      if (sell) {
        sellUsd += usd;
        sells.push({ usd, at: new Date(at).toISOString(), tx: trade.tx_hash ?? null, pool: pool.address, dex: pool.dex });
      } else {
        buyUsd += usd;
      }
    }
  }
  sells.sort((a, b) => b.usd - a.usd || a.at.localeCompare(b.at));
  const total = buyUsd + sellUsd;
  return {
    flow24h: {
      buyUsd, sellUsd, sellShare: total > 0 ? sellUsd / total : null, trades, anomalousExcluded,
      windowStart: new Date(windowStart).toISOString(), windowEnd: new Date(now).toISOString(),
    },
    largeSells: sells.slice(0, LARGE_SELLS),
    feedsAvailable: available.length,
  };
}

function concentrationOf(market) {
  const { contributions, topShare } = getPoolHistory(market);
  const total = [...contributions.values()].reduce((sum, value) => sum + value, 0);
  if (!(total > 0) || topShare === null) return null;
  const hhi = [...contributions.values()].reduce((sum, value) => sum + (value / total) ** 2, 0);
  return { largestPoolShare: topShare, hhi };
}

async function tokenCard(mint, infoResult, loadTopHolders, reasons) {
  if (infoResult.status === 'rejected') {
    const error = infoResult.reason;
    reasons.token = error instanceof PublicError && error.status === 403
      ? 'Token info needs a CoinGecko API key (Demo or Analyst plan) on the server.'
      : error instanceof PublicError && error.status === 404
        ? 'CoinGecko has no token info for this mint yet.'
        : errorMessage(error, 'Token info is unavailable.');
    return { card: null, honeypot: null };
  }
  const info = infoResult.value;
  let top10HolderPct = finite(info.holders?.distribution_percentage?.top_10);
  if (top10HolderPct === null) {
    try {
      const holders = await loadTopHolders(mint);
      const sum = holders.slice(0, 10).reduce((total, holder) => total + (finite(holder?.percentage) ?? 0), 0);
      top10HolderPct = holders.length ? sum : null;
    } catch (error) {
      reasons.token = error instanceof PublicError && error.status === 403
        ? 'Top-10 holder share needs the CoinGecko Analyst plan.'
        : errorMessage(error, 'Top holders are unavailable.');
    }
  }
  return {
    card: {
      gtScore: finite(info.gt_score),
      holders: Number.isInteger(info.holders?.count) ? info.holders.count : null,
      mintAuthority: yesNo(info.mint_authority),
      freezeAuthority: yesNo(info.freeze_authority),
      top10HolderPct,
    },
    honeypot: info.is_honeypot === true,
  };
}

function warningsFor({ flow, token, honeypot, concentration, market, feedsTotal, now }) {
  const warnings = [];
  const add = (code, severity, text) => warnings.push({ code, severity, text });
  if (!flow) {
    add('feed_unavailable', 'info', 'Recent trade feeds are unavailable, so sell pressure and large sells are unknown for this exit.');
  } else {
    if (flow.feedsAvailable < feedsTotal) {
      add('feed_partial', 'info', `Trade feeds cover ${flow.feedsAvailable} of ${feedsTotal} tracked pools, so sell pressure is a partial view.`);
    }
    const covered = now - Date.parse(flow.flow24h.windowStart);
    if (covered < WINDOW_MS - 60_000) {
      const minutes = Math.max(1, Math.round(covered / 60_000));
      add('flow_window_short', 'info', `The public trade feed only covers the last ${minutes} minutes, not a full day of flow.`);
    }
    if (flow.flow24h.sellShare > 0.6) {
      add('sell_share_high', 'warn', `Sells were ${pct(flow.flow24h.sellShare)} of observed volume, so an exit competes for thin buy-side flow.`);
    }
  }
  if (token?.mintAuthority === true) add('mint_authority_active', 'block', 'The mint authority is still active, so supply can be inflated while you exit.');
  if (token?.freezeAuthority === true) add('freeze_authority_active', 'block', 'The freeze authority is still active, so token accounts can be frozen mid-exit.');
  if (honeypot) add('honeypot_flagged', 'block', 'GeckoTerminal flags this token as a honeypot, so sells may not settle at all.');
  if (token?.top10HolderPct > 50) {
    add('top10_holders_high', 'warn', `The top 10 holders control ${Math.round(token.top10HolderPct)}% of supply, so one holder can absorb the liquidity your exit needs.`);
  }
  if (concentration?.largestPoolShare > DISCOVER_MIN_SHARE) {
    const top = getPoolHistory(market).top;
    add('single_pool_dominant', 'warn', `The ${top?.dex ?? 'largest'} pool carried ${pct(concentration.largestPoolShare)} of 28-day volume, so its outage removes most of your exit capacity.`);
  }
  return warnings;
}

// Feeds are requested one at a time: the public API limits bursts, and once it answers 429 the rest would too.
async function loadFeeds(pools, loadTrades) {
  const feeds = [];
  let limited = null;
  for (const pool of pools) {
    if (limited) {
      feeds.push({ status: 'rejected', reason: limited });
      continue;
    }
    try {
      feeds.push({ status: 'fulfilled', value: await loadTrades(pool.address) });
    } catch (error) {
      feeds.push({ status: 'rejected', reason: error });
      if (error instanceof PublicError && error.status === 429) limited = error;
    }
  }
  return feeds;
}

export async function buildInsights(mint, {
  loadMarket = getMarket, loadTrades = getPoolTrades, loadTokenInfo = getTokenInfo, loadTopHolders = getTopHolders, now = Date.now(),
} = {}) {
  checkMint(mint);
  const [marketResult, infoResult] = await Promise.allSettled([loadMarket(mint), loadTokenInfo(mint)]);
  if (marketResult.status === 'rejected') throw marketResult.reason;
  const market = marketResult.value;
  const reasons = {};
  const pools = market.pools.filter(pool => !pool.error);
  const [feeds, { card: token, honeypot }] = await Promise.all([
    loadFeeds(pools, loadTrades),
    tokenCard(mint, infoResult, loadTopHolders, reasons),
  ]);
  const flow = summarizeFlow(mint, pools, feeds, now);
  if (!flow) {
    const failure = feeds.find(feed => feed.status === 'rejected');
    reasons.flow24h = reasons.largeSells = failure
      ? `Pool trade feeds are unavailable: ${errorMessage(failure.reason, 'upstream error.')}`
      : 'No tracked pool has a trade feed.';
  }
  const concentration = concentrationOf(market);
  if (!concentration) reasons.concentration = 'No pool volume is available to measure concentration.';
  const sellShare = flow?.flow24h.sellShare ?? null;
  const sellSideParticipationHint = sellShare > 0 ? {
    value: Math.round(100 / sellShare) / 100,
    text: `Sells were ${pct(sellShare)} of observed volume, so each 1% participation in two-way volume is about ${(1 / sellShare).toFixed(1)}% of sell-side flow. The P10 budget still counts both directions.`,
  } : null;
  return {
    capturedAt: new Date(now).toISOString(),
    provider: market.provider,
    flow24h: flow?.flow24h ?? null,
    largeSells: flow?.largeSells ?? null,
    token,
    concentration,
    sellSideParticipationHint,
    warnings: warningsFor({ flow, token, honeypot, concentration, market, feedsTotal: pools.length, now }),
    reasons,
  };
}

function unavailable(message) {
  return {
    capturedAt: new Date().toISOString(), provider: providerLabel(),
    flow24h: null, largeSells: null, token: null, concentration: null, sellSideParticipationHint: null,
    warnings: [{ code: 'feed_unavailable', severity: 'info', text: 'Market data is unavailable, so exit insights cannot be computed right now.' }],
    reasons: { flow24h: message, largeSells: message, token: message, concentration: message },
  };
}

// Never rejects for upstream failures: the market response must not depend on insight availability.
// Insights without flow data are retried after a minute instead of waiting out the full cache.
export async function getInsights(mint, dependencies = {}) {
  checkMint(mint);
  try {
    return await cached(insightCache, mint, () => buildInsights(mint, dependencies), {
      now: dependencies.clock,
      ttlFor: insights => insights.flow24h === null ? FLOW_RETRY_MS : undefined,
    });
  } catch (error) {
    if (!(error instanceof PublicError)) throw error;
    return unavailable(error.message);
  }
}

const EXCLUDED_BASES = new Set([USDC, 'So11111111111111111111111111111111111111112', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);

export function rankDominantPools(pages) {
  const names = new Map();
  for (const page of pages) {
    for (const item of page.included ?? []) names.set(item.id, item.attributes ?? {});
  }
  const tokens = new Map();
  const seen = new Set();
  for (const page of pages) {
    for (const pool of page.data ?? []) {
      // Pages can overlap when rankings shift between requests.
      if (!pool.attributes?.address || seen.has(pool.attributes.address)) continue;
      seen.add(pool.attributes.address);
      const base = pool.relationships?.base_token?.data?.id;
      const mint = base?.replace(/^solana_/, '');
      if (!mint || !SOLANA_MINT_PATTERN.test(mint) || EXCLUDED_BASES.has(mint)) continue;
      const volume = finite(pool.attributes?.volume_usd?.h24) ?? 0;
      const tvl = finite(pool.attributes?.reserve_in_usd) ?? 0;
      const entry = tokens.get(mint) ?? { mint, symbol: names.get(base)?.symbol ?? null, name: names.get(base)?.name ?? null, tvlUsd: 0, volume24hUsd: 0, pools: [] };
      entry.tvlUsd += tvl;
      entry.volume24hUsd += volume;
      const dexId = pool.relationships?.dex?.data?.id;
      entry.pools.push({ address: pool.attributes?.address, dex: names.get(dexId)?.name ?? dexId ?? 'DEX', tvlUsd: tvl, volume24hUsd: volume });
      tokens.set(mint, entry);
    }
  }
  return [...tokens.values()].flatMap(entry => {
    if (entry.tvlUsd < DISCOVER_MIN_TVL || !(entry.volume24hUsd > 0)) return [];
    entry.pools.sort((a, b) => b.volume24hUsd - a.volume24hUsd);
    const largestPoolShare = entry.pools[0].volume24hUsd / entry.volume24hUsd;
    if (largestPoolShare <= DISCOVER_MIN_SHARE) return [];
    return [{ ...entry, poolCount: entry.pools.length, largestPoolShare, largestPool: entry.pools[0], pools: undefined }];
  }).sort((a, b) => b.volume24hUsd - a.volume24hUsd);
}

export function discoverLongTail({ loadPage = getMegafilterPools, pages = DISCOVER_PAGES } = {}) {
  return cached(discoverCache, 'solana', async () => {
    const results = [];
    for (let page = 1; page <= pages; page++) results.push(await loadPage(page));
    return {
      capturedAt: new Date().toISOString(), provider: providerLabel(), network: 'solana',
      criteria: { minTvlUsd: DISCOVER_MIN_TVL, minLargestPoolShare: DISCOVER_MIN_SHARE, pagesScanned: pages },
      tokens: rankDominantPools(results),
    };
  }, { ttlMs: DISCOVER_CACHE_MS });
}
