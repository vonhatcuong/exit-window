import assert from 'node:assert/strict';
import test from 'node:test';
import { assembleMarket, PublicError } from '../lib/data.js';
import { HISTORY_HOURS, HOUR, MARKETS } from '../public/markets.js';

const jup = MARKETS[0];
const hour = Math.floor(Date.parse('2026-12-04T10:00:00Z') / 1000);
const poolA = 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW';
const poolB = 'HfgjZDmexhFVD28Vkb1NbQwWeXP3uDcVTLPjSGHmRHhL';
const token = { mint: jup.mint, symbol: 'JUP', name: 'Jupiter', image: null, decimals: 6, price: 0.25 };
const matches = [
  { address: poolA, dex: 'ZeroFi', tvl: 900_000, reported24hVolume: 500_000, createdAt: null },
  { address: poolB, dex: 'Meteora', tvl: 400_000, reported24hVolume: 100_000, createdAt: null },
];
const candleMap = (close = 0.25, volume = 1000, hours = 48) =>
  new Map(Array.from({ length: hours }, (_, index) => [hour - (index + 1) * HOUR, { volume, closeUsd: close }]));

test('assembleMarket builds the market shape from candle maps', () => {
  const market = assembleMarket({
    token, matches, candleMaps: [candleMap(), null], provider: 'CoinGecko API · Pro', capturedAt: '2026-12-04T10:05:00.000Z',
  });
  assert.equal(market.timeline.length, HISTORY_HOURS);
  assert.equal(market.latestHourEnd, hour);
  assert.equal(market.timeline.at(-1), hour - HOUR);
  assert.deepEqual(market.hourlyMarks.at(-1), { closeUsd: 0.25, pool: poolA });
  assert.equal(market.matchedPools, 2);
  assert.equal(market.pools[0].error, null);
  assert.equal(market.pools[0].volumes.at(-1), 1000);
  assert.equal(market.pools[1].error, 'Hourly data unavailable. Excluded from the model.');
  assert.deepEqual(market.token, token);
  assert.equal(market.provider, 'CoinGecko API · Pro');
  assert.equal(market.capturedAt, '2026-12-04T10:05:00.000Z');
});

test('assembleMarket without any candles throws the fetch failure, or a 422', () => {
  const failure = new PublicError('rate limited', 429);
  assert.throws(() => assembleMarket({ token, matches, candleMaps: [null, null], provider: 'x', capturedAt: 'y', failure }), failure);
  assert.throws(() => assembleMarket({ token, matches, candleMaps: [null, null], provider: 'x', capturedAt: 'y' }), { status: 422 });
  assert.throws(() => assembleMarket({ token, matches: [], candleMaps: [], provider: 'x', capturedAt: 'y' }), { status: 422 });
});

// --- store-first loaders ---------------------------------------------------------------------------------

const { createHistoryData } = await import('../lib/history-data.js');
const { openHistoryStore } = await import('../lib/history-store.js');
const { createLoaders } = await import('../lib/loaders.js');

const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const t0 = hour * 1000 + 5 * 60_000;
const MIN = 60_000;
const HOUR_MS = 3600_000;
const provider = 'CoinGecko API · Pro';
const hourOf = time => Math.floor(time / 1000 / HOUR) * HOUR;
const swap = (at, usd = '100') => ({
  block_timestamp: new Date(at).toISOString().replace('.000Z', 'Z'), tx_hash: `tx${at}`, tx_from_address: 'wallet', kind: 'sell',
  from_token_address: jup.mint, to_token_address: USDC, from_token_amount: '400', to_token_amount: '100',
  price_from_in_usd: '0.25', price_to_in_usd: '1.0', volume_in_usd: usd,
});

function setup(t) {
  const store = openHistoryStore(':memory:');
  t.after(() => store.close());
  const clock = { time: t0 };
  const calls = { token: 0, pools: 0, candles: [], range: [], latest: 0, info: 0, chart: [], quote: [] };
  const state = { tokenError: null, candleErrors: new Map(), feeds: new Map(), pageSize: 300, info: { holders: 1 } };
  const upstream = {
    assembleMarket,
    providerLabel: () => provider,
    fetchToken: async () => {
      calls.token++;
      if (state.tokenError) throw state.tokenError;
      return token;
    },
    fetchPools: async () => {
      calls.pools++;
      return matches;
    },
    fetchCandles: async (address, mint, at) => {
      calls.candles.push(address);
      if (state.candleErrors.has(address)) throw state.candleErrors.get(address);
      return new Map(Array.from({ length: 48 }, (_, index) => [at - (index + 1) * HOUR, { volume: 1000, closeUsd: 0.25 }]));
    },
    // Newest first, `pageSize` rows a page, like the range feed.
    getPoolTradesRange: async (address, { from, to, maxPages = 8, minUsd = null }) => {
      calls.range.push({ address, from, to, maxPages, minUsd });
      const rows = (state.feeds.get(address) ?? [])
        .filter(row => Date.parse(row.block_timestamp) >= from && Date.parse(row.block_timestamp) <= to && (!(minUsd > 0) || Number(row.volume_in_usd) > minUsd))
        .sort((a, b) => Date.parse(b.block_timestamp) - Date.parse(a.block_timestamp));
      const taken = rows.slice(0, maxPages * state.pageSize);
      return {
        trades: taken.map(row => ({ ...row, pool_address: address })),
        pages: Math.max(1, Math.ceil(taken.length / state.pageSize)), exhausted: taken.length === rows.length,
      };
    },
    getPoolTrades: async address => {
      calls.latest++;
      return state.feeds.get(address) ?? [];
    },
    getTokenInfo: async () => {
      calls.info++;
      return state.info;
    },
    getTopHolders: async () => [{ address: 'holder' }],
    getTopTraders: async () => [{ address: 'trader' }],
    getHoldersChart: async (mint, days) => {
      calls.chart.push(days);
      return [[1, 2]];
    },
    getQuoteForTokenAmount: async (...args) => {
      calls.quote.push(args);
      return { outputUsdc: 998, receivedAt: new Date(clock.time).toISOString(), venues: ['Orca'] };
    },
  };
  const data = createHistoryData({ store, upstream, now: () => clock.time });
  return { store, clock, calls, state, data, upstream };
}

test('a second market request inside ten minutes makes no upstream call', async t => {
  const { data, clock, calls } = setup(t);
  await data.getMarket(jup.mint);
  assert.deepEqual([calls.token, calls.pools, calls.candles.length], [1, 1, 2]);
  clock.time += 6000;
  const market = await data.getMarket(jup.mint);
  assert.deepEqual([calls.token, calls.pools, calls.candles.length], [1, 1, 2]);
  assert.equal(market.isSnapshot, undefined);
});

test('price and pools are refetched after ten minutes, candles only after the hour turns', async t => {
  const { data, clock, calls } = setup(t);
  await data.getMarket(jup.mint);
  clock.time += 11 * MIN;
  await data.getMarket(jup.mint);
  assert.deepEqual([calls.token, calls.pools, calls.candles.length], [2, 2, 2]);
  clock.time = (hour + HOUR) * 1000 + MIN;
  const market = await data.getMarket(jup.mint);
  assert.deepEqual([calls.token, calls.pools, calls.candles.length], [3, 3, 4]);
  assert.equal(market.latestHourEnd, hour + HOUR);
});

test('the market read from the store equals the market assembled from the fetched parts', async t => {
  const { data, upstream } = setup(t);
  const expected = assembleMarket({
    token, matches, provider, capturedAt: new Date(t0).toISOString(),
    candleMaps: [await upstream.fetchCandles(poolA, jup.mint, hour), await upstream.fetchCandles(poolB, jup.mint, hour)],
  });
  assert.deepEqual(await data.getMarket(jup.mint), expected);
});

test('a pool whose candle fetch fails is excluded with the error text although older candles are stored', async t => {
  const { data, clock, calls, state } = setup(t);
  await data.getMarket(jup.mint);
  clock.time = (hour + HOUR) * 1000 + MIN;
  state.candleErrors.set(poolB, new PublicError('candles down', 502));
  const market = await data.getMarket(jup.mint);
  assert.equal(market.isSnapshot, undefined);
  assert.equal(market.pools[0].error, null);
  assert.equal(market.pools[1].error, 'Hourly data unavailable. Excluded from the model.');
  assert.ok(market.pools[1].volumes.every(volume => volume === null));
  // The failed pool is not retried on every request.
  clock.time += 6000;
  await data.getMarket(jup.mint);
  assert.equal(calls.candles.length, 4);
});

test('a 429 answers from the store as a snapshot, and after 48 hours it is an error', async t => {
  const { data, clock, state } = setup(t);
  const fresh = await data.getMarket(jup.mint);
  clock.time += 11 * MIN;
  state.tokenError = new PublicError('rate limited', 429);
  const saved = await data.getMarket(jup.mint);
  assert.equal(saved.isSnapshot, true);
  assert.equal(saved.capturedAt, fresh.capturedAt);
  assert.deepEqual(saved.pools, fresh.pools);
  clock.time = t0 + 49 * HOUR_MS;
  await assert.rejects(data.getMarket(jup.mint), { status: 429 });
});

test('an upstream error that is not a rate limit or a bad gateway is not answered from the store', async t => {
  const { data, clock, state } = setup(t);
  await data.getMarket(jup.mint);
  clock.time += 11 * MIN;
  state.tokenError = new PublicError('rejected', 403);
  await assert.rejects(data.getMarket(jup.mint), { status: 403 });
});

const window = time => ({ from: time - 24 * HOUR_MS, to: time });

test('trades inside fresh coverage make no upstream call and report exhausted', async t => {
  const { data, clock, calls, state } = setup(t);
  state.feeds.set(poolA, [swap(t0 - 3 * HOUR_MS), swap(t0 - 2 * HOUR_MS), swap(t0 - HOUR_MS)]);
  const first = await data.getPoolTradesRange(poolA, window(t0));
  assert.deepEqual([first.trades.length, first.pages, first.exhausted], [3, 1, true]);
  assert.equal(first.trades[0].pool_address, poolA);
  clock.time += 5 * MIN;
  const second = await data.getPoolTradesRange(poolA, window(clock.time));
  assert.deepEqual([second.trades.length, second.pages, second.exhausted], [3, 0, true]);
  assert.equal(calls.range.length, 1);
});

test('stale coverage fetches only the delta', async t => {
  const { data, clock, calls, state, store } = setup(t);
  state.feeds.set(poolA, [swap(t0 - HOUR_MS)]);
  await data.getPoolTradesRange(poolA, window(t0));
  clock.time += 30 * MIN;
  state.feeds.get(poolA).push(swap(t0 + 20 * MIN));
  const result = await data.getPoolTradesRange(poolA, window(clock.time));
  assert.equal(calls.range.length, 2);
  assert.equal(calls.range[1].from, t0 - 5 * MIN, 'the delta re-reads five minutes, for trades indexed late');
  assert.equal(calls.range[1].to, clock.time);
  assert.deepEqual([result.trades.length, result.pages, result.exhausted], [2, 1, true]);
  assert.deepEqual(store.coverage(poolA), { from: t0 - 24 * HOUR_MS, to: clock.time });
});

test('a delta that hits the page cap restarts coverage and reports not exhausted', async t => {
  const { data, clock, state, store } = setup(t);
  state.pageSize = 2;
  state.feeds.set(poolA, [swap(t0 - 3 * HOUR_MS), swap(t0 - 2 * HOUR_MS)]);
  await data.getPoolTradesRange(poolA, { ...window(t0), maxPages: 1 });
  clock.time += 2 * HOUR_MS;
  for (const minutes of [10, 40, 70, 100, 110]) state.feeds.get(poolA).push(swap(t0 + minutes * MIN));
  const result = await data.getPoolTradesRange(poolA, { ...window(clock.time), maxPages: 1 });
  assert.equal(result.exhausted, false);
  assert.deepEqual(result.trades.map(row => row.tx_hash), [`tx${t0 + 110 * MIN}`, `tx${t0 + 100 * MIN}`]);
  assert.deepEqual(store.coverage(poolA), { from: t0 + 100 * MIN, to: clock.time });
});

test('coverage that starts too late is extended backwards with the pages left', async t => {
  const { data, clock, calls, state, store } = setup(t);
  state.pageSize = 2;
  state.feeds.set(poolA, [6, 5, 4, 3, 2, 1].map(hours => swap(t0 - hours * HOUR_MS)));
  const first = await data.getPoolTradesRange(poolA, { ...window(t0), maxPages: 1 });
  assert.deepEqual([first.trades.length, first.exhausted], [2, false]);
  clock.time += MIN;
  const second = await data.getPoolTradesRange(poolA, { ...window(clock.time), maxPages: 2 });
  assert.deepEqual({ to: calls.range[1].to, maxPages: calls.range[1].maxPages }, { to: t0 - 2 * HOUR_MS, maxPages: 2 });
  assert.deepEqual([second.trades.length, second.pages, second.exhausted], [5, 2, false]);
  assert.deepEqual(store.coverage(poolA), { from: t0 - 5 * HOUR_MS, to: t0 });
});

test('the size-filtered read is local when coverage spans the window and upstream otherwise', async t => {
  const { data, calls, state, store } = setup(t);
  state.feeds.set(poolA, [swap(t0 - 2 * HOUR_MS, '50'), swap(t0 - HOUR_MS, '900')]);
  state.feeds.set(poolB, [swap(t0 - 2 * HOUR_MS, '50'), swap(t0 - HOUR_MS, '900')]);
  await data.getPoolTradesRange(poolA, window(t0));
  const local = await data.getPoolTradesRange(poolA, { ...window(t0), maxPages: 3, minUsd: 250 });
  assert.deepEqual([local.trades.map(row => row.volume_in_usd), local.pages, local.exhausted], [['900'], 0, true]);
  assert.equal(calls.range.length, 1);
  const remote = await data.getPoolTradesRange(poolB, { ...window(t0), maxPages: 3, minUsd: 250 });
  assert.deepEqual([remote.trades.map(row => row.volume_in_usd), remote.pages, remote.exhausted], [['900'], 1, true]);
  assert.equal(calls.range[1].minUsd, 250);
  assert.equal(store.coverage(poolB), null);
  assert.equal(store.trades(poolB, { from: 0, to: t0 }).length, 1);
});

test('the latest-trades feed is returned as received and stored without coverage', async t => {
  const { data, state, store } = setup(t);
  const rows = [swap(t0 - MIN)];
  state.feeds.set(poolA, rows);
  assert.equal(await data.getPoolTrades(poolA), rows);
  assert.equal(store.trades(poolA, { from: 0, to: t0 }).length, 1);
  assert.equal(store.coverage(poolA), null);
});

test('token calls are refetched after one hour and other chart ranges pass through', async t => {
  const { data, clock, calls, state } = setup(t);
  assert.deepEqual(await data.getTokenInfo(jup.mint), { holders: 1 });
  clock.time += 59 * MIN;
  state.info = { holders: 2 };
  assert.deepEqual(await data.getTokenInfo(jup.mint), { holders: 1 });
  clock.time += 2 * MIN;
  assert.deepEqual(await data.getTokenInfo(jup.mint), { holders: 2 });
  assert.equal(calls.info, 2);
  assert.deepEqual(await data.getTopTraders(jup.mint), [{ address: 'trader' }]);
  assert.deepEqual(await data.getTopHolders(jup.mint), [{ address: 'holder' }]);
  await data.getHoldersChart(jup.mint, 7);
  await data.getHoldersChart(jup.mint, 7);
  await data.getHoldersChart(jup.mint, 30);
  await data.getHoldersChart(jup.mint, 30);
  assert.deepEqual(calls.chart, [7, 30, 30]);
});

test('getQuote prices the size from the stored mark and passes size, units and mark to the quote call', async t => {
  const { data, calls } = setup(t);
  const quote = await data.getQuote(jup.mint, 1000);
  await data.getQuote(jup.mint, 1000);
  assert.deepEqual(calls.quote[0], [jup.mint, '4000000000', { sizeUsd: 1000, units: 4000, mark: 0.25 }]);
  assert.deepEqual({ units: quote.units, mark: quote.mark, outputUsdc: quote.outputUsdc }, { units: 4000, mark: 0.25, outputUsdc: 998 });
  assert.equal(calls.token, 1);
  await assert.rejects(data.getQuote(jup.mint, 50), { status: 400 });
});

test('loaders built on the history data serve market, quote, ladder and insights from it', async t => {
  const { data, calls, state } = setup(t);
  state.feeds.set(poolA, [swap(t0 - HOUR_MS)]);
  let seen = null;
  const loaders = createLoaders(data, { insights: async (mint, dependencies) => { seen = dependencies; return { mint }; } });
  assert.equal((await loaders.loadMarket(jup.mint)).token.symbol, 'JUP');
  const ladder = await loaders.loadLadder(jup.mint, 1000, { expanded: false });
  assert.deepEqual(ladder.samples.map(sample => sample.sizeUsd), [100, 1000]);
  await loaders.loadLadder(jup.mint, 1000, { expanded: false });
  assert.equal(calls.quote.length, 2);
  assert.deepEqual(await loaders.loadInsights(jup.mint), { mint: jup.mint });
  assert.equal(seen.loadMarket, loaders.loadMarket);
  assert.equal(seen.loadTradesRange, data.getPoolTradesRange);
  assert.equal(seen.loadTokenInfo, data.getTokenInfo);
  assert.equal(seen.loadTopHolders, data.getTopHolders);
  assert.equal(seen.loadTopTraders, data.getTopTraders);
  assert.equal(seen.loadHoldersChart, data.getHoldersChart);
  assert.equal(seen.loadTrades, loaders.loadTrades);
  assert.equal(loaders.loadTokenQuote, data.getQuoteForTokenAmount);
});
