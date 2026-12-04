import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { ACTION_HEADERS, actionMetadata, actionTransaction } from '../lib/actions.js';
import { PublicError } from '../lib/data.js';
import { openWatchStore } from '../lib/watch-store.js';
import { HOUR, MARKETS } from '../public/markets.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');
const jup = MARKETS[0];
const account = 'HJET2UTj71Maj2vW2hPr5DSD3hXLeEFXrHUTJ92Ukrv5';

function marketFixture() {
  const latestHourEnd = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: 28 * 24 }, (_, index) => latestHourEnd - (28 * 24 - index) * HOUR);
  return {
    token: { ...jup, image: null, price: 0.25, decimals: 6 }, provider: 'CoinGecko API · Pro', capturedAt: new Date().toISOString(), latestHourEnd, timeline,
    hourlyMarks: timeline.map(() => ({ closeUsd: 0.25, pool: 'big' })),
    pools: [
      { address: 'big', dex: 'ZeroFi', volumes: timeline.map(() => 20_000), error: null },
      { address: 'small', dex: 'Meteora', volumes: timeline.map(() => 8_000), error: null },
    ],
  };
}
const insights = (warnings = []) => ({ warnings, impact: { lambdaPctPerKUsd: 0.01 } });
const deps = (overrides = {}) => ({
  baseUrl: 'https://exit.example', loadMarket: async () => marketFixture(), loadInsights: async () => insights(),
  loadOrder: async (mint, raw, taker) => ({ transaction: `tx:${raw}:${taker}`, outputUsdc: Number(raw) / 1e6 * 0.25 * 0.996, requestId: 'r1' }),
  ...overrides,
});

test('action metadata offers the hourly outage slice, half of it and a capped custom amount', async () => {
  const metadata = await actionMetadata(jup.mint, null, deps());
  assert.equal(metadata.type, 'action');
  assert.equal(metadata.icon, 'https://exit.example/exit-window-icon.svg');
  assert.equal(metadata.title, 'Sell one Exit Window slice of JUP');
  assert.match(metadata.description, /P10 hourly capacity \$400 with the largest pool offline · expected impact 0\.004% for \$400/);
  assert.equal(metadata.label, 'Sell $400');
  assert.deepEqual(metadata.links.actions.map(action => action.label), ['Sell $400', 'Sell $200', 'Custom']);
  assert.equal(metadata.links.actions[0].href, `/actions/exit?mint=${jup.mint}&usd=400`);
  assert.equal(metadata.links.actions[2].href, `/actions/exit?mint=${jup.mint}&usd={usd}`);
  assert.deepEqual(metadata.links.actions[2].parameters, [{ name: 'usd', label: 'USD to sell (max $1,600)', required: true }]);
  const custom = await actionMetadata(jup.mint, '1000', deps());
  assert.equal(custom.label, 'Sell $1,000');
  assert.equal(custom.links.actions[1].label, 'Sell $500');
  await assert.rejects(actionMetadata(jup.mint, '1601', deps()), /caps one Blink at \$1,600/);
  await assert.rejects(actionMetadata(jup.mint, '50', deps()), /at least \$100/);
  await assert.rejects(actionMetadata(jup.mint, null, deps({
    loadInsights: async () => insights([{ code: 'honeypot_flagged', severity: 'block', text: 'Flagged as a honeypot.' }]),
  })), /refuses this market: Flagged as a honeypot/);
  const huge = await actionMetadata(jup.mint, null, deps({ loadMarket: async () => ({ ...marketFixture(), pools: marketFixture().pools.map(pool => ({ ...pool, volumes: pool.volumes.map(() => 50_000_000) })) }) }));
  assert.equal(huge.label, 'Sell $50,000');
  assert.match(huge.links.actions[2].parameters[0].label, /max \$50,000/);
});

test('action transactions convert USD to token base units for the taker and refuse blocked markets', async () => {
  const result = await actionTransaction(jup.mint, '400', account, deps());
  assert.equal(result.type, 'transaction');
  assert.equal(result.transaction, `tx:1600000000:${account}`);
  assert.equal(result.message, 'Sell $400 of JUP for ≈ $398 USDC (impact 0.40%).');
  await assert.rejects(actionTransaction(jup.mint, '400', 'not-a-key', deps()), /wallet public key/);
  await assert.rejects(actionTransaction(jup.mint, '400', account, deps({ loadInsights: async () => insights([{ severity: 'block', text: 'Mint authority active.' }]) })), /refuses/);
  await assert.rejects(actionTransaction(jup.mint, '5000', account, deps()), /caps one Blink/);
  await assert.rejects(actionTransaction(jup.mint, '400', account, deps({ loadOrder: async () => { throw new PublicError('Jupiter could not build the order: Insufficient balance.', 422); } })), /Insufficient balance/);
  await assert.rejects(actionTransaction(jup.mint, '400', account, deps({ loadMarket: async () => ({ ...marketFixture(), token: { ...jup, price: null, decimals: 6 } }) })), /price or decimals/);
});

test('/actions routes answer with the Solana Actions headers, CORS preflight and action-style errors', async () => {
  const app = createApp({
    watches: openWatchStore(':memory:'),
    loadMarket: async () => marketFixture(),
    loadInsights: async () => insights(),
    loadActionTransaction: async (mint, usd, taker) => ({ type: 'transaction', transaction: `tx:${usd}:${taker}`, message: 'ok' }),
  });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const expectHeaders = response => {
    for (const [name, value] of Object.entries(ACTION_HEADERS)) assert.equal(response.headers.get(name), value, name);
  };
  try {
    const rules = await fetch(`${base}/actions.json`);
    expectHeaders(rules);
    assert.deepEqual(await rules.json(), { rules: [{ pathPattern: '/actions/exit*', apiPath: '/actions/exit*' }] });
    const preflight = await fetch(`${base}/actions/exit`, { method: 'OPTIONS' });
    assert.equal(preflight.status, 204);
    expectHeaders(preflight);
    const metadata = await fetch(`${base}/actions/exit?mint=${jup.mint}&usd=400`);
    assert.equal(metadata.status, 200);
    expectHeaders(metadata);
    const body = await metadata.json();
    assert.equal(body.icon, `${base}/exit-window-icon.svg`);
    assert.equal(body.label, 'Sell $400');
    const icon = await fetch(body.icon);
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get('content-type'), 'image/svg+xml');
    const posted = await fetch(`${base}/actions/exit?mint=${jup.mint}&usd=400`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ account }),
    });
    assert.equal(posted.status, 200);
    expectHeaders(posted);
    assert.equal((await posted.json()).transaction, `tx:400:${account}`);
    const bad = await fetch(`${base}/actions/exit?mint=nope`);
    assert.equal(bad.status, 400);
    expectHeaders(bad);
    assert.deepEqual(Object.keys(await bad.json()), ['message']);
    const unknown = await fetch(`${base}/actions/other`);
    assert.equal(unknown.status, 404);
    assert.deepEqual(Object.keys(await unknown.json()), ['message']);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
});

test('a Blink is refused while the market is a saved snapshot', async () => {
  const stale = deps({ loadMarket: async () => ({ ...marketFixture(), isSnapshot: true }) });
  const expected = { status: 503, message: 'Live market data is unavailable, so this sell is paused. Try again in a minute.' };
  await assert.rejects(actionMetadata(jup.mint, null, stale), expected);
  await assert.rejects(actionTransaction(jup.mint, '400', account, stale), expected);
});
