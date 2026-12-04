import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bandFor, blinkView, capacityView, dialToUrl, exitPlanView, exitScoreView, flowBucketsView, holdersView,
  impactCurveView, ladderView, stampedeView, timingView, topTradersView, verdictView,
} from '../public/exit-plan-view.js';
import { insightsView } from '../public/insights.js';
import { exitPlanBlocked, exitPlanJup, insightsV2Jup, insightsV2Thin } from '../public/dev-fixtures.js';

const NOW = Date.parse('2026-12-04T00:50:00.000Z');

test('exit plan view maps the fits fixture into every story section', () => {
  const view = exitPlanView(exitPlanJup, { origin: 'https://ahaform.tech', now: NOW });
  assert.equal(view.verdict.label, 'Fits');
  assert.equal(view.verdict.tone, 'good');
  assert.equal(view.verdict.confidence.level, 'high');
  assert.equal(view.score.value, 78);
  assert.equal(view.score.band, 'open');
  assert.equal(view.score.contributions.length, 6);
  assert.equal(view.score.contributions.reduce((sum, item) => sum + item.points, 0), 78);
  assert.match(view.score.calibration.text, /^91% of 212 Live Proof samples/);
  assert.deepEqual(view.capacity.bars.map(bar => bar.usd), [184_000, 61_000, 23_000]);
  assert.deepEqual(view.capacity.bars.map(bar => bar.fits), [true, true, true]);
  assert.ok(Math.abs(view.capacity.sizeVsP10 - 5000 / 61_000) < 1e-12);
  assert.equal(view.timing.bestWindows[0].label, '13:00–18:00 UTC');
  assert.equal(view.timing.nextBestText, 'in 12h 10m · Dec 4, 13:00 UTC');
  assert.deepEqual(view.timing.worstHours, [3, 4, 5]);
  assert.equal(view.timing.bars.filter(bar => bar.best).length, 5 + 4 + 3);
  assert.equal(view.stampede.label, 'Calm');
  assert.equal(view.stampede.activeSignals, 0);
  assert.equal(view.ladder.slices.length, 4);
  assert.ok(Math.abs(view.ladder.slices[0].modelledPct - 0.015) < 1e-12);
  assert.equal(view.blink.enabled, true);
  assert.equal(view.blink.url, exitPlanJup.actions.dialTo);
  assert.equal(view.attribution.text, 'Data by CoinGecko');
});

test('blocked fixture: timing carries the backend reason, blink is disabled, band is shut', () => {
  const view = exitPlanView(exitPlanBlocked, { origin: 'https://ahaform.tech', now: NOW });
  assert.equal(view.verdict.tone, 'block');
  assert.equal(view.verdict.blockers, 1);
  assert.equal(view.timing.ok, false);
  assert.match(view.timing.reason, /6 days/);
  assert.equal(view.score.band, 'shut');
  assert.equal(view.blink.enabled, false);
  assert.match(view.blink.reason, /blocker/);
  assert.equal(view.stampede.level, 'elevated');
  assert.equal(view.stampede.activeSignals, 2);
  assert.equal(view.stampede.cluster.over, true);
  assert.equal(view.impact.budget.pct, 3, 'a 3% budget fits under a 4.1% curve');
  assert.equal(view.impact.budgetOffChart, null);
});

test('impact curve places the Jupiter quote and the size on log axes and reports the gap', () => {
  const view = impactCurveView(exitPlanJup.impact, { sizeUsd: 5000, maxLossPct: 3, quoted: { sizeUsd: 1250, impactPct: 0.08 }, lossBudgetUsd: 150 });
  assert.equal(view.ok, true);
  assert.equal(view.points.length, 8);
  assert.ok(view.points.every((point, index) => index === 0 || point.x > view.points[index - 1].x));
  assert.ok(view.quoted.x > view.points[1].x && view.quoted.x < view.points[2].x, 'quote at $1,250 sits between the $1k and $2.5k points');
  assert.ok(view.size.x > view.quoted.x);
  assert.ok(Math.abs(view.size.impactPct - 0.06) < 1e-12);
  assert.match(view.quoteGapText, /Gap \+0\.07 pts/);
  assert.equal(view.budget, null, '3% budget sits above a 1.38% axis');
  assert.match(view.budgetOffChart, /3\.0% loss budget/);
  assert.equal(impactCurveView(null, {}, { impact: 'no minutes' }).reason, 'no minutes');
  assert.equal(impactCurveView({ curve: [{ sellUsd: 1 }] }).ok, false);
});

test('score view tolerates missing contributions and derives the band from the value', () => {
  assert.equal(bandFor(70), 'open');
  assert.equal(bandFor(69.9), 'narrow');
  assert.equal(bandFor(44), 'closing');
  assert.equal(bandFor(0), 'shut');
  const view = exitScoreView({ value: 52, contributions: [{ factor: 'impact', points: 0, max: 20, text: '' }, { factor: 'bad', points: 'x', max: 1 }] }, { impact: 'No minute candles.' });
  assert.equal(view.band, 'narrow');
  assert.equal(view.contributions.length, 1);
  assert.equal(view.contributions[0].missing, true);
  assert.equal(view.contributions[0].reason, 'No minute candles.');
  assert.equal(view.calibration, null);
  assert.equal(exitScoreView(null).ok, false);
  assert.equal(exitScoreView({ value: 'high' }).ok, false);
});

test('capacity view scales bars against the position and flags shortfalls', () => {
  const view = capacityView({ nowUsd: 9200, p10Usd: 1400, p10OutageUsd: 0, windowDays: 6, participationShare: 0.05 }, 5000);
  assert.deepEqual(view.bars.map(bar => bar.fits), [true, false, false]);
  assert.ok(view.sizeShare > 0 && view.sizeShare < 1);
  assert.equal(capacityView({ nowUsd: null, p10Usd: null, p10OutageUsd: null }, 100).ok, false);
  assert.equal(capacityView(null).ok, false);
  assert.equal(capacityView({ nowUsd: 10 }, null).sizeShare, null);
});

test('timing view marks the current UTC hour and copes with a sparse profile', () => {
  const view = timingView({ profile: [{ hourUtc: 5, medianCapacityUsd: 10, p10CapacityUsd: 4 }], bestWindows: [{ startUtc: 22, endUtc: 1, p10CapacityUsd: 3 }], worstHours: ['x', 5] }, {}, Date.parse('2026-12-04T05:30:00Z'));
  assert.equal(view.bars.length, 24);
  assert.equal(view.bars[5].current, true);
  assert.equal(view.bars[5].worst, true);
  assert.equal(view.bars[0].p10, null);
  assert.deepEqual(view.bars.filter(bar => bar.best).map(bar => bar.hour), [0, 1, 22, 23]);
  assert.equal(view.nextBestText, null);
  assert.equal(timingView(null, { timing: 'short history' }).reason, 'short history');
});

test('stampede, top traders and holders views degrade on partial data', () => {
  assert.equal(stampedeView({ level: 'panic' }).ok, false);
  const stampede = stampedeView({ level: 'stampede', score: 1.4, signals: [{ code: 'NEW_SIGNAL', active: true }] });
  assert.equal(stampede.score, 1);
  assert.equal(stampede.signals[0].label, 'new signal');
  assert.equal(stampede.cluster, null);
  const traders = topTradersView(insightsV2Jup.topTraders);
  assert.equal(traders.items.length, 5);
  assert.equal(traders.items[0].botLike, true);
  assert.ok(Math.abs(traders.items[0].sellShare - 0.41) < 0.01);
  assert.equal(traders.high, true);
  assert.equal(topTradersView({ items: 'none' }, { topTraders: 'rate limited' }).reason, 'rate limited');
  const holders = holdersView(insightsV2Thin.holdersTrend);
  assert.equal(holders.falling, true);
  assert.equal(holders.changeText, '−11.5%');
  assert.match(holders.sparkline.path, /^M3\.0 3\.0 L/);
  assert.equal(holdersView({ current: 10, points: [['bad', 1]] }).sparkline, null);
  assert.equal(holdersView(null).ok, false);
});

test('flow buckets never claim 24h when coverage is partial', () => {
  const complete = flowBucketsView(insightsV2Jup.flow24h);
  assert.equal(complete.title, 'Sell flow · 24h');
  assert.equal(complete.bars.length, 24);
  const partial = flowBucketsView(insightsV2Thin.flow24h);
  assert.equal(partial.title, 'Sell flow · last 2,400 trades');
  assert.equal(partial.complete, false);
  assert.match(partial.coverageNote, /19:10–00:43 UTC/);
  assert.equal(partial.bars.filter(bar => bar.empty).length, 18);
  const short = flowBucketsView({ windowStart: '2026-12-04T00:00:00Z', windowEnd: '2026-12-04T00:12:00Z', buckets: [] });
  assert.equal(short.title, 'Sell flow · 12 min');
  assert.equal(flowBucketsView(null).ok, false);
});

test('insights view exposes the v2 sections and an honest window title', () => {
  const thin = insightsView(insightsV2Thin);
  assert.equal(thin.windowTitle, 'last 2,400 trades');
  assert.equal(thin.largeSells.ok, false);
  assert.match(thin.largeSells.reason, /2,400 trades/);
  assert.equal(thin.topTraders.dominance.top1, 0.72);
  assert.equal(thin.stampede.level, 'elevated');
  assert.deepEqual(thin.warnings.map(item => item.severity), ['block', 'warn', 'warn', 'warn', 'info']);
  assert.equal(thin.attribution.text, 'Data by CoinGecko');
  const jup = insightsView(insightsV2Jup);
  assert.equal(jup.windowTitle, '24h');
  assert.equal(jup.largeSells.items[0].trader, 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf');
});

test('dial.to URL comes from the plan when present and from the origin otherwise', () => {
  assert.equal(dialToUrl(exitPlanJup, 'http://localhost:3032'), exitPlanJup.actions.dialTo);
  const built = dialToUrl({ mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', ladder: { recommendedSliceUsd: 1250 } }, 'http://localhost:3032');
  assert.equal(built, `https://dial.to/?action=${encodeURIComponent('solana-action:http://localhost:3032/actions/exit?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&usd=1250')}`);
  assert.equal(dialToUrl({ mint: 'x' }, 'http://localhost'), null);
  assert.equal(blinkView(null, 'http://localhost').enabled, false);
  assert.equal(blinkView({ ...exitPlanJup, verdict: 'tight', blockers: [{ severity: 'block', text: 'x' }] }).enabled, false);
});

test('verdict and ladder views handle unknown verdicts and empty ladders', () => {
  const verdict = verdictView({ verdict: 'maybe', verdictText: '', confidence: { level: 'odd', reasons: 'x' } });
  assert.equal(verdict.label, 'No verdict');
  assert.equal(verdict.confidence.level, 'unknown');
  assert.deepEqual(verdict.confidence.reasons, []);
  assert.equal(verdictView(null), null);
  assert.equal(ladderView({ slices: [] }).ok, false);
  const ladder = ladderView(exitPlanBlocked.ladder, exitPlanBlocked.impact);
  assert.ok(ladder.slices[0].quotedVsModelled > 3);
  assert.equal(exitPlanView(undefined), null);
});
