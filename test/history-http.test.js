import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { openAccountStore } from '../lib/accounts.js';
import { getQuote, getQuoteForTokenAmount, setQuoteRecorder } from '../lib/data.js';
import { buildExitPlan, setPlanRecorder } from '../lib/exit-plan.js';
import { openHistoryStore } from '../lib/history-store.js';
import { createExitMcp } from '../lib/mcp.js';
import { handleMcp } from '../lib/mcp-http.js';
import { hashCredential, openWatchStore } from '../lib/watch-store.js';
import { HOUR, MARKETS } from '../public/markets.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');

const [jup, wif, jito] = MARKETS.map(market => market.mint);
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const unlisted = `${'1'.repeat(43)}2`;
const watchAuth = {
  config: { url: 'https://auth.example', publishableKey: 'sb_publishable_test', siteUrl: null },
  verifyOwner: async authorization => ({ 'Bearer alice.session.token': 'alice' })[authorization] ?? null,
};
const asAlice = { authorization: 'Bearer alice.session.token' };
const json = { 'content-type': 'application/json' };

async function withApp(run, options = {}) {
  const accounts = openAccountStore(':memory:');
  const app = createApp({
    watches: openWatchStore(':memory:'), accounts, watchAuth,
    poolProof: { read: () => ({ rows: [] }) },
    loadMarket: async mint => ({ token: { mint }, pools: [] }),
    loadInsights: async () => ({ flow24h: null }),
    loadExitPlan: async (mint, { sizeUsd, maxLossPct }) => ({ mint, sizeUsd, maxLossPct }),
    loadAction: async mint => ({ mint }),
    ...options,
  });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}`, accounts);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
}

function marketFixture(now) {
  const latestHourEnd = Math.floor(now / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: 28 * 24 }, (_, index) => latestHourEnd - (28 * 24 - index) * HOUR);
  return {
    token: { ...MARKETS[0], image: null, price: 0.24, decimals: 6 }, provider: 'CoinGecko API · Pro', capturedAt: new Date(now).toISOString(), latestHourEnd, timeline,
    hourlyMarks: timeline.map(() => ({ closeUsd: 0.24, pool: 'big' })),
    pools: [{ address: 'big', dex: 'ZeroFi', volumes: timeline.map(() => 20_000), error: null }],
  };
}

test('every Jupiter quote reaches the recorder with its size and mark, and a throwing recorder does not fail the quote', async t => {
  const recorded = [];
  setQuoteRecorder(quote => recorded.push(quote));
  t.after(() => setQuoteRecorder(null));
  t.mock.method(globalThis, 'fetch', async url => {
    const target = new URL(url);
    if (target.hostname === 'api.jup.ag') {
      return Response.json({
        inputMint: unlisted, outputMint: USDC, inAmount: target.searchParams.get('amount'), outAmount: '998000000',
        routePlan: [{ swapInfo: { label: 'Orca' } }],
      });
    }
    return Response.json({ data: { attributes: { address: unlisted, symbol: 'TEST', name: 'Test', decimals: 6, price_usd: '0.25' } } });
  });
  const quote = await getQuote(unlisted, 1000);
  assert.deepEqual(recorded, [{
    mint: unlisted, rawAmount: '4000000000', outputUsdc: 998, receivedAt: quote.receivedAt, venues: ['Orca'], sizeUsd: 1000, units: 4000, mark: 0.25,
  }]);
  await getQuoteForTokenAmount(unlisted, '1000');
  assert.deepEqual({ rawAmount: recorded[1].rawAmount, sizeUsd: recorded[1].sizeUsd }, { rawAmount: '1000', sizeUsd: undefined });
  const errors = t.mock.method(console, 'error', () => {});
  setQuoteRecorder(() => { throw new Error('database is locked'); });
  assert.equal((await getQuoteForTokenAmount(unlisted, '2000')).outputUsdc, 998);
  assert.equal(errors.mock.callCount(), 1);
});

test('a finished plan reaches the plan recorder, and a throwing recorder does not fail the plan', async t => {
  const now = Date.UTC(2026, 11, 4, 1, 41, 30);
  const recorded = [];
  setPlanRecorder(plan => recorded.push(plan));
  t.after(() => setPlanRecorder(null));
  const dependencies = {
    loadMarket: async () => marketFixture(now), loadInsights: async () => null,
    loadLadder: async (mint, positionUsd) => ({ samples: [{ sizeUsd: positionUsd, quote: { outputUsdc: positionUsd * 0.999, receivedAt: new Date(now).toISOString() }, gapBps: 1 }] }),
  };
  const plan = await buildExitPlan(jup, { sizeUsd: 5000, maxLossPct: 3, now }, dependencies);
  assert.deepEqual(recorded, [plan]);
  const errors = t.mock.method(console, 'error', () => {});
  setPlanRecorder(() => { throw new Error('disk full'); });
  assert.equal((await buildExitPlan(jup, { sizeUsd: 5000, maxLossPct: 3, now }, dependencies)).mint, jup);
  assert.equal(errors.mock.callCount(), 1);
});

test('/api/history needs an account, reports stored rows and answers 503 without a store', async t => {
  const history = openHistoryStore(':memory:');
  t.after(() => history.close());
  history.saveToken({ mint: jup, symbol: 'JUP', name: 'Jupiter', image: null, decimals: 6, price: 0.25 }, Date.parse('2026-12-04T10:00:00Z'));
  await withApp(async base => {
    assert.equal((await fetch(`${base}/api/history?mint=${jup}`)).status, 401);
    const response = await fetch(`${base}/api/history?mint=${jup}`, { headers: asAlice });
    assert.equal(response.status, 200);
    const summary = await response.json();
    assert.deepEqual([summary.mint, summary.tracked, summary.data.prices.rows, summary.data.trades.rows], [jup, false, 1, 0]);
    assert.equal(summary.data.prices.first, '2026-12-04T10:00:00.000Z');
    assert.equal((await fetch(`${base}/api/history?mint=not-a-mint`, { headers: asAlice })).status, 400);
  }, { history });
  await withApp(async base => {
    assert.equal((await fetch(`${base}/api/history?mint=${jup}`, { headers: asAlice })).status, 503);
  });
});

test('signed-in plan, market and insights calls mark the token as requested; the public sample and the Blink do not', async t => {
  const history = openHistoryStore(':memory:');
  t.after(() => history.close());
  const requested = () => history.requestedSince(0);
  await withApp(async base => {
    await fetch(`${base}/api/sample?mint=${jup}`);
    await fetch(`${base}/actions/exit?mint=${jup}&usd=500`);
    await fetch(`${base}/api/market?mint=${jup}`);
    await fetch(`${base}/api/quote?mint=${jup}&size=1000`, { headers: asAlice });
    await fetch(`${base}/api/market?mint=not-a-mint`, { headers: asAlice });
    assert.deepEqual(requested(), []);
    await fetch(`${base}/api/market?mint=${jup}`, { headers: asAlice });
    assert.deepEqual(requested(), [jup]);
    await fetch(`${base}/api/insights?mint=${wif}`, { headers: asAlice });
    await fetch(`${base}/api/exit-plan?mint=${jito}&size=5000`, { headers: asAlice });
    await fetch(`${base}/api/exit-plan`, { method: 'POST', headers: { ...asAlice, ...json }, body: JSON.stringify({ mint: unlisted, sizeUsd: 5000 }) });
    assert.deepEqual(requested().sort(), [jup, wif, jito, unlisted].sort());
  }, { history, loadQuote: async () => ({ outputUsdc: 1 }) });
});

test('in open mode every plan, market and insights call counts', async t => {
  const history = openHistoryStore(':memory:');
  t.after(() => history.close());
  await withApp(async base => {
    await fetch(`${base}/api/sample?mint=${wif}`);
    await fetch(`${base}/api/exit-plan?mint=${jup}&size=5000`);
    assert.deepEqual(history.requestedSince(0), [jup]);
  }, { history, watchAuth: null });
});

test('MCP plan, insight and capacity tools report the token they were asked about; quotes do not', async t => {
  const seen = [];
  const server = createExitMcp({
    onRequest: mint => seen.push(mint),
    loadMarket: async () => marketFixture(Date.now()), loadQuote: async () => ({ outputUsdc: 1, receivedAt: new Date().toISOString(), venues: [], units: 1, mark: 1 }),
    loadInsights: async () => ({ flow24h: null, warnings: [] }), loadExitPlan: async mint => ({ mint }),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'exit-window-test', version: '1.0.0' });
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  await client.callTool({ name: 'quote_exit_route', arguments: { token: 'JUP', positionUsd: 1500 } });
  assert.deepEqual(seen, []);
  await client.callTool({ name: 'plan_exit', arguments: { token: 'JUP', positionUsd: 5000 } });
  await client.callTool({ name: 'token_exit_insights', arguments: { token: wif } });
  await client.callTool({ name: 'assess_exit_position', arguments: { token: jito, positionUsd: 1500, participationPct: 5, horizonHours: 6 } });
  await client.callTool({ name: 'size_exit_position', arguments: { token: 'JUP', participationPct: 5, horizonHours: 6, lossBudgetUsd: 100, costBps: 10 } });
  assert.deepEqual(seen, [jup, wif, jito, jup]);
});

test('the MCP endpoint tracks requests for an account key or in open mode, never for an anonymous local call', async t => {
  const accounts = openAccountStore(':memory:');
  const { secret } = accounts.createKey(hashCredential('supabase:alice'), 'agent');
  const touch = () => {};
  const seen = [];
  let tracking = { touch, countAll: false };
  const makeServer = options => {
    seen.push(options.onRequest);
    return { connect: async () => {}, close: async () => {} };
  };
  const server = createServer((request, response) => handleMcp(request, response, makeServer, undefined, key => accounts.ownerOfKey(key), tracking));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
    accounts.close();
  });
  const call = authorization => fetch(`http://127.0.0.1:${server.address().port}/mcp`, {
    method: 'POST', headers: { ...json, accept: 'application/json, text/event-stream', ...(authorization ? { authorization } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }), signal: AbortSignal.timeout(1500),
  }).then(response => response.status, () => 'accepted');
  await call(`Bearer ${secret}`);
  await call();
  tracking = { touch, countAll: true };
  await call();
  assert.deepEqual(seen, [touch, undefined, touch]);
});
