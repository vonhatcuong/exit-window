import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOUR } from '../public/markets.js';
import { sizeExit } from '../public/sizing.js';

const now = Date.UTC(2026, 11, 3, 4, 10);
const latestHourEnd = Math.floor(now / 1000 / HOUR) * HOUR;
const input = { positionUsd: 50, share: 0.05, hours: 6, lossBudgetUsd: 0.3, costBps: 100 };

function fixture(close = () => 1, volume = [800, 200]) {
  const timeline = Array.from({ length: 120 }, (_, index) => latestHourEnd - (120 - index) * HOUR);
  return {
    provider: 'Test fixture',
    capturedAt: new Date(now).toISOString(),
    latestHourEnd,
    timeline,
    hourlyMarks: timeline.map((_, index) => ({ closeUsd: close(index), pool: 'first' })),
    pools: volume.map((amount, index) => ({
      address: index === 0 ? 'first' : 'second',
      dex: 'Test pool',
      volumes: timeline.map(() => amount),
    })),
  };
}

function size(market, assumptions = input) {
  return sizeExit(market, assumptions, undefined, now);
}

test('replay takes the tighter of hourly liquidity and the loss budget', () => {
  const market = fixture();
  const capped = size(market);
  assert.equal(capped.status, 'ready');
  assert.equal(capped.possibleWindows, 114);
  assert.equal(capped.samples, 114);
  assert.equal(capped.baseline.p10VolumeOnlyUsd, 300);
  assert.equal(capped.outage.p10VolumeOnlyUsd, 60);
  assert.equal(capped.baseline.p10SizeUsd, 30);
  assert.ok(Math.abs(capped.outage.p10SizeUsd - 30) < 1e-10);
  assert.equal(capped.outage.passingWindows, 0);
  const roomy = size(market, { ...input, lossBudgetUsd: 100 });
  assert.equal(roomy.baseline.p10SizeUsd, 300);
  assert.equal(roomy.outage.p10SizeUsd, 60);
  assert.equal(roomy.outage.passingWindows, 114);
});

test('replay prices the initial size at the previous completed close and charges a later fall', () => {
  const market = fixture(index => index % 2 === 0 ? 100 : 80, [2000, 1000]);
  const result = size(market, { positionUsd: 100, share: 0.1, hours: 1, lossBudgetUsd: 10, costBps: 0 });
  assert.equal(result.status, 'ready');
  assert.equal(result.outage.p10SizeUsd, 50);
  assert.equal(result.replay.referenceEntryUsd, 100);
  assert.equal(result.replay.rows[0].markUsd, 80);
  assert.equal(result.replay.filledShare, 1);
  assert.equal(result.replay.adverseCostUsd, 20);
  assert.equal(result.replay.modelProceedsUsd, 80);
  assert.equal(result.replay.firstBudgetBreach, result.replay.end);
});

test('positive price moves later in a window leave earlier adverse cost in the budget', () => {
  const market = fixture(index => [100, 80, 115, 115, 115, 115, 115][index % 7], [2000, 1000]);
  const result = size(market, { positionUsd: 200, share: 0.1, hours: 6, lossBudgetUsd: 10, costBps: 0 });
  assert.equal(result.status, 'ready');
  assert.ok(result.replay.rows.some(row => row.markUsd > result.replay.referenceEntryUsd));
  assert.ok(result.replay.rows[0].adverseCostUsd > 10);
  assert.equal(result.replay.adverseCostUsd, result.replay.rows[0].adverseCostUsd);
});

test('old snapshots without marks and partial trading histories withhold sizing', () => {
  const market = fixture();
  assert.equal(size({ ...market, isSnapshot: true }).status, 'refresh_data');
  assert.equal(size({ ...market, hourlyMarks: undefined }).status, 'insufficient_data');
  market.hourlyMarks.fill(null, 20, 58);
  const partial = size(market);
  assert.equal(partial.status, 'insufficient_data');
  assert.equal(partial.outage, null);
  assert.ok(partial.coverage < 0.8);
});

test('removing the only trading pool leaves zero sizing capacity', () => {
  const market = fixture(undefined, [800]);
  const result = size(market);
  assert.equal(result.status, 'ready');
  assert.equal(result.outage.p10SizeUsd, 0);
  assert.equal(result.replay.filledShare, 0);
  assert.equal(result.replay.adverseCostUsd, 0);
  assert.ok(result.baseline.p10SizeUsd > 0);
});
