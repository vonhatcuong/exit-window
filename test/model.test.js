import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyze, combinePools, percentile, rollingCapacity } from '../public/model.js';
import { HOUR } from '../public/markets.js';

const timeline = Array.from({ length: 100 }, (_, index) => index * HOUR);
const pool = (address, volume) => ({ address, volumes: timeline.map(() => volume) });

test('nearest-rank P10 retains observed volume, including explicit zeros', () => {
  assert.equal(percentile([10, 2, 0, 5, 7, 9, 4, 11, 1, 8], 0.1), 0);
  assert.equal(percentile([], 0.1), null);
});

test('gaps remain unknown and invalidate only the rolling windows that touch them', () => {
  const times = [0, HOUR, 2 * HOUR, 3 * HOUR, 4 * HOUR];
  const hourly = combinePools([
    { volumes: [20, null, 0, 80, 70] },
    { volumes: [10, 25, 0, 90, 60] },
  ], times);
  assert.deepEqual(hourly.map(hour => hour.volume), [30, null, 0, 170, 130]);
  assert.deepEqual(rollingCapacity(hourly, 2, 0.1).map(window => window.value), [null, null, null, 17, 30]);
  assert.equal(rollingCapacity(hourly, 2, 0.1).at(-1).end, 5 * HOUR);
});

test('position fits later when the leading pool is removed', () => {
  const size = 50;
  const largest = pool('large', 80);
  const smaller = pool('small', 20);
  const market = { timeline, pools: [largest, smaller] };
  const baseline = analyze(market, { size, share: 0.1, removeTop: false });
  const outage = analyze(market, { size, share: 0.1, removeTop: true });
  assert.equal(baseline.top, largest);
  assert.equal(baseline.topShare, 0.8);
  assert.equal(baseline.firstFit.hours, 6);
  assert.equal(baseline.firstFit.p10, 60);
  assert.equal(outage.firstFit, null);
  assert.equal(outage.horizons.find(item => item.hours === 24).p10, 48);
});

test('a one-pool outage has zero capacity, while unknown history is withheld', () => {
  const outage = analyze({ timeline, pools: [pool('only', 400)] }, { size: 100, share: 0.1, removeTop: true });
  assert.equal(outage.horizons.find(item => item.hours === 24).p10, 0);
  assert.equal(outage.firstFit, null);
  const unknown = analyze({ timeline, pools: [pool('missing', null)] }, { size: 100, share: 0.1, removeTop: false });
  assert.equal(unknown.horizons[0].p10, null);
  assert.equal(unknown.top, null);
});

test('a market with more than 20% missing windows withholds P10', () => {
  const incomplete = pool('incomplete', 100);
  incomplete.volumes.fill(null, 10, 40);
  const result = analyze({ timeline, pools: [incomplete] }, { size: 100, share: 0.1, removeTop: false });
  assert.equal(result.horizons[0].coverage, 0.7);
  assert.equal(result.horizons[0].p10, null);
});
