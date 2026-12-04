import assert from 'node:assert/strict';
import test from 'node:test';
import { assembleMarket, PublicError } from '../lib/data.js';
import { countingUpstream, startHistoryCollector, trackedTokens } from '../lib/history-collector.js';
import { openHistoryStore } from '../lib/history-store.js';
import { openWatchStore } from '../lib/watch-store.js';
import { HOUR, MARKETS } from '../public/markets.js';

const [jup, wif, jito] = MARKETS.map(market => market.mint);
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const t0 = Date.parse('2026-12-04T10:05:00Z');
const MIN = 60_000;
const extra = index => `${'1'.repeat(43)}${'23456789ABCDEFGH'[index]}`;

function setup(t, options = {}) {
  const store = openHistoryStore(':memory:');
  t.after(() => store.close());
  const clock = { time: t0 };
  const calls = { token: [], range: [], quote: [], waits: [] };
  const state = { tokenErrors: new Map(), quoteError: null };
  const symbolOf = mint => MARKETS.find(market => market.mint === mint)?.symbol ?? 'SPL';
  const upstream = {
    assembleMarket,
    providerLabel: () => 'CoinGecko API · Pro',
    fetchToken: async mint => {
      calls.token.push(mint);
      if (state.tokenErrors.has(mint)) throw state.tokenErrors.get(mint);
      return { mint, symbol: symbolOf(mint), name: symbolOf(mint), image: null, decimals: 6, price: 0.25 };
    },
    fetchPools: async mint => ['a', 'b'].map((side, index) => ({
      address: `${symbolOf(mint)}-pool-${side}`, dex: 'Orca', tvl: 1_000_000, reported24hVolume: 500_000 - index, createdAt: null,
    })),
    fetchCandles: async (address, mint, at) => new Map(Array.from({ length: 24 * 28 }, (_, index) => [at - (index + 1) * HOUR, { volume: 20_000, closeUsd: 0.25 }])),
    getPoolTradesRange: async (address, { from, to, maxPages }) => {
      calls.range.push({ address, maxPages });
      const at = to - 5 * MIN;
      return {
        trades: [{
          block_timestamp: new Date(at).toISOString(), tx_hash: `tx-${address}-${at}`, tx_from_address: 'wallet', kind: 'sell',
          from_token_address: 'token', to_token_address: USDC, from_token_amount: '400', to_token_amount: '100',
          price_from_in_usd: '0.25', price_to_in_usd: '1.0', volume_in_usd: '100', pool_address: address,
        }],
        pages: 1, exhausted: true,
      };
    },
    getPoolTrades: async () => [],
    getTokenInfo: async mint => ({ address: mint, holders: { count: 10 } }),
    getTopHolders: async () => [],
    getTopTraders: async () => [],
    getHoldersChart: async () => [],
    getQuoteForTokenAmount: async (mint, rawAmount, meta) => {
      calls.quote.push({ mint, ...meta });
      if (state.quoteError) throw state.quoteError;
      return { outputUsdc: meta.sizeUsd * 0.999, receivedAt: new Date(clock.time).toISOString(), venues: ['Orca'] };
    },
  };
  const collector = startHistoryCollector({
    store, upstream, enabled: false, now: () => clock.time, wait: async ms => void calls.waits.push(ms), ...options,
  });
  return { store, clock, calls, state, collector, upstream };
}

test('tracked tokens are presets, then watched, then requested, capped at twelve, without duplicates', () => {
  const watched = [wif, extra(0), extra(1)];
  const requested = [extra(1), jup, ...Array.from({ length: 10 }, (_, index) => extra(index + 2))];
  const tracked = trackedTokens({ watched, requested });
  assert.equal(tracked.length, 12);
  assert.deepEqual(tracked.slice(0, 6), [
    { mint: jup, reason: 'preset' }, { mint: wif, reason: 'preset' }, { mint: jito, reason: 'preset' },
    { mint: extra(0), reason: 'watch' }, { mint: extra(1), reason: 'watch' }, { mint: extra(2), reason: 'requested' },
  ]);
  assert.equal(new Set(tracked.map(token => token.mint)).size, 12);
});

test('watchedMints orders by active watch count, then newest', t => {
  const watches = openWatchStore(':memory:');
  t.after(() => watches.close());
  const plan = mint => ({ mint, positionUsd: 1000 });
  watches.create('owner-a', plan(jup), 1000, 'ip-a');
  watches.create('owner-a', plan(wif), 2000, 'ip-a');
  watches.create('owner-b', plan(jito), 3000, 'ip-b');
  watches.create('owner-b', plan(wif), 4000, 'ip-b');
  const stopped = watches.create('owner-c', plan(extra(0)), 5000, 'ip-c');
  watches.stop('owner-c', stopped.watch.id);
  assert.deepEqual(watches.watchedMints(), [wif, jito, jup]);
});

test('a cycle stores price, pools, candles, trades and a plan for each tracked token and asks for three fixed quotes', async t => {
  const { store, calls, collector } = setup(t);
  const result = await collector.runOnce();
  assert.deepEqual(result, { collected: [jup, wif, jito], skipped: null });
  for (const mint of [jup, wif, jito]) {
    const summary = store.summary(mint);
    assert.deepEqual([summary.tracked, summary.trackedReason, summary.lastCollectedAt], [true, 'preset', new Date(t0).toISOString()]);
    assert.equal(summary.data.prices.rows, 1);
    assert.equal(summary.data.pools.rows, 2);
    assert.equal(summary.data.candles.rows, 2 * 24 * 28);
    assert.equal(summary.data.trades.rows, 2);
    assert.equal(summary.data.plans.rows, 1);
    assert.ok(summary.data.snapshots.rows >= 1);
    assert.deepEqual(calls.quote.filter(quote => quote.mint === mint).slice(0, 3).map(quote => quote.sizeUsd), [1000, 10_000, 100_000]);
  }
  const [plan] = store.plans(jup);
  assert.deepEqual([plan.sizeUsd, plan.maxLossPct, plan.at], [5000, 3, t0]);
  assert.ok(['fits', 'tight', 'blocked'].includes(plan.verdict));
  assert.deepEqual(calls.waits, [5000, 5000]);
});

test('the first cycle backfills with the larger page budget and later cycles do not', async t => {
  const { clock, calls, collector, store } = setup(t);
  await collector.runOnce();
  assert.deepEqual(calls.range.filter(call => call.address.startsWith('JUP')).map(call => call.maxPages), [75, 75]);
  assert.equal(store.backfilledAt(jup), t0);
  calls.range.length = 0;
  clock.time += 15 * MIN;
  await collector.runOnce();
  assert.deepEqual(calls.range.filter(call => call.address.startsWith('JUP')).map(call => call.maxPages), [8, 8]);
});

test('the cycle stops at the daily cap and leaves the remaining tokens for the next day', async t => {
  const { store, clock, collector } = setup(t, { dailyCap: 5 });
  assert.deepEqual(await collector.runOnce(), { collected: [jup], skipped: 'daily cap' });
  assert.ok(store.callsOn('2026-12-04') >= 5);
  assert.equal(store.summary(wif).data.prices.rows, 0);
  assert.deepEqual(await collector.runOnce(), { collected: [], skipped: 'daily cap' });
  clock.time += 24 * 60 * MIN;
  assert.equal((await collector.runOnce()).collected[0], jup);
});

test('a token whose market fails does not stop the others', async t => {
  const { state, collector } = setup(t);
  state.tokenErrors.set(wif, new PublicError('CoinGecko could not find this market.', 404));
  t.mock.method(console, 'error', () => {});
  assert.deepEqual(await collector.runOnce(), { collected: [jup, jito], skipped: null });
});

test('a rate-limited quote skips the rest of that token\'s fixed quotes and the plan is still recorded', async t => {
  const { store, state, calls, collector } = setup(t);
  state.quoteError = new PublicError('Jupiter is rate limited. Try again in a minute.', 429);
  await collector.runOnce();
  assert.deepEqual(calls.quote.filter(quote => quote.mint === jup).map(quote => quote.sizeUsd).slice(0, 2).includes(10_000), false);
  assert.equal(store.summary(jup).data.plans.rows, 1);
  assert.equal(store.plans(jup)[0].plan.ladder.totalOutUsd, null);
});

test('collector calls are counted per upstream request and per trade page, and quotes are free', async () => {
  let total = 0;
  const counted = countingUpstream({
    fetchToken: async () => 'token', getPoolTradesRange: async () => ({ trades: [], pages: 4, exhausted: true }),
    getQuoteForTokenAmount: async () => 'quote', providerLabel: () => 'label',
  }, count => { total += count; });
  await counted.fetchToken('mint');
  await counted.getPoolTradesRange('pool', {});
  await counted.getQuoteForTokenAmount('mint', '1');
  assert.equal(counted.providerLabel(), 'label');
  assert.equal(total, 5);
});

test('the timer runs a cycle only when the collector is enabled', async t => {
  const off = setup(t);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(off.calls.token.length, 0);
  const on = setup(t, { enabled: true, startDelayMs: 0, intervalMs: 60_000 });
  t.after(() => on.collector.stop());
  await new Promise(resolve => setTimeout(resolve, 200));
  assert.ok(on.calls.token.length >= 3);
});

test('a trade range that fails after its first page keeps the fetched pages and every request is counted', async t => {
  const { getPoolTradesRange } = await import('../lib/data.js');
  const before = process.env.COINGECKO_PRO_API_KEY;
  process.env.COINGECKO_PRO_API_KEY = 'test-key';
  t.after(() => {
    if (before === undefined) delete process.env.COINGECKO_PRO_API_KEY;
    else process.env.COINGECKO_PRO_API_KEY = before;
  });
  let requests = 0;
  let failFrom = 3;
  t.mock.method(globalThis, 'fetch', async () => {
    requests++;
    if (requests >= failFrom) return new Response('{}', { status: 429 });
    return Response.json({
      data: [{ attributes: { tx_hash: `tx${requests}`, from_token_address: 'a', volume_in_usd: '10', block_timestamp: '2026-12-04T10:00:00Z' } }],
      meta: { next_cursor: `c${requests}` },
    });
  });
  let counted = 0;
  const upstream = countingUpstream({ getPoolTradesRange }, n => { counted += n; });
  const range = { from: Date.parse('2026-12-03T10:00:00Z'), to: Date.parse('2026-12-04T10:05:00Z'), maxPages: 150 };
  const partial = await upstream.getPoolTradesRange('pool-a', range);
  assert.deepEqual([partial.trades.length, partial.pages, partial.exhausted], [2, 3, false]);
  assert.equal(counted, 3);
  requests = 0;
  failFrom = 1;
  await assert.rejects(upstream.getPoolTradesRange('pool-a', range), { status: 429 });
  assert.equal(counted, 4, 'a range that fails on its first page costs one request');
});
