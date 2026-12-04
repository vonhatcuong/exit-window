import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  calibrateFromProof, exitScore, expectedImpactPct, impactLambda, minuteSeries, stampedeDetector, timingProfile, upperImpactPct,
} from '../lib/exit-model.js';
import { HOUR } from '../public/markets.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const MINUTE = 60_000;

function syntheticMinutes({ lambda, minutes = 200, pool = 'pool' }) {
  let close = 1;
  const series = [];
  for (let index = 0; index < minutes; index++) {
    const sellUsd = 500 + (index * 7919) % 4000;
    const buyUsd = index % 4 === 0 ? sellUsd + 100 : 100;
    const netSell = sellUsd - buyUsd;
    if (netSell > 0) close *= Math.exp(-lambda / 100 * netSell / 1000);
    series.push({ pool, minute: index * MINUTE, sellUsd, buyUsd, closeUsd: close });
  }
  return series;
}

test('impact lambda recovers a known coefficient, guards small samples and flat markets', () => {
  const { value, reason } = impactLambda(syntheticMinutes({ lambda: 0.05 }), { maxLossPct: 3 });
  assert.equal(reason, null);
  assert.ok(Math.abs(value.lambdaPctPerKUsd - 0.05) < 0.001, `lambda ${value.lambdaPctPerKUsd}`);
  assert.ok(value.r2 > 0.99);
  assert.equal(value.method, 'minute-regression-v1');
  assert.equal(value.sampleMinutes, 150);
  assert.ok(value.lambdaUpperPctPerKUsd >= value.lambdaPctPerKUsd);
  assert.equal(value.fit, 'strong');
  assert.equal(value.maxObservedNetSellUsd, 4381);
  assert.ok(Math.abs(value.capacityForBudgetUsd - 3 / value.lambdaUpperPctPerKUsd * 1000) < 2);
  assert.ok(value.capacityForBudgetUsd <= Math.round(3 / value.lambdaPctPerKUsd * 1000));
  assert.ok(value.curve.every(point => point.upperImpactPct >= point.expectedImpactPct));
  assert.deepEqual(value.curve.map(point => point.sellUsd), [1000, 5000, 25_000]);
  assert.ok(Math.abs(value.curve[1].expectedImpactPct - 0.25) < 0.01);
  assert.equal(value.quoteGapPct, null);
  assert.equal(expectedImpactPct(value, 10_000), Number((value.lambdaPctPerKUsd * 10).toFixed(4)));

  const small = impactLambda(syntheticMinutes({ lambda: 0.05, minutes: 40 }));
  assert.equal(small.value, null);
  assert.match(small.reason, /60 net-selling minutes/);
  const flat = impactLambda(syntheticMinutes({ lambda: 0.05 }).map(entry => ({ ...entry, closeUsd: 1 })));
  assert.equal(flat.value, null);
  assert.match(flat.reason, /did not grow/);
  assert.equal(impactLambda([]).value, null);
  assert.equal(expectedImpactPct(null, 5000), null);
});

test('a noisy fit keeps the point estimate but widens the bound that sizing and the score use', () => {
  const clean = impactLambda(syntheticMinutes({ lambda: 0.05 }), { maxLossPct: 3 }).value;
  // Deterministic noise three times the size of the signal on every second minute.
  let close = 1;
  const noisy = impactLambda(syntheticMinutes({ lambda: 0.05 }).map((entry, index) => {
    close *= Math.exp((index % 2 ? 1 : -1) * 0.004 * ((index * 31) % 7) - 0.0005 * Math.max(0, entry.sellUsd - entry.buyUsd) / 1000);
    return { ...entry, closeUsd: close };
  }), { maxLossPct: 3 }).value;
  assert.equal(noisy.fit, 'weak');
  assert.ok(noisy.r2 < 0.1);
  assert.ok(noisy.lambdaUpperPctPerKUsd / noisy.lambdaPctPerKUsd > clean.lambdaUpperPctPerKUsd / clean.lambdaPctPerKUsd);
  assert.ok(Math.abs(noisy.capacityForBudgetUsd - 3 / noisy.lambdaUpperPctPerKUsd * 1000) < 2);
  assert.ok(Math.abs(upperImpactPct(noisy, 10_000) - noisy.lambdaUpperPctPerKUsd * 10) < 0.001);
  assert.equal(upperImpactPct({ lambdaPctPerKUsd: 0.01 }, 5000), 0.05);
  assert.equal(upperImpactPct(null, 5000), null);
});

test('minute series pools recorded trades by pool and minute and the regression runs on real JUP flow', () => {
  const trades = Object.values(fixture('jup-trades-range').pools).flatMap(pages => pages.flatMap(page => page.data.map(row => row.attributes)));
  const minutes = minuteSeries(trades, JUP);
  assert.ok(minutes.length > 200);
  assert.ok(minutes.every(entry => entry.closeUsd > 0 && entry.sellUsd >= 0 && entry.buyUsd >= 0 && entry.minute % MINUTE === 0));
  const sample = minutes.find(entry => entry.pool === 'HfgjZDmexhFVD28Vkb1NbQwWeXP3uDcVTLPjSGHmRHhL' && entry.sellUsd > 0 && entry.buyUsd > 0);
  assert.ok(sample);
  const { value } = impactLambda(minutes, { maxLossPct: 3 });
  assert.ok(value.lambdaPctPerKUsd > 0 && value.lambdaPctPerKUsd < 1);
  assert.ok(value.sampleMinutes >= 60);
  assert.deepEqual(impactLambda(minutes), impactLambda(minutes));
  assert.equal(minuteSeries([{ ...trades[0], is_anomalous: true }], JUP).length, 0);
});

function marketFixture(volumeAt) {
  const latestHourEnd = Math.floor(Date.UTC(2026, 11, 4, 1) / 1000);
  const timeline = Array.from({ length: 28 * 24 }, (_, index) => latestHourEnd - (28 * 24 - index) * HOUR);
  return {
    timeline,
    pools: [{ address: 'a', dex: 'Orca', volumes: timeline.map(time => volumeAt(new Date(time * 1000).getUTCHours(), time)) }],
  };
}

test('timing profile ranks UTC hours, finds contiguous best windows and the next start', () => {
  const quiet = new Set([3, 4, 5]);
  const market = marketFixture(hour => quiet.has(hour) ? 1000 : hour >= 13 && hour < 17 ? 50_000 : 10_000);
  const now = Date.UTC(2026, 11, 4, 1, 10);
  const { value, reason } = timingProfile(market, { share: 0.05, now });
  assert.equal(reason, null);
  assert.equal(value.profile.length, 24);
  assert.equal(value.profile[14].p10CapacityUsd, 2500);
  assert.equal(value.profile[14].medianCapacityUsd, 2500);
  assert.equal(value.profile[4].p10CapacityUsd, 50);
  assert.deepEqual(value.worstHours, [3, 4, 5]);
  assert.deepEqual(value.bestWindows, [{ startUtc: 13, endUtc: 17, p10CapacityUsd: 2500 }, { startUtc: 6, endUtc: 3, p10CapacityUsd: 500 }]);
  assert.equal(value.nextBestStart, '2026-12-04T13:00:00.000Z');
  assert.match(value.basis, /28d hourly/);

  const inside = timingProfile(market, { share: 0.05, now: Date.UTC(2026, 11, 4, 14, 30) }).value;
  assert.equal(inside.nextBestStart, '2026-12-04T14:00:00.000Z');
  const wrapped = timingProfile(marketFixture(hour => hour >= 22 || hour < 2 ? 50_000 : 10_000), { share: 0.05, now }).value;
  assert.deepEqual(wrapped.bestWindows[0], { startUtc: 22, endUtc: 2, p10CapacityUsd: 2500 });
  assert.equal(wrapped.nextBestStart, '2026-12-04T01:00:00.000Z');

  const sparse = marketFixture((hour, time) => time < Date.UTC(2026, 11, 1) / 1000 ? null : 10_000);
  assert.equal(timingProfile(sparse, { share: 0.05, now }).value, null);
  assert.match(timingProfile(sparse, { share: 0.05, now }).reason, /observed days/);
});

function buckets(now, { currentSellShare = 0.5, baselineShare = 0.5 } = {}) {
  const hourStart = Math.floor(now / 3600_000) * 3600_000;
  return Array.from({ length: 24 }, (_, index) => {
    const start = hourStart - (23 - index) * 3600_000;
    const share = index === 23 ? currentSellShare : baselineShare + (index % 2 ? 0.03 : -0.03);
    return { hourStart: new Date(start).toISOString(), buyUsd: 10_000 * (1 - share), sellUsd: 10_000 * share, trades: 100 };
  });
}

test('stampede detector scores sell-share spikes, large-sell clusters, top-trader sells and holder declines', () => {
  const now = Date.UTC(2026, 11, 4, 1, 30);
  const calm = stampedeDetector({ buckets: buckets(now), largeSells: [], topTraders: null, holdersTrend: null, now });
  assert.equal(calm.reason, null);
  assert.equal(calm.value.level, 'calm');
  assert.ok(Math.abs(calm.value.zScore) < 0.5);
  assert.equal(calm.value.largeSellCluster.count, 0);
  assert.deepEqual(calm.value.signals.map(signal => [signal.code, signal.active]),
    [['TOP_TRADER_SELLING', false], ['HOLDERS_FALLING', false], ['SELL_SHARE_SPIKE', false]]);

  const at = new Date(now - 10 * MINUTE).toISOString();
  const hot = stampedeDetector({
    buckets: buckets(now, { currentSellShare: 0.9 }),
    largeSells: [{ usd: 5000, at, trader: 'whale' }, { usd: 4000, at, trader: 'other' }, { usd: 3000, at: new Date(now - 3 * 3600_000).toISOString(), trader: 'x' }],
    topTraders: { items: [{ address: 'whale' }] },
    holdersTrend: { days: 7, changePct: -8 },
    now,
  }).value;
  assert.equal(hot.level, 'stampede');
  assert.ok(hot.score >= 0.6 && hot.score <= 1);
  assert.ok(hot.zScore > 2);
  assert.equal(hot.currentHourSellShare, 0.9);
  assert.equal(hot.largeSellCluster.count, 2);
  assert.ok(hot.signals.every(signal => signal.active));

  const elevated = stampedeDetector({ buckets: buckets(now, { currentSellShare: 0.9 }), largeSells: [], topTraders: null, holdersTrend: null, now }).value;
  assert.equal(elevated.level, 'elevated');
  const thin = stampedeDetector({ buckets: buckets(now).map(bucket => ({ ...bucket, trades: 2 })), largeSells: [], now });
  assert.equal(thin.value, null);
  assert.match(thin.reason, /flow buckets/);
  assert.equal(stampedeDetector({ buckets: null }).value, null);
});

test('stampede detector follows the covered window with finer buckets and judges a cluster against the day', () => {
  const now = Date.UTC(2026, 11, 4, 1, 52);
  const quarter = 15 * MINUTE;
  const first = Math.floor(now / quarter) * quarter - 7 * quarter;
  const fine = Array.from({ length: 8 }, (_, index) => {
    const share = index === 7 ? 0.85 : 0.5 + (index % 2 ? 0.02 : -0.02);
    return { start: new Date(first + index * quarter).toISOString(), buyUsd: 4000 * (1 - share), sellUsd: 4000 * share, trades: 40 };
  });
  const spike = stampedeDetector({ buckets: fine, bucketMinutes: 15, largeSells: [], topTraders: null, holdersTrend: null, now }).value;
  assert.equal(spike.bucketMinutes, 15);
  assert.equal(spike.baselineBuckets, 7);
  assert.equal(spike.currentHourSellShare, 0.85);
  assert.ok(spike.zScore > 2);
  assert.match(spike.signals[2].text, /latest 15 minutes .* over 7 buckets/);

  const recent = [10, 20, 30].map(minutes => ({ usd: 3000, at: new Date(now - minutes * MINUTE).toISOString(), trader: 'a' }));
  const quiet = stampedeDetector({ buckets: fine, bucketMinutes: 15, largeSells: recent, now }).value;
  assert.deepEqual(quiet.largeSellCluster, { count: 3, windowMinutes: 60, threshold: 2, baselineMedian: 0, baselineHours: 23 });
  // The same three sells in a market that prints four large sells every hour are ordinary.
  const busyDay = Array.from({ length: 23 * 4 }, (_, index) => ({ usd: 3000, at: new Date(now - 3600_000 - (index + 0.5) * 15 * MINUTE).toISOString(), trader: 'b' }));
  const busy = stampedeDetector({ buckets: fine, bucketMinutes: 15, largeSells: [...recent, ...busyDay], now }).value;
  assert.deepEqual(busy.largeSellCluster, { count: 3, windowMinutes: 60, threshold: 4, baselineMedian: 4, baselineHours: 23 });
  assert.ok(busy.score < quiet.score);
  // A list that only reaches two hours back has no baseline: the count is reported and left out of the score.
  const short = stampedeDetector({ buckets: fine, bucketMinutes: 15, largeSells: recent, largeSellsSince: now - 2 * 3600_000, now }).value;
  assert.deepEqual(short.largeSellCluster, { count: 3, windowMinutes: 60, threshold: null, baselineMedian: null, baselineHours: 1 });
  assert.equal(short.score, stampedeDetector({ buckets: fine, bucketMinutes: 15, largeSells: [], now }).value.score);
});

test('exit score uses fixed weights, zero points with reasons for missing inputs, and caps blocked markets', () => {
  const full = exitScore({
    sizeUsd: 5000, maxLossPct: 3, p10Usd: 61_000,
    impact: { lambdaPctPerKUsd: 0.012 }, sellDominance: { top1: 0.41, top3: 0.68 },
    holdersTrend: { days: 7, changePct: -0.8, direction: 'flat' }, concentration: { largestPoolShare: 0.69 },
    stampede: { level: 'calm', score: 0.12 }, calibration: { source: 'Live Proof', samples: 0, withinBandShare: null, note: 'n' },
  });
  assert.deepEqual(full.reasons, {});
  const points = Object.fromEntries(full.value.contributions.map(item => [item.factor, item.points]));
  assert.deepEqual(full.value.contributions.map(item => item.max), [35, 20, 15, 10, 10, 10]);
  assert.deepEqual(points, { size_vs_p10: 32, impact: 20, dominance: 10, holders: 10, concentration: 6, stampede: 9 });
  assert.equal(full.value.value, 87);
  assert.equal(full.value.band, 'open');
  assert.equal(full.value.calibration.source, 'Live Proof');
  assert.ok(full.value.contributions.every(item => item.text.endsWith('.')));

  const partial = exitScore({ sizeUsd: 5000, maxLossPct: 3, p10Usd: 4000, impact: null, sellDominance: null, holdersTrend: null, concentration: null, stampede: null });
  assert.equal(partial.value.value, 0);
  assert.equal(partial.value.band, 'shut');
  assert.deepEqual(Object.keys(partial.reasons).sort(), ['concentration', 'dominance', 'holders', 'impact', 'stampede']);
  assert.equal(partial.value.contributions[0].points, 0);

  const blocked = exitScore({ ...{ sizeUsd: 500, maxLossPct: 3, p10Usd: 61_000, impact: { lambdaPctPerKUsd: 0.012 }, sellDominance: { top1: 0.1 }, holdersTrend: { changePct: 1, direction: 'flat', days: 7 }, concentration: { largestPoolShare: 0.3 }, stampede: { level: 'calm', score: 0 } }, blocked: true });
  assert.equal(blocked.value.value, 24);
  assert.equal(blocked.value.band, 'shut');
  assert.equal(exitScore({ sizeUsd: 1000, maxLossPct: 3, p10Usd: 4000 }).value.band, 'closing');
});

test('calibration counts Live Proof purchases that fit under the outage P10 and sold back within 1%', () => {
  const rows = [
    { positionUsd: 1000, assessment: { outageP10Usd: 5000 }, quote: { outputUsdc: 995 } },
    { positionUsd: 1000, assessment: { outageP10Usd: 5000 }, quote: { outputUsdc: 980 } },
    { positionUsd: 9000, assessment: { outageP10Usd: 5000 }, quote: { outputUsdc: 8000 } },
    { positionUsd: 1000, assessment: null, quote: null },
  ];
  assert.deepEqual(calibrateFromProof(rows), {
    source: 'Live Proof', samples: 2, withinBandShare: 0.5,
    note: 'Share of real purchases that fit under the outage P10 and whose immediate Jupiter sell-back quote stayed within 1% of their mark.',
  });
  assert.equal(calibrateFromProof([]).withinBandShare, null);
  assert.equal(calibrateFromProof(undefined).samples, 0);
});
