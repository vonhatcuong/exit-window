import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PublicError } from '../lib/data.js';
import { buildExecutionReport, checkDays, checkWallet } from '../lib/execution-report.js';
import { openWatchStore } from '../lib/watch-store.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');
const fixture = JSON.parse(readFileSync(new URL('./fixtures/wallet-trades.json', import.meta.url), 'utf8'));
const wallet = fixture.meta.wallet;
const now = Date.parse('2026-12-04T01:30:00Z');
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';

const deps = (overrides = {}) => ({
  loadWalletTrades: async (address, { mint }) => fixture.trades.filter(trade => address === wallet && (!mint || trade.from_token_address === mint)),
  loadMinuteCloses: async pool => new Map((fixture.candles[pool] ?? []).map(([time, , , , close]) => [time, close])),
  loadSymbols: async mints => new Map(mints.map(mint => [mint, { symbol: fixture.tokens.data.find(row => row.attributes.address === mint)?.attributes.symbol ?? null }])),
  loadQuote: async (mint, size) => ({ outputUsdc: size * 0.995, receivedAt: new Date(now).toISOString() }),
  ...overrides,
});

test('sells are priced against the pool price before them, totalled, grouped by token and compared with a ladder', async () => {
  const report = await buildExecutionReport(wallet, { days: 7, now }, deps());
  assert.equal(report.wallet, wallet);
  assert.equal(report.mint, null);
  assert.deepEqual(report.window, { days: 7, from: new Date(now - 7 * 86_400_000).toISOString(), to: new Date(now).toISOString() });
  assert.equal(report.trades.length, 12);
  assert.equal(report.coverage.tradesFetched, 12);
  assert.ok(report.trades.every((trade, index) => index === 0 || trade.at <= report.trades[index - 1].at));
  const scored = report.trades.filter(trade => trade.refSource?.startsWith('pool-'));
  assert.ok(scored.some(trade => trade.refSource === 'pool-prior-minute-close'));
  assert.equal(scored.length, report.coverage.sellsScored);
  assert.ok(scored.length >= 9, `${scored.length} scored`);
  for (const trade of scored) {
    assert.ok(trade.refPriceUsd > 0 && trade.fillPriceUsd > 0 && trade.fillUsd > 0 && trade.tokenAmount > 0);
    assert.ok(Math.abs(trade.slippagePct - (trade.refPriceUsd - trade.fillPriceUsd) / trade.refPriceUsd * 100) < 1e-3);
    assert.equal(trade.hiddenCostUsd, Number(Math.max(0, trade.slippagePct / 100 * trade.fillUsd).toFixed(6)));
    assert.equal(trade.anomalous, false);
    assert.match(trade.tx, /^[1-9A-HJ-NP-Za-km-z]{64,88}$/);
  }
  const unscored = report.trades.filter(trade => trade.refSource === null);
  assert.ok(unscored.every(trade => trade.slippagePct === null && trade.hiddenCostUsd === null));
  assert.equal(report.coverage.complete, unscored.length === 0);
  assert.deepEqual(new Set(report.trades.map(trade => trade.token.symbol)), new Set(['JUP', 'PENGU', 'STONK']));
  assert.equal(report.totals.sells, 12);
  assert.ok(Math.abs(report.totals.soldUsd - report.trades.reduce((sum, trade) => sum + trade.fillUsd, 0)) < 1e-6);
  assert.ok(report.totals.hiddenCostUsd >= 0);
  assert.ok(report.totals.worst === null || report.totals.worst.hiddenCostUsd >= 0);
  assert.deepEqual(report.byToken.map(group => group.sells).reduce((sum, value) => sum + value, 0), 12);
  assert.ok(report.byToken.every(group => group.symbol && group.soldUsd >= 0));
  assert.equal(report.ladderComparison.length, 3);
  assert.ok(report.ladderComparison.every(row => row.ladderCostUsd === null && /below the \$400/.test(row.note)));
  assert.deepEqual(report.reasons, { trades: null, ladderComparison: null });
  assert.deepEqual(report.attribution.text, 'Data by GeckoTerminal');
});

test('a sell that sets its own minute close is still charged against the minute before it', async () => {
  const at = Date.parse('2026-12-04T01:10:30Z');
  const minute = Math.floor(at / 60_000) * 60;
  const sell = { kind: 'sell', block_timestamp: new Date(at).toISOString(), tx_hash: 'tx', pool_address: 'pool', from_token_address: JUP, from_token_amount: '100000', volume_in_usd: '24000', price_from_in_usd: '0.24' };
  const score = async closes => (await buildExecutionReport(wallet, { days: 1, now }, deps({ loadWalletTrades: async () => [sell], loadMinuteCloses: async () => new Map(closes) }))).trades[0];
  // The sell printed 0.24 and closed its own minute there; the market stood at 0.25 two minutes earlier.
  const arrival = await score([[minute, 0.24], [minute - 120, 0.25]]);
  assert.equal(arrival.refSource, 'pool-prior-minute-close');
  assert.equal(arrival.refPriceUsd, 0.25);
  assert.equal(arrival.slippagePct, 4);
  assert.equal(arrival.hiddenCostUsd, 960);
  const fallback = await score([[minute, 0.24], [minute - 16 * 60, 0.25]]);
  assert.equal(fallback.refSource, 'pool-minute-close');
  assert.equal(fallback.hiddenCostUsd, 0);
  const none = await score([[minute + 60, 0.24]]);
  assert.equal(none.refSource, null);
  assert.equal(none.hiddenCostUsd, null);
});

test('ladder comparison quotes four slices for tokens that sold enough, and filters, windows and empties are honest', async () => {
  const scaled = fixture.trades.map(trade => ({ ...trade, volume_in_usd: String(Number(trade.volume_in_usd) * 20_000) }));
  const quotes = [];
  const report = await buildExecutionReport(wallet, { days: 7, now }, deps({
    loadWalletTrades: async () => scaled,
    loadQuote: async (mint, size) => {
      quotes.push([mint, size]);
      if (mint === JUP) throw new PublicError('Jupiter returned no quote for this size.', 422);
      return { outputUsdc: size * 0.99 };
    },
  }));
  const pengu = report.ladderComparison.find(row => row.symbol === 'PENGU');
  assert.equal(pengu.note, "Ladder of 4 slices at today's Jupiter quotes.");
  assert.equal(pengu.ladderCostUsd, Number((pengu.soldUsd * 0.01).toFixed(2)));
  assert.match(report.ladderComparison.find(row => row.symbol === 'JUP').note, /no quote/);
  assert.equal(quotes.length, 3);
  assert.ok(quotes.every(([, size]) => size >= 100));

  const filtered = await buildExecutionReport(wallet, { mint: JUP, days: 30, now }, deps());
  assert.equal(filtered.mint, JUP);
  assert.equal(filtered.trades.length, 5);
  assert.equal(filtered.byToken.length, 1);
  const narrow = await buildExecutionReport(wallet, { days: 1, now: Date.parse('2026-12-04T00:50:00Z') }, deps());
  assert.ok(narrow.trades.every(trade => Date.parse(trade.at) >= Date.parse('2026-12-03T00:50:00Z') && trade.at <= '2026-12-04T00:50:00.000Z'));
  const empty = await buildExecutionReport(wallet, { days: 7, now }, deps({ loadWalletTrades: async () => [] }));
  assert.deepEqual(empty.trades, []);
  assert.equal(empty.totals.sells, 0);
  assert.equal(empty.totals.hiddenCostPct, null);
  assert.equal(empty.totals.worst, null);
  assert.match(empty.reasons.trades, /No sells/);
  assert.match(empty.reasons.ladderComparison, /three sells/);
  const capped = await buildExecutionReport(wallet, { days: 7, now }, deps({
    loadWalletTrades: async () => Array.from({ length: 200 }, (_, index) => ({ ...fixture.trades[0], block_timestamp: new Date(now - index * 60_000).toISOString() })),
  }));
  assert.equal(capped.coverage.complete, false);
  assert.match(capped.coverage.note, /latest 200 trades/);
  assert.throws(() => checkWallet('0xabc'), /wallet address/);
  assert.equal(checkDays(undefined), 30);
  assert.throws(() => checkDays('400'), /between 1 and 90/);
  await assert.rejects(buildExecutionReport(wallet, { mint: 'bad', now }, deps()), /token mint/);
});

test('GET /api/execution-report validates the wallet and passes filters', async () => {
  const calls = [];
  const app = createApp({ watches: openWatchStore(':memory:'), loadExecutionReport: async (address, options) => { calls.push([address, options]); return { wallet: address }; } });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    assert.equal((await fetch(`${base}/api/execution-report?wallet=${wallet}&days=7`)).status, 200);
    assert.equal((await fetch(`${base}/api/execution-report?wallet=${wallet}&mint=${JUP}`)).status, 200);
    assert.deepEqual(calls, [[wallet, { mint: null, days: 7 }], [wallet, { mint: JUP, days: 30 }]]);
    const bad = await fetch(`${base}/api/execution-report?wallet=nope`);
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /wallet address/);
    assert.equal((await fetch(`${base}/api/execution-report?wallet=${wallet}&days=0`)).status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
});
