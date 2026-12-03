import assert from 'node:assert/strict';
import test from 'node:test';
import { cached, PublicError, roundPositionUsd } from '../lib/data.js';
import { clientIp, createRateLimiter } from '../lib/rate-limit.js';
import { hashCredential, openWatchStore } from '../lib/watch-store.js';

const DAY = 24 * 3600_000;
const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const plan = { mint, positionUsd: 5000, horizonHours: 6, participationPct: 5, maxGapBps: null };

test('token bucket refills over time and reports a whole-second Retry-After', () => {
  let now = 1_000_000;
  const limiter = createRateLimiter({ capacity: 2, refillPerSecond: 0.5, now: () => now });
  assert.equal(limiter.take('a').allowed, true);
  assert.equal(limiter.take('a').allowed, true);
  const denied = limiter.take('a');
  assert.equal(denied.allowed, false);
  assert.equal(denied.retryAfter, 2);
  assert.equal(limiter.take('b').allowed, true);
  now += 2000;
  assert.equal(limiter.take('a').allowed, true);
  assert.equal(limiter.take('a').allowed, false);
});

test('client IP prefers the first forwarded address and falls back to the socket', () => {
  const socket = { remoteAddress: '::ffff:127.0.0.1' };
  assert.equal(clientIp({ headers: { 'x-forwarded-for': ' 198.51.100.7 , 10.0.0.1' }, socket }), '198.51.100.7');
  assert.equal(clientIp({ headers: {}, socket }), '::ffff:127.0.0.1');
});

test('cached() keeps upstream failures for a cooling period and honors Retry-After on 429', async () => {
  let now = 5_000_000;
  const clock = () => now;
  const cache = new Map();
  let calls = 0;
  const failing = () => cached(cache, 'k', async () => {
    calls++;
    throw new PublicError('limited', 429, { retryAfter: 90 });
  }, { now: clock });
  await assert.rejects(failing, /limited/);
  await assert.rejects(failing, /limited/);
  assert.equal(calls, 1);
  assert.equal(cache.get('k').expires, now + 90_000);
  now += 90_001;
  await assert.rejects(failing, /limited/);
  assert.equal(calls, 2);

  const plain = () => cached(cache, 'p', async () => { throw new PublicError('down', 502); }, { now: clock });
  await assert.rejects(plain);
  assert.equal(cache.get('p').expires, now + 45_000);
  const brief = () => cached(cache, 'b', async () => { throw new PublicError('limited', 429, { retryAfter: 0 }); }, { now: clock });
  await assert.rejects(brief);
  assert.equal(cache.get('b').expires, now + 45_000);
  const long = () => cached(cache, 'l', async () => { throw new PublicError('limited', 429, { retryAfter: 3600 }); }, { now: clock });
  await assert.rejects(long);
  assert.equal(cache.get('l').expires, now + 300_000);

  let successes = 0;
  const ok = () => cached(cache, 's', async () => ++successes, { now: clock, ttlMs: 1000 });
  assert.equal(await ok(), 1);
  assert.equal(await ok(), 1);
  now += 1001;
  assert.equal(await ok(), 2);
});

test('position sizes round to three significant figures and reject non-numbers', () => {
  assert.equal(roundPositionUsd(5432.17), 5430);
  assert.equal(roundPositionUsd(5435), 5440);
  assert.equal(roundPositionUsd(123456), 123000);
  assert.equal(roundPositionUsd(100), 100);
  assert.equal(roundPositionUsd(99.96), 100);
  assert.equal(roundPositionUsd(9_999_999), 10_000_000);
  assert.equal(roundPositionUsd('abc'), NaN);
  assert.equal(roundPositionUsd(-5), NaN);
});

test('watches are capped per client IP and expire after seven idle days', () => {
  const store = openWatchStore(':memory:');
  try {
    const now = Date.UTC(2026, 11, 3);
    const ip = hashCredential('203.0.113.1');
    let created = 0;
    for (let i = 0; i < 12; i++) {
      if (store.create(hashCredential(`owner-${i}`), plan, now, ip)) created++;
    }
    assert.equal(created, 10);
    assert.ok(store.create(hashCredential('other'), plan, now, hashCredential('203.0.113.2')));

    const kept = store.create(hashCredential('keeper'), plan, now, hashCredential('203.0.113.3'));
    store.list(hashCredential('keeper'), mint, now + 6 * DAY);
    assert.equal(store.expireIdle(now + 7 * DAY + 1), 11);
    assert.equal(store.lookup(kept.key).id, kept.watch.id);
    assert.equal(store.list(hashCredential('owner-0'), mint, now + 7 * DAY + 1)[0].active, false);
    assert.equal(store.expireIdle(now + 13 * DAY + 2), 1);
    assert.equal(store.lookup(kept.key), null);
  } finally {
    store.close();
  }
});
