import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { PublicError } from '../lib/data.js';
import { buildExitPlan, capacityOf, planSummary, recommendedSliceUsd } from '../lib/exit-plan.js';
import { openWatchStore } from '../lib/watch-store.js';
import { HOUR, MARKETS } from '../public/markets.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');
const jup = MARKETS[0];
const now = Date.UTC(2026, 11, 4, 1, 41, 30);

// 28 days of hourly history: $20,000/h on the largest pool, $8,000/h on the second.
function marketFixture({ hours = 28 * 24, provider = 'CoinGecko API · Pro' } = {}) {
  const latestHourEnd = Math.floor(now / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: hours }, (_, index) => latestHourEnd - (hours - index) * HOUR);
  return {
    token: { ...jup, image: null, price: 0.24, decimals: 6 }, provider, capturedAt: new Date(now).toISOString(), latestHourEnd, timeline,
    hourlyMarks: timeline.map(() => ({ closeUsd: 0.24, pool: 'big' })),
    pools: [
      { address: 'big', dex: 'ZeroFi', volumes: timeline.map(() => 20_000), error: null },
      { address: 'small', dex: 'Meteora', volumes: timeline.map(() => 8_000), error: null },
    ],
  };
}

const bucketsAt = share => Array.from({ length: 24 }, (_, index) => ({
  hourStart: new Date(Math.floor(now / 3600_000) * 3600_000 - (23 - index) * 3600_000).toISOString(), buyUsd: 1000 * (1 - share), sellUsd: 1000 * share, trades: 40,
}));

function insightsFixture(overrides = {}) {
  return {
    capturedAt: new Date(now).toISOString(), provider: 'CoinGecko API · Pro', attribution: { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' },
    flow24h: { buyUsd: 12_000, sellUsd: 12_000, sellShare: 0.5, trades: 960, anomalousExcluded: 0, windowStart: new Date(now - 86_400_000).toISOString(), windowEnd: new Date(now).toISOString(),
      coverage: { requested: '24h', complete: true, tradesFetched: 960, pools: 2, note: null }, buckets: bucketsAt(0.5) },
    largeSells: [], topTraders: { scope: 'all-time', items: [], sellDominance: { top1: 0.28, top3: 0.6 } },
    holdersTrend: { days: 7, current: 100, start: 101, change: -1, changePct: -1, direction: 'flat', points: [] },
    impact: { lambdaPctPerKUsd: 0.01, r2: 0.04, sampleMinutes: 120, method: 'minute-regression-v1', capacityForBudgetUsd: null, curve: [], quoteGapPct: null },
    stampede: { level: 'calm', score: 0.1, currentHourSellShare: 0.5, baselineSellShare: 0.5, zScore: 0, largeSellCluster: { count: 0, windowMinutes: 60, threshold: 2 }, signals: [] },
    token: { gtScore: 90, holders: 100, mintAuthority: false, freezeAuthority: false, top10HolderPct: 30 },
    concentration: { largestPoolShare: 20 / 28, hhi: 0.59 },
    sellSideParticipationHint: null, warnings: [], reasons: {},
    ...overrides,
  };
}

const ladderCalls = [];
const deps = (overrides = {}) => ({
  loadMarket: async () => marketFixture(),
  loadInsights: async () => insightsFixture(),
  loadLadder: async (mint, size, options) => {
    ladderCalls.push([size, options]);
    return {
      mint, positionUsd: size, referenceSizeUsd: 100, source: 'Jupiter Swap V2',
      samples: [
        { sizeUsd: 100, quote: { outputUsdc: 99.9, receivedAt: new Date(now).toISOString(), units: 416.25, mark: 0.24 }, error: null, gapBps: null },
        { sizeUsd: size, quote: { outputUsdc: size * 0.996, receivedAt: new Date(now).toISOString(), units: size / 0.24, mark: 0.24 }, error: null, gapBps: 3.2 },
      ],
    };
  },
  loadProofRows: () => [{ positionUsd: 500, assessment: { outageP10Usd: 1000 }, quote: { outputUsdc: 498 } }],
  ...overrides,
});

test('capacity carries the 24-hour P10 pair plus the hourly P10 that sizes one slice', () => {
  const capacity = capacityOf(marketFixture(), 5000);
  assert.equal(capacity.horizonHours, 24);
  assert.equal(capacity.p10Usd, 28_000 * 24 * 0.05);
  assert.equal(capacity.p10OutageUsd, 8_000 * 24 * 0.05);
  assert.equal(capacity.hourlyP10Usd, 1400);
  assert.equal(capacity.hourlyP10OutageUsd, 400);
  assert.equal(capacity.nowUsd, 28_000 * 24 * 0.05);
  assert.equal(capacity.hourlyNowUsd, 1400);
  assert.equal(capacity.windowDays, 28);
  assert.equal(recommendedSliceUsd(5000, capacity), 400);
  assert.equal(recommendedSliceUsd(250, capacity), 250);
  assert.equal(recommendedSliceUsd(5000, {}), 500);
  assert.equal(recommendedSliceUsd(5000, { hourlyP10OutageUsd: 12 }), 100);
});

test('a position under the outage P10 fits, gets a slice ladder, derived models, high confidence and Blink links', async () => {
  ladderCalls.length = 0;
  const plan = await buildExitPlan(jup.mint, { sizeUsd: 5000, maxLossPct: 3, baseUrl: 'https://exit.example', now }, deps());
  assert.equal(plan.verdict, 'fits');
  assert.match(plan.verdictText, /\$5,000 exit fits the P10 24-hour capacity/);
  assert.equal(plan.provider, 'CoinGecko API · Pro');
  assert.deepEqual(plan.attribution, { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' });
  assert.deepEqual(plan.token, { symbol: 'JUP', name: 'Jupiter', image: null });
  assert.equal(plan.capacity.lossBudgetUsd, 150);
  assert.equal(plan.capacity.historyCoverage, undefined);
  assert.deepEqual(ladderCalls, [[384.62, { expanded: false }]]);
  assert.equal(plan.ladder.slices.length, 13);
  assert.equal(plan.ladder.recommendedSliceUsd, 384.62);
  assert.equal(plan.ladder.slices[0].outUsd, 383.08);
  assert.equal(plan.ladder.slices[0].priceImpactPct, 0.4004);
  assert.equal(plan.ladder.slices[0].gapBps, 3.2);
  assert.equal(plan.ladder.totalOutUsd, 4980.04);
  assert.equal(plan.ladder.avgImpactPct, 0.4004);
  assert.equal(plan.impact.capacityForBudgetUsd, 300_000);
  assert.equal(plan.impact.quoteGapPct, 0.3966);
  assert.equal(plan.timing.profile.length, 24);
  assert.equal(plan.stampede.level, 'calm');
  assert.equal(plan.exitScore.band, 'open');
  assert.equal(plan.exitScore.calibration.samples, 1);
  assert.equal(plan.exitScore.calibration.withinBandShare, 1);
  assert.deepEqual(plan.blockers, []);
  assert.equal(plan.confidence.level, 'high');
  assert.deepEqual(plan.confidence.reasons, ['28 days of hourly pool history', 'full 24h of trade flow', 'Jupiter quotes fresh', '2 pools tracked']);
  assert.equal(plan.actions.blink, `https://exit.example/actions/exit?mint=${jup.mint}&usd=384.62`);
  assert.equal(plan.actions.dialTo, `https://dial.to/?action=${encodeURIComponent(`solana-action:${plan.actions.blink}`)}`);
  assert.equal(plan.actions.watch, `https://exit.example/app/markets/${jup.mint}/watch`);
  assert.deepEqual(plan.reasons, {});
  assert.deepEqual(planSummary(plan), { verdict: 'fits', 'exitScore.band': 'open', 'stampede.level': 'calm', 'capacity.p10Usd': 33_600, blockers: 0 });
});

test('block warnings, thin capacity and missing sources turn into blocked or tight verdicts with lower confidence', async () => {
  const blocked = await buildExitPlan(jup.mint, { sizeUsd: 5000, now }, deps({
    loadInsights: async () => insightsFixture({ warnings: [{ code: 'mint_authority_active', severity: 'block', text: 'The mint authority is still active.' }] }),
  }));
  assert.equal(blocked.verdict, 'blocked');
  assert.match(blocked.verdictText, /^Blocked: The mint authority/);
  assert.equal(blocked.exitScore.band, 'shut');
  assert.equal(blocked.blockers.length, 1);
  assert.equal(blocked.maxLossPct, 3);

  const tight = await buildExitPlan(jup.mint, { sizeUsd: 20_000, now }, deps({
    loadInsights: async () => insightsFixture({ flow24h: null, impact: null, stampede: null, topTraders: null, holdersTrend: null, reasons: { flow24h: 'Feeds down.', impact: 'No feed.' } }),
    loadLadder: async () => { throw new PublicError('Jupiter is rate limited.', 429); },
  }));
  assert.equal(tight.verdict, 'tight');
  assert.match(tight.verdictText, /exceeds the \$9,600 P10 24-hour capacity once the largest pool is offline/);
  assert.equal(tight.ladder.slices[0].outUsd, null);
  assert.equal(tight.ladder.totalOutUsd, null);
  assert.equal(tight.impact, null);
  assert.equal(tight.confidence.level, 'low');
  assert.match(tight.confidence.reasons.join(' '), /trade flow unavailable/);
  assert.match(tight.confidence.reasons.join(' '), /Jupiter is rate limited/);
  assert.equal(tight.reasons.ladder, 'Jupiter is rate limited.');
  assert.equal(tight.reasons.flow24h, 'Feeds down.');
  assert.equal(tight.reasons.impact, 'No feed.');
  assert.match(tight.reasons.stampede, /unavailable/);
  assert.equal(tight.exitScore.contributions.find(item => item.factor === 'impact').points, 0);

  const beyond = await buildExitPlan(jup.mint, { sizeUsd: 50_000, now }, deps());
  assert.match(beyond.verdictText, /exceeds the P10 24-hour capacity of \$33,600 even with every pool online/);
  const short = await buildExitPlan(jup.mint, { sizeUsd: 5000, now }, deps({ loadMarket: async () => marketFixture({ hours: 5 * 24 }) }));
  assert.equal(short.timing, null);
  assert.match(short.reasons.timing, /observed days/);
  assert.equal(short.confidence.level, 'medium');
  await assert.rejects(buildExitPlan(jup.mint, { sizeUsd: 50, now }, deps()), /between \$100/);
  await assert.rejects(buildExitPlan(jup.mint, { sizeUsd: 5000, maxLossPct: 40, now }, deps()), /between 0\.5%/);
  await assert.rejects(buildExitPlan('nope', { sizeUsd: 5000, now }, deps()), /Solana token mint/);
});

test('GET and POST /api/exit-plan validate input, round the size and pass the public base URL', async () => {
  const calls = [];
  const app = createApp({
    watches: openWatchStore(':memory:'),
    loadExitPlan: async (mint, options) => {
      calls.push([mint, options.sizeUsd, options.maxLossPct, options.baseUrl]);
      return { mint, verdict: 'fits' };
    },
  });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const got = await fetch(`${base}/api/exit-plan?mint=${jup.mint}&size=5432.1`);
    assert.equal(got.status, 200);
    assert.equal((await got.json()).verdict, 'fits');
    const posted = await fetch(`${base}/api/exit-plan`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-proto': 'https', 'x-forwarded-host': 'exit.example' },
      body: JSON.stringify({ mint: jup.mint, sizeUsd: 5000, maxLossPct: 2 }),
    });
    assert.equal(posted.status, 200);
    assert.deepEqual(calls, [[jup.mint, 5430, 3, base], [jup.mint, 5000, 2, 'https://exit.example']]);
    assert.equal((await fetch(`${base}/api/exit-plan?mint=${jup.mint}&size=10`)).status, 400);
    assert.equal((await fetch(`${base}/api/exit-plan?mint=${jup.mint}&size=5000&maxLossPct=50`)).status, 400);
    const bad = await fetch(`${base}/api/exit-plan`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{nope' });
    assert.equal(bad.status, 400);
    assert.match((await bad.json()).error, /JSON/);
    assert.equal((await fetch(`${base}/api/exit-plan`, { method: 'PUT' })).status, 405);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
});

test('a stored market served as a snapshot gets no plan, so no verdict is issued or recorded on old data', async t => {
  const { setPlanRecorder } = await import('../lib/exit-plan.js');
  const recorded = [];
  setPlanRecorder(plan => recorded.push(plan));
  t.after(() => setPlanRecorder(null));
  await assert.rejects(
    buildExitPlan(jup.mint, { sizeUsd: 1000 }, deps({ loadMarket: async () => ({ ...marketFixture(), isSnapshot: true }) })),
    { status: 503, message: 'Live market data is unavailable, so no verdict is issued on the saved snapshot. Try again in a minute.' },
  );
  assert.equal(recorded.length, 0);
});

test('buildExitPlan clamps actions.blinkUsd to the market Blink cap so /actions/exit succeeds on thin markets', async () => {
  const { actionMetadata } = await import('../lib/actions.js');
  const thinMarket = () => {
    const base = marketFixture();
    return {
      ...base,
      pools: [
        { address: 'big', dex: 'Orca', volumes: base.timeline.map(() => 200), error: null },
        { address: 'small', dex: 'Meteora', volumes: base.timeline.map(() => 100), error: null },
      ],
    };
  };
  const plan = await buildExitPlan(jup.mint, { sizeUsd: 50_000, baseUrl: 'https://exit.example', now }, deps({ loadMarket: async () => thinMarket() }));
  assert.equal(plan.ladder.recommendedSliceUsd, 2500);
  assert.equal(plan.actions.blinkCapUsd, 400);
  assert.equal(plan.actions.blinkUsd, 400);
  assert.equal(plan.actions.blink, `https://exit.example/actions/exit?mint=${jup.mint}&usd=400`);
  const meta = await actionMetadata(jup.mint, String(plan.actions.blinkUsd), {
    baseUrl: 'https://exit.example',
    loadMarket: async () => thinMarket(),
    loadInsights: async () => insightsFixture(),
  });
  assert.equal(meta.label, 'Sell $400');
});

test('buildExitPlan calculates lump-sum vs split slippage cost and savings when loadQuote is provided', async () => {
  const plan = await buildExitPlan(
    jup.mint,
    { sizeUsd: 50_000, baseUrl: 'https://exit.example', now },
    deps({
      loadQuote: async (_mint, size) => ({
        outputUsdc: size * 0.96, // 4% lump-sum impact vs 0.4% split impact
        receivedAt: new Date(now).toISOString(),
      }),
    }),
  );
  assert.equal(plan.ladder.splitCostUsd, 200);
  assert.equal(plan.ladder.lumpSumCostUsd, 2000);
  assert.equal(plan.ladder.lumpSumImpactPct, 4);
  assert.equal(plan.ladder.savingsUsd, 1800);
});
