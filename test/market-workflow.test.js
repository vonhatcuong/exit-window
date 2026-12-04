import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { getQuoteLadder } from '../lib/ladder.js';
import { evaluateWatch, watchTransitions } from '../lib/watch-rules.js';
import { openWatchStore } from '../lib/watch-store.js';
import { HOUR, MARKETS, marketMint, marketPath, marketRoute, movedPath } from '../public/markets.js';

const jup = MARKETS[0];
const plan = { mint: jup.mint, positionUsd: 5000, horizonHours: 1, participationPct: 5, maxGapBps: 100 };
const checkedAt = new Date().toISOString();

test('market links round-trip the case-sensitive mint', () => {
  assert.equal(marketMint(marketPath(jup.mint)), jup.mint);
  assert.equal(marketMint('/app/markets/../server.js'), null);
  assert.deepEqual(marketRoute(marketPath(jup.mint, 'flow')), { mint: jup.mint, feature: 'flow' });
  assert.equal(marketRoute(`/app/markets/${jup.mint}/overview`), null, 'the overview has one URL');
  assert.equal(movedPath(`/markets/${jup.mint}`), marketPath(jup.mint));
});

test('quote ladder compares unit output, keeps failed quotes and never invents a reference', async () => {
  const quote = async (_, size) => {
    if (size === 50_000) throw new Error('unavailable');
    return { outputUsdc: size < 5000 ? size : size * 0.98, units: size, receivedAt: checkedAt };
  };
  const ladder = await getQuoteLadder(jup.mint, 5000, { quote });
  assert.deepEqual(ladder.samples.map(item => item.sizeUsd), [500, 5000, 50_000]);
  assert.equal(ladder.referenceSizeUsd, 500);
  assert.ok(Math.abs(ladder.samples[1].gapBps - 200) < 1e-8);
  assert.equal(ladder.samples[2].quote, null);
  assert.equal(ladder.samples[2].gapBps, null);
  const minimum = await getQuoteLadder(jup.mint, 100, { quote });
  assert.equal(minimum.referenceSizeUsd, null);
  assert.ok(minimum.samples.every(item => item.gapBps === null));
  const skewed = await getQuoteLadder(jup.mint, 5000, {
    quote: async (_, size) => ({ units: size, outputUsdc: size, receivedAt: size < 5000 ? checkedAt : new Date(Date.now() + 60000).toISOString() }),
  });
  assert.equal(skewed.samples[1].gapBps, null);
});

test('watch rules evaluate historical outage capacity and live quote tolerance independently', async () => {
  const latestHourEnd = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: 120 }, (_, index) => latestHourEnd - (120 - index) * HOUR);
  const market = {
    token: jup, timeline, latestHourEnd, capturedAt: checkedAt, provider: 'fixture',
    pools: [
      { address: 'dominant', dex: 'Example pool', volumes: timeline.map(() => 100_000) },
      { address: 'smaller', dex: 'Second pool', volumes: timeline.map(() => 2000) },
    ],
  };
  const result = await evaluateWatch(plan, {
    loadMarket: async () => market,
    loadLadder: async () => ({
      referenceSizeUsd: 500,
      samples: [
        { sizeUsd: 500, quote: { receivedAt: checkedAt } },
        { sizeUsd: 5000, gapBps: 150, quote: { outputUsdc: 4925, receivedAt: checkedAt } },
      ],
    }),
  });
  assert.equal(result.status, 'alert');
  assert.equal(result.capacity.p10Usd, 100);
  assert.equal(result.capacity.status, 'breached');
  assert.equal(result.quote.status, 'breached');
  assert.equal(result.quote.referenceQuoteAt, checkedAt);

  const stale = await evaluateWatch({ ...plan, maxGapBps: null }, {
    loadMarket: async () => ({ ...market, isSnapshot: true }),
    loadLadder: () => assert.fail('Capacity-only watches should skip quotes.'),
  });
  assert.equal(stale.status, 'data_unavailable');
  assert.equal(stale.capacity.status, 'unknown');
  assert.equal(stale.quote.status, 'disabled');
});

test('watch state suppresses duplicates through data gaps and records recovery', () => {
  const breach = { checkedAt, capacity: { status: 'breached' }, quote: { status: 'unknown' } };
  const first = watchTransitions({}, breach);
  assert.equal(first.events[0].type, 'breached');
  const gap = watchTransitions(first.known, { ...breach, capacity: { status: 'unknown' } });
  assert.deepEqual(gap.events, []);
  assert.deepEqual(watchTransitions(gap.known, breach).events, []);
  const recovery = watchTransitions(gap.known, { ...breach, capacity: { status: 'ok' } });
  assert.equal(recovery.events[0].type, 'recovered');
});

test('watch history survives reopening the database and access keys are scoped and revocable', t => {
  const dir = mkdtempSync(join(tmpdir(), 'exit-watch-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, 'watch.sqlite');
  const start = Date.now();
  const store = openWatchStore(path);
  const { watch, key } = store.create('first-owner', plan, start);
  assert.equal(store.list('other-owner', jup.mint).length, 0);
  assert.equal(store.rotate('other-owner', watch.id), null);
  const claim = store.claim(start, 300_000);
  assert.equal(claim.id, watch.id);
  assert.equal(store.claim(start, 300_000), null);
  store.record(claim, {
    checkedAt, status: 'alert', capacity: { status: 'breached' }, quote: { status: 'unknown' },
  });
  store.close();
  const reopened = openWatchStore(path);
  try {
    assert.equal(reopened.lookup(key).events[0].type, 'breached');
    const rotated = reopened.rotate('first-owner', watch.id);
    assert.equal(reopened.lookup(key), null);
    assert.equal(reopened.lookup(rotated.key).id, watch.id);
    assert.equal(reopened.stop('first-owner', watch.id).active, false);
    assert.equal(reopened.lookup(rotated.key), null);
    assert.equal(reopened.list('first-owner', jup.mint)[0].events.length, 1);
  } finally {
    reopened.close();
  }
});
