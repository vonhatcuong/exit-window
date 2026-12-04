import assert from 'node:assert/strict';
import test from 'node:test';
import { openHistoryStore } from '../lib/history-store.js';
import { MARKETS } from '../public/markets.js';

const jup = MARKETS[0].mint;
const pool = 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW';
const other = 'HfgjZDmexhFVD28Vkb1NbQwWeXP3uDcVTLPjSGHmRHhL';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const MIN = 60_000;
const DAY = 24 * 3600_000;
const t0 = Date.parse('2026-12-04T10:00:00Z');
const token = (price = 0.25) => ({ mint: jup, symbol: 'JUP', name: 'Jupiter', image: null, decimals: 6, price });
const trade = (at, usd = '100.5', tx = `tx${at}`) => ({
  block_timestamp: new Date(at).toISOString().replace('.000Z', 'Z'), tx_hash: tx, tx_from_address: 'wallet1', kind: 'sell',
  from_token_address: jup, to_token_address: USDC, from_token_amount: '400', to_token_amount: '100',
  price_from_in_usd: '0.25', price_to_in_usd: '1.0', volume_in_usd: usd,
});

function open(t) {
  const store = openHistoryStore(':memory:');
  t.after(() => store.close());
  return store;
}

test('a price is kept once per ten minutes and the latest wins', t => {
  const store = open(t);
  assert.equal(store.token(jup), null);
  store.saveToken(token(0.25), t0);
  store.saveToken(token(0.26), t0 + 3 * MIN);
  store.saveToken(token(0.27), t0 + 11 * MIN);
  assert.equal(store.summary(jup).data.prices.rows, 2);
  assert.deepEqual(store.token(jup), { ...token(0.27), pricedAt: t0 + 11 * MIN });
});

test('pools come back in rank order from the latest bucket', t => {
  const store = open(t);
  const first = [{ address: pool, dex: 'ZeroFi', tvl: 900, reported24hVolume: 500, createdAt: null }];
  const second = [
    { address: other, dex: 'Meteora', tvl: 400, reported24hVolume: 800, createdAt: 1700000000 },
    { address: pool, dex: 'ZeroFi', tvl: 950, reported24hVolume: 600, createdAt: null },
  ];
  store.savePools(jup, first, t0);
  store.savePools(jup, second, t0 + 12 * MIN);
  assert.deepEqual(store.pools(jup), { at: t0 + 12 * MIN, pools: second });
  assert.equal(store.summary(jup).data.pools.rows, 3);
});

test('candles upsert and report the fetched hour', t => {
  const store = open(t);
  const hour = t0 / 1000;
  assert.equal(store.candlesHour(pool, jup), null);
  store.saveCandles(pool, jup, new Map([[hour - 7200, { volume: 10, closeUsd: 0.2 }], [hour - 3600, { volume: 20, closeUsd: null }]]), hour);
  store.saveCandles(pool, jup, new Map([[hour - 3600, { volume: 25, closeUsd: 0.21 }]]), hour + 3600);
  assert.equal(store.candlesHour(pool, jup), hour + 3600);
  assert.deepEqual([...store.candles(pool, jup, hour - 3600)], [[hour - 3600, { volume: 25, closeUsd: 0.21 }]]);
  assert.equal(store.candles(pool, jup, 0).size, 2);
});

test('the same swap is stored once and a row without a transaction is not stored', t => {
  const store = open(t);
  const rows = [trade(t0, '100.5', 'a'), trade(t0, '100.5', 'a'), { ...trade(t0, '7.25', 'a'), from_token_amount: '29' }, { ...trade(t0 + 1000), tx_hash: null }];
  assert.equal(store.saveTrades(pool, rows, { covers: false }), 2);
  assert.equal(store.saveTrades(pool, [trade(t0, '100.5', 'a')], { covers: false }), 0);
  assert.equal(store.trades(pool, { from: 0, to: t0 + DAY }).length, 2);
});

test('coverage grows across touching fetches and restarts across a gap', t => {
  const store = open(t);
  assert.equal(store.coverage(pool), null);
  store.saveTrades(pool, [trade(150)], { from: 100, to: 200, exhausted: true, covers: true });
  assert.deepEqual(store.coverage(pool), { from: 100, to: 200 });
  store.saveTrades(pool, [trade(250)], { from: 190, to: 300, exhausted: true, covers: true });
  assert.deepEqual(store.coverage(pool), { from: 100, to: 300 });
  store.saveTrades(pool, [trade(500), trade(550)], { from: 290, to: 600, exhausted: false, covers: true });
  assert.deepEqual(store.coverage(pool), { from: 500, to: 600 });
  store.saveTrades(pool, [trade(450)], { from: 100, to: 500, exhausted: false, covers: true });
  assert.deepEqual(store.coverage(pool), { from: 450, to: 600 });
});

test('rows from a non-covering fetch leave coverage alone', t => {
  const store = open(t);
  store.saveTrades(pool, [trade(150)], { from: 100, to: 200, exhausted: true, covers: true });
  store.saveTrades(pool, [trade(900)], { from: 0, to: 1000, exhausted: true, covers: false });
  assert.deepEqual(store.coverage(pool), { from: 100, to: 200 });
});

test('trades read newest first, in the API shape, and apply the size floor', t => {
  const store = open(t);
  const rows = [trade(t0, '100.5'), trade(t0 + 2000, '900'), trade(t0 + 1000, '250')];
  store.saveTrades(pool, rows, { covers: false });
  store.saveTrades(other, [trade(t0 + 500, '5000', 'elsewhere')], { covers: false });
  const read = store.trades(pool, { from: t0, to: t0 + 5000 });
  assert.deepEqual(read, [rows[1], rows[2], rows[0]].map(row => ({ ...row, pool_address: pool })));
  assert.deepEqual(store.trades(pool, { from: t0, to: t0 + 5000, minUsd: 250 }).map(row => row.volume_in_usd), ['900']);
  assert.deepEqual(store.trades(pool, { from: t0 + 1500, to: t0 + 5000 }).map(row => row.volume_in_usd), ['900']);
});

test('a snapshot is kept once per hour and the latest is read back', t => {
  const store = open(t);
  assert.equal(store.snapshot(jup, 'info'), null);
  store.saveSnapshot(jup, 'info', { holders: 1 }, t0);
  store.saveSnapshot(jup, 'info', { holders: 2 }, t0 + 20 * MIN);
  store.saveSnapshot(jup, 'info', { holders: 3 }, t0 + 61 * MIN);
  store.saveSnapshot(jup, 'top_traders', [{ a: 1 }], t0);
  assert.deepEqual(store.snapshot(jup, 'info'), { at: t0 + 61 * MIN, value: { holders: 3 } });
  assert.equal(store.summary(jup).data.snapshots.rows, 3);
});

test('a plan is kept once per token, size and budget per fifteen minutes and drops insights and actions', t => {
  const store = open(t);
  const plan = at => ({
    asOf: new Date(at).toISOString(), mint: jup, sizeUsd: 5000, maxLossPct: 3, verdict: 'fits',
    capacity: { p10Usd: 31033 }, exitScore: { value: 79, band: 'open' }, insights: { big: 'blob' }, actions: { blink: 'x' }, blockers: [],
  });
  store.savePlan(plan(t0));
  store.savePlan(plan(t0 + 5 * MIN));
  store.savePlan({ ...plan(t0 + 5 * MIN), sizeUsd: 10_000 });
  store.savePlan(plan(t0 + 16 * MIN));
  assert.equal(store.summary(jup).data.plans.rows, 3);
  const [first] = store.plans(jup);
  assert.equal(first.verdict, 'fits');
  assert.equal(first.exitScore, 79);
  assert.equal(first.p10Usd, 31033);
  assert.equal(first.plan.insights, undefined);
  assert.equal(first.plan.actions, undefined);
  assert.deepEqual(first.plan.capacity, { p10Usd: 31033 });
});

test('quotes are stored with their size and mark when known', t => {
  const store = open(t);
  store.saveQuote({ mint: jup, rawAmount: '4000000000', outputUsdc: 998.2, receivedAt: new Date(t0).toISOString(), venues: ['Orca'], sizeUsd: 1000, units: 4000, mark: 0.25 });
  store.saveQuote({ mint: jup, rawAmount: '1', outputUsdc: 0.2, receivedAt: new Date(t0 + 1000).toISOString(), venues: [] });
  const { quotes } = store.summary(jup).data;
  assert.deepEqual(quotes, { rows: 2, first: new Date(t0).toISOString(), last: new Date(t0 + 1000).toISOString() });
});

test('prune removes 91-day-old trades and snapshots and lifts coverage', t => {
  const store = open(t);
  const now = t0 + 100 * DAY;
  store.saveTrades(pool, [trade(now - 91 * DAY), trade(now - 89 * DAY)], { from: now - 92 * DAY, to: now, exhausted: true, covers: true });
  store.saveSnapshot(jup, 'info', {}, now - 91 * DAY);
  store.saveSnapshot(jup, 'info', {}, now - DAY);
  store.prune(now);
  assert.equal(store.trades(pool, { from: 0, to: now }).length, 1);
  assert.deepEqual(store.coverage(pool), { from: now - 90 * DAY, to: now });
  assert.equal(store.summary(jup).data.snapshots.rows, 1);
});

test('summary counts rows per kind and reports tracking', t => {
  const store = open(t);
  assert.deepEqual(store.summary(jup), {
    mint: jup, tracked: false, trackedReason: null, lastCollectedAt: null,
    data: Object.fromEntries(['prices', 'pools', 'candles', 'trades', 'snapshots', 'quotes', 'plans'].map(kind => [kind, { rows: 0, first: null, last: null }])),
  });
  store.saveToken(token(), t0);
  store.savePools(jup, [{ address: pool, dex: 'ZeroFi', tvl: 1, reported24hVolume: 1, createdAt: null }], t0);
  store.saveTrades(pool, [trade(t0 - MIN), trade(t0)], { covers: false });
  store.saveCandles(pool, jup, new Map([[t0 / 1000 - 3600, { volume: 1, closeUsd: 1 }]]), t0 / 1000);
  store.setTracked([{ mint: jup, reason: 'preset' }]);
  store.markCollected(jup, t0);
  const summary = store.summary(jup);
  assert.equal(summary.tracked, true);
  assert.equal(summary.trackedReason, 'preset');
  assert.equal(summary.lastCollectedAt, new Date(t0).toISOString());
  assert.deepEqual(summary.data.trades, { rows: 2, first: new Date(t0 - MIN).toISOString(), last: new Date(t0).toISOString() });
  assert.deepEqual(summary.data.candles, { rows: 1, first: new Date(t0 - 3600_000).toISOString(), last: new Date(t0 - 3600_000).toISOString() });
});

test('tracking is replaced as a whole and requests are listed most recent first', t => {
  const store = open(t);
  const wif = MARKETS[1].mint;
  store.touchRequested(jup, t0);
  store.touchRequested(wif, t0 + MIN);
  store.touchRequested(jup, t0 + 2 * MIN);
  assert.deepEqual(store.requestedSince(t0 + MIN), [jup, wif]);
  assert.deepEqual(store.requestedSince(t0 + 90_000), [jup]);
  store.setTracked([{ mint: jup, reason: 'preset' }, { mint: wif, reason: 'requested' }]);
  store.setTracked([{ mint: wif, reason: 'watch' }]);
  assert.deepEqual(store.tracked(), [{ mint: wif, reason: 'watch' }]);
  assert.equal(store.backfilledAt(jup), null);
  store.markBackfilled(jup, t0);
  assert.equal(store.backfilledAt(jup), t0);
});

test('the collector call counter adds up per day', t => {
  const store = open(t);
  assert.equal(store.callsOn('2026-12-04'), 0);
  store.addCalls('2026-12-04', 6);
  store.addCalls('2026-12-04', 4);
  store.addCalls('2026-12-05', 1);
  assert.equal(store.callsOn('2026-12-04'), 10);
});

test('the trade_rows view shows stored trades with full addresses for analysis', async t => {
  const { mkdtempSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { DatabaseSync } = await import('node:sqlite');
  const dir = mkdtempSync(join(tmpdir(), 'exit-window-history-'));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  const store = openHistoryStore(join(dir, 'market-history.sqlite'));
  store.saveTrades(pool, [trade(t0, '100.5', 'a'), trade(t0 + 1000, '7', 'b')], { covers: false });
  store.close();
  const db = new DatabaseSync(join(dir, 'market-history.sqlite'));
  t.after(() => db.close());
  const rows = db.prepare('SELECT * FROM trade_rows ORDER BY at').all();
  assert.deepEqual({ ...rows[0] }, {
    pool, at: t0, tx_hash: 'a', kind: 'sell', from_token_address: jup, to_token_address: USDC, from_token_amount: '400', to_token_amount: '100',
    price_from_in_usd: '0.25', price_to_in_usd: '1.0', volume_in_usd: '100.5', usd: 100.5, tx_from_address: 'wallet1', is_anomalous: null,
  });
  // Addresses repeat on every trade, so each is stored once and referenced by number.
  const columns = db.prepare('PRAGMA table_info(trades)').all().map(column => column.name);
  assert.ok(!columns.includes('pool') && !columns.includes('from_token_address') && !columns.includes('tx_from_address'));
});

test('a swap fetched again with a re-priced USD value is still one row', t => {
  const store = open(t);
  const at = Date.parse('2026-12-04T10:00:00Z');
  const range = { from: at - 3_600_000, to: at + 60_000, exhausted: true, covers: true };
  assert.equal(store.saveTrades('pool-a', [trade(at, '6852.885478642', 'txA')], range), 1);
  assert.equal(store.saveTrades('pool-a', [trade(at, '6852.957628611', 'txA')], range), 0, 'same transaction, direction and token amount');
  assert.equal(store.saveTrades('pool-a', [{ ...trade(at, '12.5', 'txA'), from_token_amount: '50' }], range), 1, 'a second swap of another size in that transaction');
  assert.deepEqual(store.trades('pool-a', { from: at - 3_600_000, to: at + 60_000 }).map(row => row.volume_in_usd).sort(), ['12.5', '6852.885478642']);
});
