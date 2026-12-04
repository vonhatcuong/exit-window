import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { handleWatch, sendJson } from '../lib/watch-http.js';
import { hashCredential, openWatchStore } from '../lib/watch-store.js';

const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const plan = { mint, positionUsd: 5000, horizonHours: 6, participationPct: 5, maxGapBps: null };

async function withWatches(run) {
  const store = openWatchStore(':memory:');
  const verifyOwner = async authorization => {
    if (authorization === 'Bearer alice') return 'alice';
    if (authorization === 'Bearer bob') return 'bob';
    return null;
  };
  const authenticate = async authorization => {
    const account = await verifyOwner(authorization);
    return account ? { owner: hashCredential(`supabase:${account}`), via: 'session' } : null;
  };
  const server = createServer((req, res) => {
    handleWatch(req, res, new URL(req.url, 'http://localhost'), store, authenticate)
      .catch(error => sendJson(res, error.status ?? 500, { error: error.message }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}/api/watches`;
  const post = (suffix, body, headers = {}) => fetch(base + suffix, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const list = headers => fetch(`${base}?mint=${mint}`, { headers });
  try {
    await run({ post, list, store });
  } finally {
    await new Promise(resolve => server.close(resolve));
    store.close();
  }
}

test('new watches require an account and another browser with the same account can read them', async () => {
  await withWatches(async ({ post, list }) => {
    const guest = await post('', plan);
    assert.equal(guest.status, 401);
    const invalid = await post('', plan, { authorization: 'Bearer invalid' });
    assert.equal(invalid.status, 401);

    const alice = { authorization: 'Bearer alice' };
    const bob = { authorization: 'Bearer bob' };
    const created = await post('', plan, alice);
    assert.equal(created.status, 201);
    assert.equal(created.headers.get('set-cookie'), null);
    const { watch } = await created.json();

    assert.deepEqual((await (await list(alice)).json()).watches.map(item => item.id), [watch.id]);
    assert.deepEqual((await (await list(bob)).json()).watches, []);
    assert.equal((await post(`/${watch.id}/key`, {}, bob)).status, 404);
    assert.equal((await post(`/${watch.id}/stop`, {}, alice)).status, 200);
  });
});

test('an authenticated account can import watches owned by the current browser', async () => {
  await withWatches(async ({ post, list, store }) => {
    const secret = 'x'.repeat(43);
    const legacy = store.create(hashCredential(secret), plan);
    const browser = { cookie: `ew_session=${secret}` };
    const alice = { authorization: 'Bearer alice' };
    assert.equal((await post('/import', {}, browser)).status, 401);
    assert.equal((await (await list(browser)).json()).watches[0].id, legacy.watch.id);
    const imported = await post('/import', {}, { ...browser, ...alice });
    assert.equal(imported.status, 200);
    assert.deepEqual(await imported.json(), { imported: 1 });
    assert.deepEqual((await (await list(browser)).json()).watches, []);
    assert.equal((await (await list(alice)).json()).watches[0].id, legacy.watch.id);
    assert.equal(store.lookup(legacy.key).id, legacy.watch.id);
  });
});
