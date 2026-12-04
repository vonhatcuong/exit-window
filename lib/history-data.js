import { HISTORY_HOURS, HOUR, MAX_POSITION_USD, MIN_POSITION_USD } from '../public/markets.js';
import {
  assembleMarket, cached, checkMint, fetchCandles, fetchPools, fetchToken, getHoldersChart, getPoolTrades, getPoolTradesRange,
  getQuoteForTokenAmount, getTokenInfo, getTopHolders, getTopTraders, MAX_POOLS, providerLabel, PublicError,
} from './data.js';

const FRESH_MS = 10 * 60_000;
const SLOW_FRESH_MS = 3600_000;
const SNAPSHOT_MS = 48 * 3600_000;
const SHARE_MS = 5_000;
const FAILED_SHARE_MS = 45_000;
const DELTA_OVERLAP_MS = 5 * 60_000;
export const LIVE_UPSTREAM = {
  assembleMarket, fetchCandles, fetchPools, fetchToken, getHoldersChart, getPoolTrades, getPoolTradesRange,
  getQuoteForTokenAmount, getTokenInfo, getTopHolders, getTopTraders, providerLabel,
};

// Store-first versions of the upstream loaders: a fresh stored copy is read, a stale one is refetched, written and read back.
export function createHistoryData({ store, upstream = LIVE_UPSTREAM, now = Date.now } = {}) {
  const sharedMarkets = new Map();
  const sharedTokens = new Map();

  function mark(mint) {
    return cached(sharedTokens, mint, async () => {
      const time = now();
      const stored = store.token(mint);
      if (stored && time - stored.pricedAt < FRESH_MS) return stored;
      store.saveToken(await upstream.fetchToken(mint), time);
      return store.token(mint);
    }, { ttlMs: SHARE_MS, now });
  }

  async function poolsOf(mint, time) {
    const stored = store.pools(mint);
    if (stored && time - stored.at < FRESH_MS) return stored.pools;
    const matches = await upstream.fetchPools(mint);
    if (!matches.length) throw new PublicError('No direct token / USDC pools were found on the first page of top pools.', 422);
    store.savePools(mint, matches, time);
    return matches;
  }

  // Fetches whatever is stale. Resolves to the first candle failure, which only matters when no pool has candles.
  async function refresh(mint, time, hour) {
    const [, matches] = await Promise.all([mark(mint), poolsOf(mint, time)]);
    const due = matches.slice(0, MAX_POOLS).filter(pool => store.candlesHour(pool.address) !== hour);
    const results = await Promise.allSettled(due.map(pool => upstream.fetchCandles(pool.address, mint, hour)));
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') store.saveCandles(due[index].address, mint, result.value, hour);
    });
    return results.find(result => result.status === 'rejected')?.reason ?? null;
  }

  // A pool whose candles were not fetched for the current hour counts as unavailable, unless `anyHour` asks for what is saved.
  function readMarket(mint, hour, { anyHour = false, failure = null } = {}) {
    const stored = store.token(mint);
    const listed = store.pools(mint);
    if (!stored || !listed) return null;
    const { pricedAt, ...token } = stored;
    const since = hour - (HISTORY_HOURS + 48) * HOUR;
    return upstream.assembleMarket({
      token, matches: listed.pools, failure,
      candleMaps: listed.pools.slice(0, MAX_POOLS).map(pool => anyHour || store.candlesHour(pool.address) === hour
        ? store.candles(pool.address, mint, since) : null),
      provider: upstream.providerLabel(), capturedAt: new Date(Math.min(pricedAt, listed.at)).toISOString(),
    });
  }

  function getMarket(mint) {
    checkMint(mint);
    return cached(sharedMarkets, mint, async () => {
      const time = now();
      const hour = Math.floor(time / 1000 / HOUR) * HOUR;
      try {
        return readMarket(mint, hour, { failure: await refresh(mint, time, hour) });
      } catch (error) {
        if (!(error instanceof PublicError) || ![429, 502].includes(error.status)) throw error;
        let saved = null;
        try {
          saved = readMarket(mint, hour, { anyHour: true });
        } catch {}
        // Shown as history only: the flag stops it from driving a verdict, a watch alert or a Blink.
        if (saved && time - Math.min(Date.parse(saved.capturedAt), saved.latestHourEnd * 1000) <= SNAPSHOT_MS) return { ...saved, isSnapshot: true };
        throw error;
      }
    }, {
      ttlMs: SHARE_MS, now,
      // A partly failed load is shared for longer so a failing upstream is not retried on every request.
      ttlFor: market => market.isSnapshot || market.pools.some(pool => pool.error) ? FAILED_SHARE_MS : undefined,
    });
  }

  async function getQuote(mint, notional) {
    checkMint(mint);
    if (!Number.isFinite(notional) || notional < MIN_POSITION_USD || notional > MAX_POSITION_USD) {
      throw new PublicError('Enter a position between $100 and $10 million.', 400);
    }
    const token = await mark(mint);
    if (token.price === null || token.decimals === null) throw new PublicError('Token price or decimals are unavailable.', 422);
    const raw = Math.floor(notional / token.price * 10 ** token.decimals);
    if (!Number.isSafeInteger(raw) || raw <= 0) throw new PublicError('This size cannot be converted to token units accurately.', 422);
    const units = raw / 10 ** token.decimals;
    const quote = await upstream.getQuoteForTokenAmount(mint, String(raw), { sizeUsd: notional, units, mark: token.price });
    return { ...quote, units, mark: token.price };
  }

  async function getPoolTrades(address) {
    const rows = await upstream.getPoolTrades(address);
    store.saveTrades(address, rows, { covers: false });
    return rows;
  }

  async function getPoolTradesRange(address, { from, to, maxPages = 8, perPage = 300, minUsd = null } = {}) {
    let coverage = store.coverage(address);
    const fresh = coverage && coverage.to >= to - FRESH_MS;
    if (fresh && coverage.from <= from) return { trades: store.trades(address, { from, to, minUsd }), pages: 0, exhausted: true };
    if (minUsd > 0) {
      // The size-filtered feed says nothing about smaller trades, so its rows are kept but claim no coverage.
      const result = await upstream.getPoolTradesRange(address, { from, to, maxPages, perPage, minUsd });
      store.saveTrades(address, result.trades, { covers: false });
      return result;
    }
    let pages = 0;
    async function fetchRange(start, end, budget) {
      const result = await upstream.getPoolTradesRange(address, { from: start, to: end, maxPages: budget, perPage });
      store.saveTrades(address, result.trades, { from: start, to: end, exhausted: result.exhausted, covers: true });
      pages += result.pages;
      coverage = store.coverage(address);
    }
    if (!coverage) await fetchRange(from, to, maxPages);
    else {
      if (!fresh) await fetchRange(Math.max(from, coverage.to - DELTA_OVERLAP_MS), to, maxPages);
      if (coverage.from > from && pages < maxPages) await fetchRange(from, coverage.from, maxPages - pages);
    }
    return {
      trades: store.trades(address, { from: Math.max(from, coverage.from), to }),
      pages, exhausted: coverage.from <= from,
    };
  }

  const hourly = (kind, load) => async mint => {
    const time = now();
    const saved = store.snapshot(mint, kind);
    if (saved && time - saved.at < SLOW_FRESH_MS) return saved.value;
    const value = await load(mint);
    store.saveSnapshot(mint, kind, value, time);
    return value;
  };
  const weekChart = hourly('holders_chart', mint => upstream.getHoldersChart(mint, 7));

  return {
    getMarket, getQuote, getPoolTrades, getPoolTradesRange,
    getQuoteForTokenAmount: upstream.getQuoteForTokenAmount,
    getTokenInfo: hourly('info', upstream.getTokenInfo),
    getTopHolders: hourly('top_holders', upstream.getTopHolders),
    getTopTraders: hourly('top_traders', upstream.getTopTraders),
    getHoldersChart: (mint, days = 7) => days === 7 ? weekChart(mint) : upstream.getHoldersChart(mint, days),
  };
}
