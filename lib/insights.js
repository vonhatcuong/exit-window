import { getPoolHistory, percentile } from '../public/model.js';
import { SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import {
  attributionFor, cached, checkMint, getHoldersChart, getMarket, getMegafilterPools, getPoolTrades, getPoolTradesRange, getTokenInfo,
  getTopHolders, getTopTraders, hasAnalystKey, PublicError, providerLabel,
} from './data.js';
import { impactLambda, minuteSeries, stampedeDetector } from './exit-model.js';

const WINDOW_MS = 24 * 3600_000;
const HOUR_MS = 3600_000;
const LARGE_SELLS = 5;
const FLOW_RETRY_MS = 60_000;
const OPTIONAL_RETRY_MS = 400;
const DISCOVER_CACHE_MS = 15 * 60_000;
const DISCOVER_PAGES = 3;
const DISCOVER_MIN_TVL = 50_000;
const DISCOVER_MIN_SHARE = 0.7;
const RANGE_PAGES = 8;
const LARGE_PAGES = 3;
const LARGE_FLOOR_SHARE = 0.02;
const DETAIL_WIDTHS = [60, 30, 15, 10, 5];
const DETAIL_MIN_BUCKETS = 6;
const DETAIL_MIN_TRADES = 5;
const HOLDER_POINTS = 50;
const insightCache = new Map();
const discoverCache = new Map();
const pct = value => `${Math.round(value * 100)}%`;
const money = value => `$${Math.round(value).toLocaleString('en-US')}`;
const ANALYST_REASON = feature => `${feature} needs the CoinGecko Analyst key on the server.`;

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

function clockText(ms) {
  return new Date(ms).toISOString().slice(11, 16);
}

// A "large" trade is 2% of this market's median hourly volume, between $250 and $5,000, to two significant figures.
export function largeTradeFloor(market) {
  const volumes = getPoolHistory(market).hourly.map(hour => hour.volume).filter(Number.isFinite);
  const raw = Math.min(5000, Math.max(250, (percentile(volumes, 0.5) ?? 50_000) * LARGE_FLOOR_SHARE));
  return Number(raw.toPrecision(2));
}

// Widest bucket that still leaves enough busy buckets inside the covered window; hourly when nothing finer qualifies.
function detailOf(points, windowStart, now) {
  for (const minutes of DETAIL_WIDTHS) {
    const width = minutes * 60_000;
    const first = Math.floor(windowStart / width) * width;
    const buckets = Array.from({ length: Math.floor((now - first) / width) + 1 }, (_, index) => ({
      start: new Date(first + index * width).toISOString(), buyUsd: 0, sellUsd: 0, trades: 0,
    }));
    for (const point of points) {
      const bucket = buckets[Math.floor((point.at - first) / width)];
      bucket.trades++;
      if (point.sell) bucket.sellUsd += point.usd;
      else bucket.buyUsd += point.usd;
    }
    if (buckets.filter(bucket => bucket.trades >= DETAIL_MIN_TRADES).length >= DETAIL_MIN_BUCKETS) return minutes === 60 ? null : { bucketMinutes: minutes, buckets };
  }
  return null;
}

function summarizeFlow(mint, feeds, now, analyst, minUsd = 0) {
  const available = feeds.filter(feed => feed.status === 'fulfilled');
  if (!available.length) return null;
  let windowStart = now - WINDOW_MS;
  for (const { value } of available) {
    // A feed proves completeness back to its oldest trade unless the whole range was exhausted.
    if (value.exhausted) continue;
    const times = value.trades.map(trade => Date.parse(trade?.block_timestamp)).filter(Number.isFinite);
    if (times.length) windowStart = Math.max(windowStart, Math.min(...times));
  }
  const firstHour = Math.floor(now / HOUR_MS) * HOUR_MS - 23 * HOUR_MS;
  const buckets = Array.from({ length: 24 }, (_, index) => ({ hourStart: new Date(firstHour + index * HOUR_MS).toISOString(), buyUsd: 0, sellUsd: 0, trades: 0 }));
  let buyUsd = 0;
  let sellUsd = 0;
  let trades = 0;
  let anomalousExcluded = 0;
  const sells = [];
  const inWindow = [];
  const points = [];
  for (const { pool, value } of available) {
    for (const trade of value.trades) {
      const at = Date.parse(trade?.block_timestamp);
      const usd = finite(trade?.volume_in_usd);
      if (!Number.isFinite(at) || at < windowStart || at > now || usd === null || usd < minUsd) continue;
      if (trade.is_anomalous) {
        anomalousExcluded++;
        continue;
      }
      const sell = trade.from_token_address === mint;
      const buy = trade.to_token_address === mint;
      if (!sell && !buy) continue;
      trades++;
      inWindow.push({ ...trade, pool_address: pool.address });
      points.push({ at, usd, sell });
      const bucket = buckets[Math.floor((at - firstHour) / HOUR_MS)];
      if (bucket) bucket.trades++;
      if (sell) {
        sellUsd += usd;
        if (bucket) bucket.sellUsd += usd;
        sells.push({ usd, at: new Date(at).toISOString(), tx: trade.tx_hash ?? null, pool: pool.address, dex: pool.dex, trader: trade.tx_from_address ?? null });
      } else {
        buyUsd += usd;
        if (bucket) bucket.buyUsd += usd;
      }
    }
  }
  sells.sort((a, b) => b.usd - a.usd || a.at.localeCompare(b.at));
  const total = buyUsd + sellUsd;
  const complete = windowStart <= now - WINDOW_MS + 60_000;
  return {
    flow24h: {
      buyUsd, sellUsd, sellShare: total > 0 ? sellUsd / total : null, trades, anomalousExcluded,
      windowStart: new Date(windowStart).toISOString(), windowEnd: new Date(now).toISOString(),
      coverage: {
        requested: '24h', complete, tradesFetched: trades, pools: available.length,
        note: complete ? null : `Covers the latest ${trades.toLocaleString('en-US')} trades, ${clockText(windowStart)}–${clockText(now)} UTC${analyst ? '' : ', from the public feed'}.`,
      },
      buckets,
      detail: complete ? null : detailOf(points, windowStart, now),
    },
    largeSells: sells.slice(0, LARGE_SELLS),
    sells,
    feedsAvailable: available.length,
    trades: inWindow,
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

export function botLike(trader) {
  const total = trader.buyCount + trader.sellCount;
  const ratio = trader.buyCount > 0 ? trader.sellCount / trader.buyCount : Infinity;
  return total >= 10_000 || (trader.sellCount > 0 && ratio >= 0.5 && ratio <= 2 && total >= 2_000);
}

export function topTradersOf(traders) {
  const items = traders.filter(trader => SOLANA_MINT_PATTERN.test(trader?.address ?? '')).map(trader => {
    const item = {
      address: trader.address,
      realizedPnlUsd: finite(trader.realized_pnl_usd),
      unrealizedPnlUsd: finite(trader.unrealized_pnl_usd),
      buyCount: Number.isInteger(trader.total_buy_count) ? trader.total_buy_count : 0,
      sellCount: Number.isInteger(trader.total_sell_count) ? trader.total_sell_count : 0,
      buyUsd: finite(trader.total_buy_usd) ?? 0,
      sellUsd: finite(trader.total_sell_usd) ?? 0,
      avgBuyPriceUsd: finite(trader.average_buy_price_usd),
      avgSellPriceUsd: finite(trader.average_sell_price_usd),
      explorerUrl: typeof trader.explorer_url === 'string' && trader.explorer_url.startsWith('https://') ? trader.explorer_url : `https://solscan.io/account/${trader.address}`,
    };
    return { ...item, botLike: botLike(item) };
  });
  const sold = items.map(item => item.sellUsd).sort((a, b) => b - a);
  const total = sold.reduce((sum, value) => sum + value, 0);
  return {
    scope: 'all-time',
    items,
    sellDominance: total > 0 ? { top1: sold[0] / total, top3: sold.slice(0, 3).reduce((sum, value) => sum + value, 0) / total } : null,
  };
}

export function holdersTrendOf(points, days = 7) {
  const clean = points.map(point => [Date.parse(point?.[0]), Number(point?.[1])])
    .filter(([at, count]) => Number.isFinite(at) && Number.isInteger(count)).sort((a, b) => a[0] - b[0]);
  if (clean.length < 2) return null;
  const start = clean[0][1];
  const current = clean.at(-1)[1];
  const changePct = start > 0 ? Math.round((current - start) / start * 1000) / 10 : null;
  const step = Math.max(1, (clean.length - 1) / (HOLDER_POINTS - 1));
  const sampled = clean.length <= HOLDER_POINTS ? clean
    : Array.from({ length: HOLDER_POINTS }, (_, index) => clean[Math.min(clean.length - 1, Math.round(index * step))]);
  return {
    days, current, start, change: current - start, changePct,
    direction: changePct === null ? 'flat' : changePct >= 2 ? 'up' : changePct <= -2 ? 'down' : 'flat',
    points: sampled.map(([at, count]) => [new Date(at).toISOString(), count]),
  };
}

function warningsFor({ flow, token, honeypot, concentration, market, feedsTotal, now, analyst, topTraders, holdersTrend }) {
  const warnings = [];
  const add = (code, severity, text) => warnings.push({ code, severity, text });
  if (!flow) {
    add('feed_unavailable', 'info', 'Recent trade feeds are unavailable, so sell pressure and large sells are unknown for this exit.');
  } else {
    if (flow.feedsAvailable < feedsTotal) {
      add('feed_partial', 'info', `Trade feeds cover ${flow.feedsAvailable} of ${feedsTotal} tracked pools, so sell pressure is a partial view.`);
    }
    const covered = now - Date.parse(flow.flow24h.windowStart);
    if (!analyst && covered < WINDOW_MS - 60_000) {
      const minutes = Math.max(1, Math.round(covered / 60_000));
      add('flow_window_short', 'info', `The public trade feed only covers the last ${minutes} minutes, not a full day of flow.`);
    }
    if (!flow.flow24h.coverage.complete) {
      add('FLOW_COVERAGE_PARTIAL', 'info', `${flow.flow24h.coverage.note} Flow figures describe that window, not a full day.`);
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
  if (topTraders?.sellDominance?.top1 > 0.4) {
    add('SELL_DOMINANCE_HIGH', 'warn', `One wallet made ${pct(topTraders.sellDominance.top1)} of the sells among the top traders of this token.`);
  }
  if (holdersTrend?.changePct <= -5) {
    add('HOLDERS_FALLING', 'warn', `Holders fell ${Math.abs(holdersTrend.changePct)}% over ${holdersTrend.days} days, so the buy side that absorbs an exit is shrinking.`);
  }
  return warnings;
}

// Public feeds are requested one at a time: the public API limits bursts, and once it answers 429 the rest would too.
async function loadPublicFeeds(pools, loadTrades) {
  const feeds = [];
  let limited = null;
  for (const pool of pools) {
    if (limited) {
      feeds.push({ status: 'rejected', reason: limited, pool });
      continue;
    }
    try {
      feeds.push({ status: 'fulfilled', value: { trades: await loadTrades(pool.address), pages: 1, exhausted: false }, pool });
    } catch (error) {
      feeds.push({ status: 'rejected', reason: error, pool });
      if (error instanceof PublicError && error.status === 429) limited = error;
    }
  }
  return feeds;
}

async function loadRangeFeeds(pools, loadTradesRange, now, { maxPages = RANGE_PAGES, minUsd = null } = {}) {
  const results = await Promise.allSettled(pools.map(pool => loadTradesRange(pool.address, { from: now - WINDOW_MS, to: now, maxPages, minUsd })));
  return results.map((result, index) => ({ ...result, pool: pools[index] }));
}

const clientError = error => error instanceof PublicError && error.status >= 400 && error.status < 500;

// One retry for anything that is not the caller's fault: a single dropped request would otherwise cost the score a whole factor.
async function optional(work, reasons, field, fallbackReason, retryDelayMs = OPTIONAL_RETRY_MS) {
  try {
    return await work();
  } catch (first) {
    if (!clientError(first)) {
      await new Promise(resolve => setTimeout(resolve, retryDelayMs));
      try {
        return await work();
      } catch {}
    }
    reasons[field] = errorMessage(first, fallbackReason);
    return null;
  }
}

export async function buildInsights(mint, {
  loadMarket = getMarket, loadTrades = getPoolTrades, loadTradesRange = getPoolTradesRange, loadTokenInfo = getTokenInfo,
  loadTopHolders = getTopHolders, loadTopTraders = getTopTraders, loadHoldersChart = getHoldersChart,
  analyst = hasAnalystKey(), now = Date.now(), retryDelayMs = OPTIONAL_RETRY_MS,
} = {}) {
  checkMint(mint);
  const [marketResult, infoResult] = await Promise.allSettled([loadMarket(mint), loadTokenInfo(mint)]);
  if (marketResult.status === 'rejected') throw marketResult.reason;
  const market = marketResult.value;
  const reasons = {};
  const pools = market.pools.filter(pool => !pool.error);
  const largeMinUsd = largeTradeFloor(market);
  const [feeds, largeFeeds, { card: token, honeypot }, topTraders, holdersTrend] = await Promise.all([
    analyst ? loadRangeFeeds(pools, loadTradesRange, now) : loadPublicFeeds(pools, loadTrades),
    // Large trades are few, so the same range call with a size floor reaches the full day for the price of a page or two.
    analyst ? loadRangeFeeds(pools, loadTradesRange, now, { maxPages: LARGE_PAGES, minUsd: largeMinUsd }) : [],
    tokenCard(mint, infoResult, loadTopHolders, reasons),
    analyst ? optional(async () => topTradersOf(await loadTopTraders(mint)), reasons, 'topTraders', 'Top traders are unavailable.', retryDelayMs) : null,
    analyst ? optional(async () => holdersTrendOf(await loadHoldersChart(mint, 7)), reasons, 'holdersTrend', 'The holder chart is unavailable.', retryDelayMs) : null,
  ]);
  if (!analyst) {
    reasons.topTraders = ANALYST_REASON('Top traders');
    reasons.holdersTrend = ANALYST_REASON('The holder trend');
    reasons.impact = ANALYST_REASON('The impact coefficient');
  } else if (holdersTrend === null && !reasons.holdersTrend) reasons.holdersTrend = 'The holder chart has fewer than two points.';
  const flow = summarizeFlow(mint, feeds, now, analyst);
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
  let impact = null;
  if (analyst) {
    const result = flow ? impactLambda(minuteSeries(flow.trades, mint)) : { value: null, reason: 'Trade feeds are unavailable, so impact cannot be measured.' };
    impact = result.value;
    if (result.reason) reasons.impact = result.reason;
  }
  // The size-floored feed wins for large sells whenever it reaches further back than the full feed.
  const largeFlow = summarizeFlow(mint, largeFeeds, now, analyst, largeMinUsd);
  const large = largeFlow && (!flow || largeFlow.flow24h.windowStart <= flow.flow24h.windowStart) ? largeFlow : null;
  const largeSource = large ?? flow;
  const detail = flow?.flow24h.detail ?? null;
  const stampedeResult = stampedeDetector({
    buckets: detail?.buckets ?? flow?.flow24h.buckets ?? null, bucketMinutes: detail?.bucketMinutes ?? 60,
    // Without the size-floored feed the same floor is applied to the full feed, over the window that feed covers.
    largeSells: large ? large.sells : (flow?.sells ?? []).filter(sell => sell.usd >= largeMinUsd),
    largeSellsSince: largeSource ? Date.parse(largeSource.flow24h.windowStart) : undefined,
    topTraders, holdersTrend, now,
  });
  if (stampedeResult.reason) reasons.stampede = stampedeResult.reason;
  return {
    capturedAt: new Date(now).toISOString(),
    provider: market.provider,
    attribution: attributionFor(market.provider),
    flow24h: flow?.flow24h ?? null,
    largeFlow24h: large ? {
      minUsd: largeMinUsd, buyUsd: large.flow24h.buyUsd, sellUsd: large.flow24h.sellUsd, sellShare: large.flow24h.sellShare, trades: large.flow24h.trades,
      windowStart: large.flow24h.windowStart, windowEnd: large.flow24h.windowEnd, complete: large.flow24h.coverage.complete, buckets: large.flow24h.buckets,
    } : null,
    largeSells: largeSource?.largeSells ?? null,
    largeSellsWindow: largeSource ? {
      windowStart: largeSource.flow24h.windowStart, windowEnd: largeSource.flow24h.windowEnd,
      complete: largeSource.flow24h.coverage.complete, minUsd: large ? largeMinUsd : null,
    } : null,
    topTraders,
    holdersTrend,
    impact,
    stampede: stampedeResult.value,
    token,
    concentration,
    sellSideParticipationHint,
    warnings: warningsFor({ flow, token, honeypot, concentration, market, feedsTotal: pools.length, now, analyst, topTraders, holdersTrend }),
    reasons,
  };
}

function unavailable(message) {
  return {
    capturedAt: new Date().toISOString(), provider: providerLabel(), attribution: attributionFor(providerLabel()),
    flow24h: null, largeFlow24h: null, largeSells: null, largeSellsWindow: null, topTraders: null, holdersTrend: null, impact: null, stampede: null,
    token: null, concentration: null, sellSideParticipationHint: null,
    warnings: [{ code: 'feed_unavailable', severity: 'info', text: 'Market data is unavailable, so exit insights cannot be computed right now.' }],
    reasons: { flow24h: message, largeSells: message, topTraders: message, holdersTrend: message, impact: message, stampede: message, token: message, concentration: message },
  };
}

// Never rejects for upstream failures: the market response must not depend on insight availability.
// Insights without flow data are retried after a minute instead of waiting out the full cache.
export async function getInsights(mint, dependencies = {}) {
  checkMint(mint);
  try {
    return await cached(insightCache, mint, () => buildInsights(mint, dependencies), {
      now: dependencies.clock,
      // Flow or top traders missing with the Analyst key means an upstream call failed: look again in a minute.
      ttlFor: insights => insights.flow24h === null || ((dependencies.analyst ?? hasAnalystKey()) && insights.topTraders === null) ? FLOW_RETRY_MS : undefined,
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
      const rawImage = names.get(base)?.image_url;
      const image = typeof rawImage === 'string' && rawImage.startsWith('https://coin-images.coingecko.com/') ? rawImage : null;
      const entry = tokens.get(mint) ?? { mint, symbol: names.get(base)?.symbol ?? null, name: names.get(base)?.name ?? null, image, tvlUsd: 0, volume24hUsd: 0, pools: [] };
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
