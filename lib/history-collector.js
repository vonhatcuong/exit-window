import { setTimeout as delay } from 'node:timers/promises';
import { MARKETS } from '../public/markets.js';
import { PublicError } from './data.js';
import { buildExitPlan } from './exit-plan.js';
import { createHistoryData, LIVE_UPSTREAM } from './history-data.js';
import { buildInsights } from './insights.js';
import { createLoaders } from './loaders.js';

const DAY_MS = 24 * 3600_000;
const REQUEST_WINDOW_MS = 7 * DAY_MS;
const TRACKED_LIMIT = 12;
const QUOTE_SIZES_USD = [1000, 10_000, 100_000];
const PLAN = { sizeUsd: 5000, maxLossPct: 3 };
const DELTA_PAGES = 8;
const BACKFILL_PAGES = 150;
const COUNTED = ['fetchToken', 'fetchPools', 'fetchCandles', 'getPoolTrades', 'getTokenInfo', 'getTopHolders', 'getTopTraders', 'getHoldersChart'];
const utcDay = time => new Date(time).toISOString().slice(0, 10);

// Presets first, then tokens with active watches, then tokens signed-in users asked about in the last week.
export function trackedTokens({ presets = MARKETS, watched = [], requested = [], limit = TRACKED_LIMIT } = {}) {
  const tracked = new Map();
  const groups = [[presets.map(market => market.mint), 'preset'], [watched, 'watch'], [requested, 'requested']];
  for (const [mints, reason] of groups) {
    for (const mint of mints) if (!tracked.has(mint) && tracked.size < limit) tracked.set(mint, { mint, reason });
  }
  return [...tracked.values()];
}

// Counts CoinGecko requests: one per call, one per page for the trade range. Jupiter quotes are not CoinGecko credit.
export function countingUpstream(upstream, add) {
  const counted = { ...upstream };
  for (const name of COUNTED) {
    if (!upstream[name]) continue;
    counted[name] = (...args) => {
      add(1);
      return upstream[name](...args);
    };
  }
  counted.getPoolTradesRange = async (...args) => {
    let pages = 1;
    try {
      const result = await upstream.getPoolTradesRange(...args);
      pages = result.pages;
      return result;
    } finally {
      add(pages);
    }
  };
  return counted;
}

// Keeps the tracked tokens' history up to date through the same store-first loaders that answer requests.
export function startHistoryCollector({
  store, watches = null, upstream = LIVE_UPSTREAM, loadProofRows = () => [], enabled = process.env.HISTORY_COLLECT === '1',
  now = Date.now, wait = delay, intervalMs = 15 * 60_000, startDelayMs = 10_000, pauseMs = 5000, dailyCap = 11_000,
} = {}) {
  const data = createHistoryData({ store, upstream: countingUpstream(upstream, count => store.addCalls(utcDay(now()), count)), now });
  // Insights are built directly so a collector run never fills the cache that answers page requests.
  const loaders = createLoaders(data, { insights: (mint, dependencies) => buildInsights(mint, { ...dependencies, now: now() }) });
  const capped = () => store.callsOn(utcDay(now())) >= dailyCap;
  let prunedDay = null;

  async function collectToken(mint) {
    const time = now();
    const market = await loaders.loadMarket(mint);
    // Upstream is failing for this token; stored data is all there is until it recovers.
    if (market.isSnapshot) return false;
    const pools = market.pools.filter(pool => !pool.error);
    const backfilled = store.backfilledAt(mint) !== null;
    try {
      // The first visit pays for a full day of trades; after that each visit is a delta.
      const maxPages = backfilled ? DELTA_PAGES : Math.ceil(BACKFILL_PAGES / Math.max(pools.length, 1));
      for (const pool of pools) await data.getPoolTradesRange(pool.address, { from: time - DAY_MS, to: time, maxPages });
      if (!backfilled) store.markBackfilled(mint, time);
    } catch (error) {
      report('trades', mint, error);
    }
    for (const size of QUOTE_SIZES_USD) {
      try {
        await data.getQuote(mint, size);
      } catch (error) {
        if (error instanceof PublicError && error.status === 429) break;
      }
    }
    try {
      store.savePlan(await buildExitPlan(mint, { ...PLAN, now: time }, {
        loadMarket: loaders.loadMarket, loadLadder: loaders.loadLadder, loadInsights: loaders.loadInsights, loadProofRows,
      }));
    } catch (error) {
      report('plan', mint, error);
    }
    store.markCollected(mint, time);
    return true;
  }

  function report(step, mint, error) {
    console.error(`History collection (${step}) failed for ${mint}:`, error instanceof PublicError ? error.message : error.name);
  }

  async function runOnce() {
    const started = now();
    if (capped()) return { collected: [], skipped: 'daily cap' };
    if (prunedDay !== utcDay(started)) {
      store.prune(started);
      prunedDay = utcDay(started);
    }
    const tracked = trackedTokens({ watched: watches?.watchedMints() ?? [], requested: store.requestedSince(started - REQUEST_WINDOW_MS) });
    store.setTracked(tracked);
    const collected = [];
    for (const [index, { mint }] of tracked.entries()) {
      if (index) await wait(pauseMs);
      if (capped()) return { collected, skipped: 'daily cap' };
      try {
        if (await collectToken(mint)) collected.push(mint);
      } catch (error) {
        report('market', mint, error);
      }
    }
    return { collected, skipped: null };
  }

  let timer = null;
  let stopped = !enabled;
  async function loop() {
    const started = Date.now();
    try {
      const { collected, skipped } = await runOnce();
      console.log(`History collector: ${collected.length} tokens collected${skipped ? `, stopped at the ${skipped}` : ''}, ${store.callsOn(utcDay(now()))} CoinGecko calls today.`);
    } catch (error) {
      console.error('History collector cycle failed:', error.name);
    }
    if (!stopped) timer = setTimeout(loop, Math.max(intervalMs - (Date.now() - started), 0)).unref();
  }
  if (enabled) timer = setTimeout(loop, startDelayMs).unref();

  return {
    runOnce,
    stop() {
      stopped = true;
      clearTimeout(timer);
    },
  };
}
