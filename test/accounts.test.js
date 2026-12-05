import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { createAuthenticator, DEFAULT_SETTINGS, KEY_LIMIT, openAccountStore } from '../lib/accounts.js';
import { handleMcp } from '../lib/mcp-http.js';
import { hashCredential, openWatchStore } from '../lib/watch-store.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');

const jup = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const alice = hashCredential('supabase:alice');
const bob = hashCredential('supabase:bob');
const watchAuth = {
  config: { url: 'https://auth.example', publishableKey: 'sb_publishable_test', siteUrl: null },
  verifyOwner: async authorization => ({ 'Bearer alice.session.token': 'alice', 'Bearer bob.session.token': 'bob' })[authorization] ?? null,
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

test('settings start at the defaults, merge valid changes and refuse values the models cannot use', () => {
  const store = openAccountStore(':memory:');
  assert.deepEqual(store.settings(alice), DEFAULT_SETTINGS);
  const saved = store.saveSettings(alice, { defaultSizeUsd: 25_000, participationPct: 8, webhookUrl: 'https://bot.example.com/hook' });
  assert.deepEqual(saved, { ...DEFAULT_SETTINGS, defaultSizeUsd: 25_000, participationPct: 8, webhookUrl: 'https://bot.example.com/hook' });
  assert.equal(store.saveSettings(alice, { maxLossPct: 1.5 }).defaultSizeUsd, 25_000, 'a partial update keeps the rest');
  assert.equal(store.saveSettings(alice, { webhookUrl: '' }).webhookUrl, '');
  assert.deepEqual(store.settings(bob), DEFAULT_SETTINGS, 'settings belong to one account');
  for (const bad of [
    { defaultSizeUsd: 50 }, { maxLossPct: 40 }, { participationPct: 2.5 }, { participationPct: 30 },
    { horizonHours: 12 }, { webhookUrl: 'http://bot.example.com' }, [], null,
  ]) {
    assert.throws(() => store.saveSettings(alice, bad), { status: 400 }, JSON.stringify(bad));
  }
  assert.equal(store.settings(alice).maxLossPct, 1.5, 'a refused update changes nothing');
  store.close();
});

test('an API key is shown once, resolves to its account, and stops working when revoked', () => {
  const store = openAccountStore(':memory:');
  const now = Date.UTC(2026, 11, 4);
  const { key, secret } = store.createKey(alice, '  market maker bot ', now);
  assert.match(secret, /^ew_live_[A-Za-z0-9_-]{43}$/);
  assert.equal(key.label, 'market maker bot');
  assert.equal(key.hint, `ew_live_…${secret.slice(-4)}`);
  assert.equal(key.lastUsedAt, null);
  assert.ok(!JSON.stringify(store.keys(alice)).includes(secret), 'the list never carries the secret');
  assert.equal(store.ownerOfKey(secret, now + 5000), alice);
  assert.equal(store.keys(alice)[0].lastUsedAt, new Date(now + 5000).toISOString());
  assert.equal(store.ownerOfKey(`ew_live_${'x'.repeat(43)}`, now), null);
  assert.equal(store.ownerOfKey('not-a-key', now), null);
  assert.equal(store.revokeKey(bob, key.id, now), null, 'another account cannot revoke it');
  assert.equal(store.revokeKey(alice, key.id, now + 9000).revokedAt, new Date(now + 9000).toISOString());
  assert.equal(store.ownerOfKey(secret, now + 10_000), null);
  assert.deepEqual(store.keys(alice), [], 'revoked keys leave the list');
  for (let index = 0; index < KEY_LIMIT; index += 1) store.createKey(alice, `bot ${index}`, now);
  assert.throws(() => store.createKey(alice, 'one too many', now), { status: 409 });
  assert.equal(store.createKey(bob, '', now).key.label, 'API key', 'the limit is per account and a blank label gets a default');
  store.close();
});

test('the authenticator accepts a session or an API key and nothing else', async () => {
  const accounts = openAccountStore(':memory:');
  const authenticate = createAuthenticator({ verifyOwner: watchAuth.verifyOwner, accounts });
  const { secret } = accounts.createKey(alice, 'bot');
  assert.deepEqual(await authenticate('Bearer alice.session.token'), { owner: alice, via: 'session' });
  assert.deepEqual(await authenticate(`Bearer ${secret}`), { owner: alice, via: 'key' });
  assert.equal(await authenticate('Bearer mallory.session.token'), null);
  assert.equal(await authenticate(`Bearer ew_live_${'y'.repeat(43)}`), null);
  assert.equal(await authenticate(undefined), null);
  accounts.close();
});

test('with accounts configured the data API needs a session or an API key, and public routes stay open', async () => {
  await withApp(async (base, accounts) => {
    for (const path of [`/api/market?mint=${jup}`, `/api/insights?mint=${jup}`, `/api/exit-plan?mint=${jup}&size=5000`,
      `/api/watches?mint=${jup}`, '/api/settings', '/api/keys']) {
      const response = await fetch(base + path);
      assert.equal(response.status, 401, path);
      assert.match(response.headers.get('www-authenticate'), /^Bearer/);
      assert.match((await response.json()).error, /Sign in/);
    }
    assert.equal((await fetch(`${base}/api/market?mint=${jup}`, { headers: { authorization: 'Bearer mallory.session.token' } })).status, 401);
    assert.equal((await fetch(`${base}/api/market?mint=${jup}`, { headers: asAlice })).status, 200);
    const { secret } = accounts.createKey(alice, 'bot');
    const viaKey = await fetch(`${base}/api/exit-plan`, {
      method: 'POST', headers: { ...json, authorization: `Bearer ${secret}` }, body: JSON.stringify({ mint: jup, sizeUsd: 5000 }),
    });
    assert.equal(viaKey.status, 200);
    assert.equal((await viaKey.json()).mint, jup);

    assert.equal((await (await fetch(`${base}/api/auth/config`)).json()).url, 'https://auth.example');
    assert.equal((await fetch(`${base}/api/live-proof`)).status, 200);
    const sample = await fetch(`${base}/api/sample`);
    assert.equal(sample.status, 200);
    assert.deepEqual(await sample.json(), { mint: jup, sizeUsd: 5000, maxLossPct: 3 });
    const sizedSample = await fetch(`${base}/api/sample?mint=${jup}&size=50000&maxLossPct=2`);
    assert.equal(sizedSample.status, 200);
    assert.deepEqual(await sizedSample.json(), { mint: jup, sizeUsd: 50000, maxLossPct: 2 });
    assert.equal((await fetch(`${base}/api/sample?mint=EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm`)).status, 200);
    const custom = await fetch(`${base}/api/sample?mint=So11111111111111111111111111111111111111112`);
    assert.equal(custom.status, 400, 'the public sample covers the presets only');
  });

  // Public long-tail discovery + discovered mints work through /api/sample without sign-in
  const longTailMint = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
  await withApp(async base => {
    const disc = await fetch(`${base}/api/discover`);
    assert.equal(disc.status, 200);
    assert.equal((await fetch(`${base}/api/sample?mint=${longTailMint}&size=10000`)).status, 200);
    assert.equal((await fetch(`${base}/api/sample?mint=So11111111111111111111111111111111111111112`)).status, 400);
  }, {
    loadDiscover: async () => ({ tokens: [{ mint: longTailMint, symbol: 'BONK', tvlUsd: 100_000, largestPoolShare: 0.85 }] }),
  });

  // Public execution-report check (no auth required) + 5-minute cache deduplication
  let reportCalls = 0;
  await withApp(async base => {
    const wallet = 'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o';
    const first = await fetch(`${base}/api/execution-report?wallet=${wallet}&days=30`);
    assert.equal(first.status, 200);
    assert.equal((await first.json()).wallet, wallet);
    const second = await fetch(`${base}/api/execution-report?wallet=${wallet}&days=30`);
    assert.equal(second.status, 200);
    assert.equal(reportCalls, 1, 'cached execution report should reuse result within 5 minutes');
  }, {
    loadExecutionReport: async (wallet, opts) => {
      reportCalls += 1;
      return { asOf: new Date().toISOString(), wallet, window: { days: opts.days }, totals: { sells: 0, soldUsd: 0, hiddenCostUsd: 0 } };
    },
  });
});

test('a session manages settings and keys; an API key can use the data API but cannot mint keys', async () => {
  await withApp(async base => {
    const put = body => fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...json, ...asAlice }, body: JSON.stringify(body) });
    assert.deepEqual((await (await fetch(`${base}/api/settings`, { headers: asAlice })).json()).settings, DEFAULT_SETTINGS);
    assert.equal((await (await put({ defaultSizeUsd: 12_000, horizonHours: 6 })).json()).settings.horizonHours, 6);
    assert.equal((await put({ maxLossPct: 99 })).status, 400);
    assert.equal((await (await fetch(`${base}/api/settings`, { headers: asAlice })).json()).settings.defaultSizeUsd, 12_000);

    const created = await fetch(`${base}/api/keys`, { method: 'POST', headers: { ...json, ...asAlice }, body: JSON.stringify({ label: 'sniper' }) });
    assert.equal(created.status, 201);
    const { key, secret } = await created.json();
    const withKey = { authorization: `Bearer ${secret}` };
    const listed = await (await fetch(`${base}/api/keys`, { headers: asAlice })).json();
    assert.deepEqual(listed.keys.map(item => item.id), [key.id]);
    assert.equal(listed.limit, KEY_LIMIT);

    assert.equal((await fetch(`${base}/api/settings`, { headers: withKey })).status, 200, 'a key may read settings');
    assert.equal((await fetch(`${base}/api/keys`, { method: 'POST', headers: { ...json, ...withKey }, body: '{}' })).status, 403);
    assert.equal((await fetch(`${base}/api/keys`, { headers: withKey })).status, 403);
    assert.equal((await fetch(`${base}/api/settings`, { method: 'PUT', headers: { ...json, ...withKey }, body: '{}' })).status, 403);

    const bobRevoke = await fetch(`${base}/api/keys/${key.id}/revoke`, { method: 'POST', headers: { ...json, authorization: 'Bearer bob.session.token' }, body: '{}' });
    assert.equal(bobRevoke.status, 404);
    assert.equal((await fetch(`${base}/api/keys/${key.id}/revoke`, { method: 'POST', headers: { ...json, ...asAlice }, body: '{}' })).status, 200);
    assert.equal((await fetch(`${base}/api/market?mint=${jup}`, { headers: withKey })).status, 401, 'a revoked key is refused');
  });
});

test('a watch started with an API key belongs to the same account as the browser session', async () => {
  await withApp(async (base, accounts) => {
    const { secret } = accounts.createKey(alice, 'bot');
    const plan = { mint: jup, positionUsd: 5000, horizonHours: 6, participationPct: 5, maxGapBps: null };
    const started = await fetch(`${base}/api/watches`, { method: 'POST', headers: { ...json, authorization: `Bearer ${secret}` }, body: JSON.stringify(plan) });
    assert.equal(started.status, 201);
    const seen = await (await fetch(`${base}/api/watches?mint=${jup}`, { headers: asAlice })).json();
    assert.equal(seen.watches.length, 1);
    const others = await (await fetch(`${base}/api/watches?mint=${jup}`, { headers: { authorization: 'Bearer bob.session.token' } })).json();
    assert.equal(others.watches.length, 0);
  });
});

test('without Supabase the gate is off and the account routes say accounts are not configured', async () => {
  await withApp(async base => {
    assert.equal((await fetch(`${base}/api/market?mint=${jup}`)).status, 200);
    assert.equal(await (await fetch(`${base}/api/auth/config`)).json(), null);
    const settings = await fetch(`${base}/api/settings`);
    assert.equal(settings.status, 503);
    assert.match((await settings.json()).error, /not configured/);
    assert.equal((await fetch(`${base}/api/keys`)).status, 503);
  }, { watchAuth: null });
});

test('the landing page and login are public shells, every feature has an app URL, and old links redirect', async () => {
  await withApp(async base => {
    const page = async path => {
      const response = await fetch(base + path, { redirect: 'manual' });
      return { status: response.status, location: response.headers.get('location'), body: response.status === 200 ? await response.text() : '' };
    };
    assert.match((await page('/')).body, /<title>Exit Window · Know your exit before you enter<\/title>/);
    const login = await page('/login');
    assert.equal(login.status, 200);
    assert.match(login.body, /<div id="root"><\/div>/);
    const app = await page('/app');
    assert.equal(app.status, 200);
    assert.match(app.body, /<div id="root"><\/div>/);
    assert.match(app.body, /type="module"/);
    for (const feature of ['', '/capacity', '/timing', '/impact', '/flow', '/execute', '/replay', '/watch']) {
      const res = await page(`/app/markets/${jup}${feature}`);
      assert.equal(res.status, 200, feature || 'overview');
      assert.match(res.body, /<div id="root"><\/div>/, feature || 'overview');
      assert.match(res.body, /JUP \(Jupiter\) · Exit Window/, feature || 'overview');
    }
    assert.equal((await page(`/app/markets/${jup}/secrets`)).status, 404);
    assert.equal((await page('/app/markets/not-a-mint')).status, 404);
    assert.match((await page('/app/wallet')).body, /Wallet Slippage Audit · Exit Window/);
    assert.match((await page('/app/settings')).body, /<div id="root"><\/div>/);
    assert.match((await page('/kols')).body, /Solana KOL Exit &amp; Slippage Tracker · Exit Window/);
    assert.equal((await page('/bots')).status, 200);
    assert.equal((await page('/live-proof')).status, 200);
    assert.deepEqual(await page(`/markets/${jup}`), { status: 302, location: `/app/markets/${jup}`, body: '' });
    assert.deepEqual(await page('/wallet?wallet=abc&days=7'), { status: 302, location: '/app/wallet?wallet=abc&days=7', body: '' });
  });
});

test('MCP accepts an account API key and refuses an unknown one', async t => {
  const accounts = openAccountStore(':memory:');
  const { secret } = accounts.createKey(alice, 'agent');
  let served = 0;
  const makeServer = () => ({
    connect: async () => { served += 1; },
    close: async () => {},
  });
  const server = createServer((request, response) => handleMcp(request, response, makeServer, undefined, key => accounts.ownerOfKey(key)));
  // The stub transport never answers, so each call only needs to get past authentication.
  server.listen(0, '0.0.0.0');
  await once(server, 'listening');
  t.after(() => {
    server.closeAllConnections();
    server.close();
    accounts.close();
  });
  const call = authorization => fetch(`http://localhost:${server.address().port}/mcp`, {
    method: 'POST', headers: { ...json, accept: 'application/json, text/event-stream', authorization },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }), signal: AbortSignal.timeout(1500),
  }).then(response => response.status, () => 'accepted');
  assert.equal(await call(`Bearer ew_live_${'z'.repeat(43)}`), 401);
  assert.equal(served, 0);
  assert.notEqual(await call(`Bearer ${secret}`), 401);
  assert.equal(served, 1);
});
