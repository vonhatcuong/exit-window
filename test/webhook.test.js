import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { checkWatchesOnce, handleWatch, sendJson } from '../lib/watch-http.js';
import { planChanges } from '../lib/watch-rules.js';
import { hashCredential, openWatchStore } from '../lib/watch-store.js';
import { checkWebhookUrl, deliverWebhook, signBody } from '../lib/webhook.js';
import { accountOwner } from '../lib/accounts.js';

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const plan = { mint, positionUsd: 5000, horizonHours: 6, participationPct: 5, maxGapBps: null };
const summary = (overrides = {}) => ({ verdict: 'fits', 'exitScore.band': 'open', 'stampede.level': 'calm', 'capacity.p10Usd': 40_000, blockers: 0, ...overrides });
const okResult = (planState, checkedAt = '2026-12-04T02:00:00.000Z') => ({
  checkedAt, status: 'within_limits', capacity: { status: 'ok' }, quote: { status: 'disabled' }, plan: planState,
});

function fakeFetch(statuses) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init });
    const status = statuses[Math.min(calls.length - 1, statuses.length - 1)];
    if (status === 'network') throw new TypeError('fetch failed');
    return { ok: status >= 200 && status < 300, status, body: { cancel: async () => {} } };
  };
  return { fetch, calls };
}

test('webhook URLs must be https on a public host and bodies are signed with HMAC-SHA256', async () => {
  assert.equal(checkWebhookUrl(undefined), null);
  assert.equal(checkWebhookUrl('https://hooks.example.com/exit?x=1'), 'https://hooks.example.com/exit?x=1');
  for (const bad of ['http://hooks.example.com/a', 'https://localhost/a', 'https://127.0.0.1/a', 'https://[::1]/a', 'https://user:pw@hooks.example.com/a', `https://hooks.example.com/${'a'.repeat(500)}`, 'nope']) {
    assert.throws(() => checkWebhookUrl(bad), /https/, bad);
  }
  const body = JSON.stringify({ event: 'test' });
  assert.equal(signBody('secret', body), `sha256=${createHmac('sha256', 'secret').update(body).digest('hex')}`);

  const first = fakeFetch([204]);
  const payload = { event: 'exit_watch', watchId: 'w1', mint, at: 'now', changes: [{ field: 'verdict', from: 'fits', to: 'tight' }], current: {} };
  const delivered = await deliverWebhook({ url: 'https://hooks.example.com/x', secret: 'k', payload, fetch: first.fetch, delays: [0, 0, 0] });
  assert.equal(delivered.status, 'delivered 204');
  assert.equal(delivered.attempts, 1);
  assert.equal(first.calls.length, 1);
  const { init } = first.calls[0];
  assert.equal(init.method, 'POST');
  assert.equal(init.headers['content-type'], 'application/json');
  assert.equal(init.headers['x-exit-window-event'], 'exit_watch');
  assert.equal(init.headers['x-exit-window-signature'], signBody('k', init.body));
  assert.deepEqual(JSON.parse(init.body), payload);

  const retried = fakeFetch(['network', 500, 200]);
  const eventually = await deliverWebhook({ url: 'https://hooks.example.com/x', secret: 'k', payload, fetch: retried.fetch, delays: [0, 0, 0] });
  assert.equal(eventually.status, 'delivered 200');
  assert.equal(eventually.attempts, 3);
  const failing = fakeFetch([503]);
  const failed = await deliverWebhook({ url: 'https://hooks.example.com/x', secret: 'k', payload, fetch: failing.fetch, delays: [0, 0, 0] });
  assert.equal(failed.status, 'failed 503');
  assert.equal(failing.calls.length, 3);
});

test('plan changes fire on verdict, band and stampede level flips and on a P10 drop over 25% from the reference', () => {
  const first = planChanges(null, summary());
  assert.deepEqual(first.changes, []);
  assert.equal(first.state.p10Ref, 40_000);
  const same = planChanges(first.state, summary());
  assert.deepEqual(same.changes, []);
  const flipped = planChanges(same.state, summary({ verdict: 'tight', 'exitScore.band': 'narrow', 'stampede.level': 'elevated', 'capacity.p10Usd': 36_000 }));
  assert.deepEqual(flipped.changes, [
    { field: 'verdict', from: 'fits', to: 'tight' },
    { field: 'exitScore.band', from: 'open', to: 'narrow' },
    { field: 'stampede.level', from: 'calm', to: 'elevated' },
  ]);
  assert.equal(flipped.state.p10Ref, 40_000);
  const slid = planChanges(flipped.state, summary({ verdict: 'tight', 'exitScore.band': 'narrow', 'stampede.level': 'elevated', 'capacity.p10Usd': 29_000 }));
  assert.deepEqual(slid.changes, [{ field: 'capacity.p10Usd', from: 40_000, to: 29_000 }]);
  assert.equal(slid.state.p10Ref, 29_000);
  const higher = planChanges(slid.state, summary({ verdict: 'tight', 'exitScore.band': 'narrow', 'stampede.level': 'elevated', 'capacity.p10Usd': 45_000 }));
  assert.deepEqual(higher.changes, []);
  assert.equal(higher.state.p10Ref, 45_000);
  const unknown = planChanges(higher.state, null);
  assert.deepEqual(unknown, { state: higher.state, changes: [] });
  const nullFields = planChanges(higher.state, summary({ verdict: 'tight', 'exitScore.band': null, 'stampede.level': null, 'capacity.p10Usd': null }));
  assert.deepEqual(nullFields.changes, [{ field: 'exitScore.band', from: 'narrow', to: null }].filter(() => false));
});

test('the store keeps the webhook secret, exposes only the URL and delivery status, and reports changes on record', () => {
  const store = openWatchStore(':memory:');
  try {
    const owner = hashCredential('alice');
    const plain = store.create(owner, plan, Date.now(), null);
    assert.equal(plain.webhook, undefined);
    assert.equal(plain.watch.webhook, null);
    const created = store.create(owner, plan, Date.now(), null, 'https://hooks.example.com/exit');
    assert.match(created.webhook.secret, /^[0-9a-f]{64}$/);
    assert.equal(created.webhook.url, 'https://hooks.example.com/exit');
    assert.deepEqual(created.watch.webhook, { url: 'https://hooks.example.com/exit', lastDeliveryAt: null, lastStatus: null });
    assert.equal(JSON.stringify(store.list(owner, mint)).includes(created.webhook.secret), false);
    assert.deepEqual(store.webhookFor(owner, created.watch.id), { id: created.watch.id, mint, url: 'https://hooks.example.com/exit', secret: created.webhook.secret });
    assert.equal(store.webhookFor(hashCredential('bob'), created.watch.id), null);

    store.stop(owner, plain.watch.id);
    const claim = store.claim(Date.now(), 1000);
    assert.equal(claim.id, created.watch.id);
    const first = store.record(claim, okResult(summary()));
    assert.deepEqual(first.changes, []);
    assert.equal(first.webhook.url, 'https://hooks.example.com/exit');
    const again = store.claim(Date.now() + 2000, 1000);
    const second = store.record(again, okResult(summary({ verdict: 'tight' })));
    assert.deepEqual(second.changes, [{ field: 'verdict', from: 'fits', to: 'tight' }]);
    assert.equal(second.webhook.secret, created.webhook.secret);
    store.markDelivery(created.watch.id, Date.parse('2026-12-04T02:00:05Z'), 'delivered 200');
    assert.deepEqual(store.list(owner, mint)[0].webhook, { url: 'https://hooks.example.com/exit', lastDeliveryAt: '2026-12-04T02:00:05.000Z', lastStatus: 'delivered 200' });
  } finally {
    store.close();
  }
});

test('webhooks are limited to signed-in owners, returned once, testable, and delivered by the worker on changes', async () => {
  const store = openWatchStore(':memory:');
  const sent = [];
  const sendWebhook = async ({ url, secret, payload }) => {
    sent.push({ url, secret, payload });
    return { status: 'delivered 200', attempts: 1, at: new Date().toISOString() };
  };
  const authenticate = async authorization => {
    const account = authorization === 'Bearer alice' ? 'alice' : authorization === 'Bearer bob' ? 'bob' : null;
    return account ? { owner: accountOwner(account), via: 'session' } : null;
  };
  const server = createServer((req, res) => {
    handleWatch(req, res, new URL(req.url, 'http://localhost'), store, authenticate, { sendWebhook })
      .catch(error => sendJson(res, error.status ?? 500, { error: error.message }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/watches`;
  const post = (suffix, body, headers = {}) => fetch(base + suffix, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const alice = { authorization: 'Bearer alice' };
  try {
    assert.equal((await post('', { ...plan, webhookUrl: 'https://hooks.example.com/exit' })).status, 401);
    assert.equal((await post('', { ...plan, webhookUrl: 'http://hooks.example.com/exit' }, alice)).status, 400);
    const created = await post('', { ...plan, webhookUrl: 'https://hooks.example.com/exit' }, alice);
    assert.equal(created.status, 201);
    const body = await created.json();
    assert.match(body.webhook.secret, /^[0-9a-f]{64}$/);
    assert.equal(body.watch.webhook.url, 'https://hooks.example.com/exit');
    const listed = await (await fetch(`${base}?mint=${mint}`, { headers: alice })).json();
    assert.deepEqual(listed.watches[0].webhook, { url: 'https://hooks.example.com/exit', lastDeliveryAt: null, lastStatus: null });
    assert.equal(JSON.stringify(listed).includes(body.webhook.secret), false);

    const tested = await post(`/${body.watch.id}/test-webhook`, {}, alice);
    assert.equal(tested.status, 200);
    assert.deepEqual(await tested.json(), { delivered: true, status: 'delivered 200', attempts: 1 });
    assert.equal(sent.length, 1);
    assert.equal(sent[0].payload.event, 'test');
    assert.equal(sent[0].payload.watchId, body.watch.id);
    assert.equal(sent[0].secret, body.webhook.secret);
    assert.equal((await post(`/${body.watch.id}/test-webhook`, {}, { authorization: 'Bearer bob' })).status, 404);
    assert.equal((await post(`/${body.watch.id}/test-webhook`, {})).status, 401);
    const after = await (await fetch(`${base}?mint=${mint}`, { headers: alice })).json();
    assert.equal(after.watches[0].webhook.lastStatus, 'delivered 200');
    assert.ok(after.watches[0].webhook.lastDeliveryAt);

    const results = [okResult(summary()), okResult(summary({ verdict: 'tight', 'capacity.p10Usd': 20_000 }), '2026-12-04T02:05:00.000Z')];
    let index = 0;
    const evaluate = async () => results[index++];
    const first = await checkWatchesOnce(store, { evaluate, cadenceMs: 0, sendWebhook });
    await first.delivery;
    assert.deepEqual(first.changes, []);
    assert.equal(sent.length, 1);
    const second = await checkWatchesOnce(store, { evaluate, cadenceMs: 60_000, sendWebhook });
    await second.delivery;
    assert.deepEqual(second.changes, [{ field: 'verdict', from: 'fits', to: 'tight' }, { field: 'capacity.p10Usd', from: 40_000, to: 20_000 }]);
    assert.equal(sent.length, 2);
    assert.deepEqual(sent[1].payload, {
      event: 'exit_watch', watchId: body.watch.id, mint, at: '2026-12-04T02:05:00.000Z',
      changes: second.changes, current: { verdict: 'tight', capacity: { p10Usd: 20_000 }, blockers: 0 },
    });
    assert.equal(await checkWatchesOnce(store, { evaluate, cadenceMs: 60_000, sendWebhook }), null);
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
});
