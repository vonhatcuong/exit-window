import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { PublicError } from '../lib/data.js';
import { openWatchStore } from '../lib/watch-store.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');
const root = fileURLToPath(new URL('../', import.meta.url));

function rawRequest(port, requestLine) {
  return new Promise((resolve, reject) => {
    const socket = connect(port, '127.0.0.1');
    let data = '';
    socket.on('connect', () => socket.write(`${requestLine}\r\nHost: localhost\r\nConnection: close\r\n\r\n`));
    socket.on('data', chunk => { data += chunk; });
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
}

async function withApp(run, options = {}) {
  const app = createApp({ watches: openWatchStore(':memory:'), ...options });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    await run(`http://127.0.0.1:${server.address().port}`, server.address().port);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
}

test('a malformed request target gets 400 and the real server process stays alive', async t => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'exit-window-cache-'));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: root,
    env: { ...process.env, PORT: '0', WATCH_DB_PATH: ':memory:', MARKET_CACHE_DIR: cacheDir, POOL_PROOF_ENABLED: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  t.after(() => {
    child.kill();
    rmSync(cacheDir, { force: true, recursive: true });
  });
  let logs = '';
  child.stderr.on('data', chunk => { logs += chunk; });
  const port = await new Promise((resolve, reject) => {
    child.stdout.on('data', chunk => {
      const match = String(chunk).match(/running on port (\d+)/);
      if (match) resolve(Number(match[1]));
    });
    child.on('exit', code => reject(new Error(`server exited early with ${code}: ${logs}`)));
  });
  const reply = await rawRequest(port, 'GET http://[ HTTP/1.1');
  assert.match(reply, /^HTTP\/1\.1 400/);
  const alive = await fetch(`http://127.0.0.1:${port}/styles.css`);
  assert.equal(alive.status, 200);
  assert.equal(child.exitCode, null);
});

test('API and watch routes are rate limited per forwarded client IP with Retry-After', async () => {
  await withApp(async base => {
    const get = (path, ip) => fetch(base + path, { headers: { 'x-forwarded-for': `${ip}, 10.0.0.9` } });
    for (let i = 0; i < 3; i++) assert.equal((await get('/api/auth/config', '203.0.113.1')).status, 200);
    const limited = await get('/api/auth/config', '203.0.113.1');
    assert.equal(limited.status, 429);
    assert.match(limited.headers.get('retry-after'), /^\d+$/);
    assert.equal((await limited.json()).error.includes('Too many requests'), true);
    assert.equal((await get('/api/watches?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', '203.0.113.1')).status, 429);
    assert.equal((await get('/api/auth/config', '203.0.113.2')).status, 200);
    assert.equal((await get('/styles.css', '203.0.113.1')).status, 200);
  }, { rateLimit: { capacity: 3, refillPerSecond: 0.1 } });
});

test('quote and ladder sizes are rounded before they reach the quote cache', async () => {
  const sizes = [];
  await withApp(async base => {
    const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
    for (const size of ['5432.17', '5433', '123456']) {
      assert.equal((await fetch(`${base}/api/ladder?mint=${mint}&size=${size}`)).status, 200);
    }
    assert.deepEqual(sizes, [5430, 5430, 123000]);
    assert.equal((await fetch(`${base}/api/ladder?mint=${mint}&size=abc`)).status, 400);
  }, {
    loadLadder: async (mint, size) => {
      if (!Number.isFinite(size)) throw new PublicError('Enter a position between $100 and $10 million.', 400);
      sizes.push(size);
      return { mint, positionUsd: size, samples: [] };
    },
  });
});

test('market responses carry insights without depending on them, and insights and discovery have routes', async () => {
  const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  const loadMarket = async requested => ({ token: { mint: requested }, pools: [], provider: 'fixture' });
  await withApp(async base => {
    const market = await (await fetch(`${base}/api/market?mint=${mint}`)).json();
    assert.equal(market.token.mint, mint);
    assert.equal(market.insights.flow24h.trades, 3);
    const insights = await (await fetch(`${base}/api/insights?mint=${mint}`)).json();
    assert.equal(insights.flow24h.trades, 3);
    const discover = await fetch(`${base}/api/discover`);
    assert.equal(discover.status, 200);
    assert.deepEqual((await discover.json()).tokens, []);
  }, {
    loadMarket,
    loadInsights: async () => ({ flow24h: { trades: 3 } }),
    loadDiscover: async () => ({ tokens: [] }),
  });
  await withApp(async base => {
    const response = await fetch(`${base}/api/market?mint=${mint}`);
    assert.equal(response.status, 200);
    assert.equal((await response.json()).insights, null);
  }, { loadMarket, loadInsights: async () => { throw new Error('insight bug'); } });
  await withApp(async base => {
    assert.equal((await fetch(`${base}/api/insights?mint=not-a-mint`)).status, 400);
    const withoutKey = await fetch(`${base}/api/discover`);
    assert.equal(withoutKey.status, 403);
    assert.match((await withoutKey.json()).error, /Analyst/);
  });
});
