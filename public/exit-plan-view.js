import { clockUtc, compact, count, hourUtc, money, percent, points, relativeFuture, shortAddress, signedPoints, stampUtc } from './format.js';

/**
 * Pure view models for the exit-plan contract (docs/api-contract-v2.md §2, §2b) and the v2 insights
 * additions (§1). Every function accepts `null`/partial input and returns `{ ok: false, reason }` so
 * the renderers never read a missing field. No DOM access here: the test suite imports this file.
 */

const finite = value => typeof value === 'number' && Number.isFinite(value);
const clamp01 = value => Math.min(1, Math.max(0, value));
const reasonFor = (reasons, key) => (reasons && typeof reasons[key] === 'string' && reasons[key]) || null;

export const VERDICTS = {
  fits: { label: 'Fits', tone: 'good', summary: 'The exit fits stressed capacity.' },
  tight: { label: 'Tight', tone: 'warn', summary: 'The exit fits only in good hours or with the largest pool online.' },
  blocked: { label: 'Blocked', tone: 'block', summary: 'A blocker makes the exit unreliable at any size.' },
};
export const BANDS = {
  open: { label: 'Open', tone: 'good', min: 70 },
  narrow: { label: 'Narrow', tone: 'accent', min: 45 },
  closing: { label: 'Closing', tone: 'warn', min: 25 },
  shut: { label: 'Shut', tone: 'block', min: 0 },
};
export const STAMPEDE_LEVELS = {
  calm: { label: 'Calm', tone: 'good', position: 0 },
  elevated: { label: 'Elevated', tone: 'warn', position: 1 },
  stampede: { label: 'Stampede', tone: 'block', position: 2 },
};
const FACTOR_LABELS = {
  size_vs_p10: 'Size vs P10 capacity', impact: 'Expected impact', dominance: 'Seller dominance',
  holders: 'Holders trend', concentration: 'Pool concentration', stampede: 'Stampede',
};
const SIGNAL_LABELS = { TOP_TRADER_SELLING: 'Top trader selling', HOLDERS_FALLING: 'Holders falling', SELL_SHARE_SPIKE: 'Sell-share spike' };

export function bandFor(value) {
  if (!finite(value)) return null;
  return Object.entries(BANDS).find(([, band]) => value >= band.min)?.[0] ?? 'shut';
}

export function verdictView(plan) {
  if (!plan || typeof plan !== 'object') return null;
  const key = VERDICTS[plan.verdict] ? plan.verdict : null;
  const confidence = plan.confidence && typeof plan.confidence === 'object' ? {
    level: ['high', 'medium', 'low'].includes(plan.confidence.level) ? plan.confidence.level : 'unknown',
    reasons: Array.isArray(plan.confidence.reasons) ? plan.confidence.reasons.filter(item => typeof item === 'string') : [],
  } : null;
  return {
    verdict: key,
    label: key ? VERDICTS[key].label : 'No verdict',
    tone: key ? VERDICTS[key].tone : '',
    text: typeof plan.verdictText === 'string' && plan.verdictText ? plan.verdictText : key ? VERDICTS[key].summary : 'No verdict is available for this plan right now.',
    sizeUsd: finite(plan.sizeUsd) ? plan.sizeUsd : null,
    maxLossPct: finite(plan.maxLossPct) ? plan.maxLossPct : null,
    symbol: plan.token?.symbol ?? null,
    asOf: plan.asOf ?? null,
    confidence,
    blockers: Array.isArray(plan.blockers) ? plan.blockers.filter(item => item?.severity === 'block').length : 0,
  };
}

export function exitScoreView(exitScore, reasons) {
  if (!exitScore || typeof exitScore !== 'object' || !finite(exitScore.value)) {
    return { ok: false, reason: reasonFor(reasons, 'exitScore') };
  }
  const value = Math.round(Math.min(100, Math.max(0, exitScore.value)));
  const band = BANDS[exitScore.band] ? exitScore.band : bandFor(value);
  const contributions = (Array.isArray(exitScore.contributions) ? exitScore.contributions : [])
    .filter(item => item && finite(item.points) && finite(item.max) && item.max > 0)
    .map(item => ({
      factor: item.factor ?? '',
      label: FACTOR_LABELS[item.factor] ?? String(item.factor ?? 'Factor').replaceAll('_', ' '),
      points: item.points, max: item.max, share: clamp01(item.points / item.max),
      text: typeof item.text === 'string' ? item.text : '',
      missing: item.points === 0 && Boolean(reasonFor(reasons, item.factor)),
      reason: reasonFor(reasons, item.factor),
    }));
  const calibration = exitScore.calibration && finite(exitScore.calibration.withinBandShare) ? {
    source: exitScore.calibration.source ?? 'Live Proof',
    samples: finite(exitScore.calibration.samples) ? exitScore.calibration.samples : null,
    withinBandShare: exitScore.calibration.withinBandShare,
    note: exitScore.calibration.note ?? '',
    text: `${percent(exitScore.calibration.withinBandShare)} of ${finite(exitScore.calibration.samples) ? count(exitScore.calibration.samples) : 'the'} ${exitScore.calibration.source ?? 'Live Proof'} samples landed inside the predicted band.`,
  } : null;
  return {
    ok: true, value, band, bandLabel: BANDS[band].label, tone: BANDS[band].tone,
    contributions, totalMax: contributions.reduce((sum, item) => sum + item.max, 0), calibration,
    thresholds: Object.entries(BANDS).map(([key, item]) => ({ band: key, label: item.label, min: item.min, tone: item.tone })),
  };
}

export function capacityView(capacity, sizeUsd) {
  if (!capacity || typeof capacity !== 'object') return { ok: false, reason: null };
  const horizon = finite(capacity.horizonHours) ? `${capacity.horizonHours}h` : 'window';
  const bars = [
    { key: 'now', label: 'Now', hint: `trailing ${horizon} × participation`, usd: capacity.nowUsd },
    { key: 'p10', label: 'P10', hint: `worst tenth of ${horizon} windows, ${finite(capacity.windowDays) ? `${capacity.windowDays}d` : 'rolling'} history`, usd: capacity.p10Usd },
    { key: 'outage', label: 'P10 · largest pool offline', hint: 'the number the verdict uses', usd: capacity.p10OutageUsd },
  ].map(bar => ({ ...bar, usd: finite(bar.usd) ? bar.usd : null }));
  const known = bars.filter(bar => bar.usd !== null);
  if (!known.length) return { ok: false, reason: null };
  const size = finite(sizeUsd) ? sizeUsd : null;
  const scale = Math.max(...known.map(bar => bar.usd), size ?? 0, 1) * 1.08;
  return {
    ok: true,
    bars: bars.map(bar => ({
      ...bar, share: bar.usd === null ? 0 : clamp01(bar.usd / scale), text: money(bar.usd),
      fits: bar.usd === null || size === null ? null : bar.usd >= size,
    })),
    sizeUsd: size, sizeShare: size === null ? null : clamp01(size / scale),
    participationShare: finite(capacity.participationShare) ? capacity.participationShare : null,
    lossBudgetUsd: finite(capacity.lossBudgetUsd) ? capacity.lossBudgetUsd : null,
    windowDays: finite(capacity.windowDays) ? capacity.windowDays : null,
    horizonHours: finite(capacity.horizonHours) ? capacity.horizonHours : null,
    hourlyText: finite(capacity.hourlyP10Usd) ? `One hour alone: ${finite(capacity.hourlyNowUsd) ? `${money(capacity.hourlyNowUsd)} in the latest hour, ` : ''}${money(capacity.hourlyP10Usd)} at P10${finite(capacity.hourlyP10OutageUsd) ? `, ${money(capacity.hourlyP10OutageUsd)} with the largest pool offline` : ''}.` : null,
    sizeVsP10: size !== null && finite(capacity.p10Usd) && capacity.p10Usd > 0 ? size / capacity.p10Usd : null,
  };
}

const CURVE = { width: 320, height: 150, left: 44, right: 10, top: 12, bottom: 26 };
const FIT_LABELS = { strong: 'strong fit', moderate: 'moderate fit', weak: 'weak fit' };

/**
 * Realized impact curve: log-scaled sell size against expected impact, with the Jupiter quoted slice
 * (when the plan carries one) and the loss budget line placed on the same axes.
 */
export function impactCurveView(impact, { sizeUsd = null, maxLossPct = null, quoted = null, lossBudgetUsd = null } = {}, reasons) {
  const curve = Array.isArray(impact?.curve) ? impact.curve.filter(point => point && finite(point.sellUsd) && point.sellUsd > 0 && finite(point.expectedImpactPct)) : [];
  if (!impact || curve.length < 2) return { ok: false, reason: reasonFor(reasons, 'impact') };
  const quote = quoted && finite(quoted.sizeUsd) && quoted.sizeUsd > 0 && finite(quoted.impactPct) ? quoted : null;
  const sizes = curve.map(point => point.sellUsd).concat(quote ? [quote.sizeUsd] : [], finite(sizeUsd) && sizeUsd > 0 ? [sizeUsd] : []);
  const minX = Math.log10(Math.min(...sizes));
  const maxX = Math.log10(Math.max(...sizes));
  const spanX = Math.max(1e-9, maxX - minX);
  const bounded = curve.every(point => finite(point.upperImpactPct));
  const maxPct = Math.max(...curve.map(point => bounded ? point.upperImpactPct : point.expectedImpactPct), quote?.impactPct ?? 0, 1e-6) * 1.15;
  const plotWidth = CURVE.width - CURVE.left - CURVE.right;
  const plotHeight = CURVE.height - CURVE.top - CURVE.bottom;
  const x = usd => CURVE.left + (Math.log10(usd) - minX) / spanX * plotWidth;
  const y = pct => CURVE.top + plotHeight - clamp01(pct / maxPct) * plotHeight;
  const sorted = [...curve].sort((a, b) => a.sellUsd - b.sellUsd);
  const pointsOut = sorted.map(point => ({ sellUsd: point.sellUsd, pct: point.expectedImpactPct, x: x(point.sellUsd), y: y(point.expectedImpactPct) }));
  const path = pointsOut.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const area = `${path} L${pointsOut.at(-1).x.toFixed(1)} ${(CURVE.top + plotHeight).toFixed(1)} L${pointsOut[0].x.toFixed(1)} ${(CURVE.top + plotHeight).toFixed(1)} Z`;
  const upperPath = bounded ? sorted.map((point, index) => `${index ? 'L' : 'M'}${x(point.sellUsd).toFixed(1)} ${y(point.upperImpactPct).toFixed(1)}`).join(' ') : null;
  const upper = finite(impact.lambdaUpperPctPerKUsd) ? impact.lambdaUpperPctPerKUsd : null;
  const fit = FIT_LABELS[impact.fit] ? impact.fit : null;
  const observed = finite(impact.maxObservedNetSellUsd) ? impact.maxObservedNetSellUsd : null;
  const lambda = finite(impact.lambdaPctPerKUsd) ? impact.lambdaPctPerKUsd : null;
  const expectedAt = usd => lambda === null ? null : lambda * usd / 1000;
  const sizeImpact = finite(sizeUsd) && sizeUsd > 0 ? expectedAt(sizeUsd) : null;
  const ticks = [0, 0.5, 1].map(fraction => ({ pct: maxPct * fraction, y: y(maxPct * fraction), label: points(maxPct * fraction, maxPct < 0.1 ? 3 : 2) }));
  const xTicks = pointsOut.filter((_, index) => index === 0 || index === pointsOut.length - 1 || index === Math.floor(pointsOut.length / 2))
    .map(point => ({ x: point.x, label: compact(point.sellUsd) }));
  return {
    ok: true, viewBox: `0 0 ${CURVE.width} ${CURVE.height}`, path, area, points: pointsOut, ticks, xTicks,
    baselineY: CURVE.top + plotHeight,
    lambda, lambdaText: lambda === null ? '—' : `${points(lambda, 3)} per $1k sold`,
    r2: finite(impact.r2) ? impact.r2 : null, sampleMinutes: finite(impact.sampleMinutes) ? impact.sampleMinutes : null,
    method: impact.method ?? null,
    upperPath, upper, fit, fitLabel: fit ? FIT_LABELS[fit] : null,
    capacityForBudgetUsd: finite(impact.capacityForBudgetUsd) ? impact.capacityForBudgetUsd : null,
    boundNote: upper === null ? null
      : `Sizing uses the 95% upper bound of the coefficient (${points(upper, 3)} per $1k)${fit === 'weak' ? ', because sell flow explains little of the minute-to-minute price moves here' : ''}.${impact.extrapolated === true && observed !== null ? ` The budget capacity is beyond the largest net-selling minute observed (${money(observed)}), so read it as an extrapolation.` : ''}`,
    quoted: quote ? { sizeUsd: quote.sizeUsd, impactPct: quote.impactPct, x: x(quote.sizeUsd), y: y(quote.impactPct), label: `Jupiter quoted ${points(quote.impactPct)} for ${money(quote.sizeUsd)}` } : null,
    size: sizeImpact === null ? null : { sizeUsd, impactPct: sizeImpact, x: x(sizeUsd), y: y(sizeImpact), label: `${money(sizeUsd)} → ${points(sizeImpact)} expected` },
    budget: finite(maxLossPct) && maxLossPct > 0 && maxLossPct <= maxPct ? { pct: maxLossPct, y: y(maxLossPct), label: `${points(maxLossPct, 1)} loss budget` } : null,
    budgetOffChart: finite(maxLossPct) && maxLossPct > maxPct ? `The ${points(maxLossPct, 1)} loss budget sits above this curve${lossBudgetUsd !== null ? ` (${money(lossBudgetUsd)})` : ''}.` : null,
    quoteGapPct: finite(impact.quoteGapPct) ? impact.quoteGapPct : null,
    quoteGapText: finite(impact.quoteGapPct) && quote
      ? `Jupiter quoted ${points(quote.impactPct)} for the ${money(quote.sizeUsd)} slice; the realized curve expects ${points(Math.max(0, quote.impactPct - impact.quoteGapPct))}. Gap ${signedPoints(impact.quoteGapPct)}.`
      : finite(impact.quoteGapPct) ? `Quoted impact sits ${signedPoints(impact.quoteGapPct)} from the realized curve.` : null,
    summary: lambda === null ? 'Impact coefficient unavailable.'
      : `Every $1,000 of net selling has moved the price ${points(lambda, 3)} over the last ${finite(impact.sampleMinutes) ? count(impact.sampleMinutes) : '—'} minutes${finite(impact.r2) ? ` (R² ${impact.r2.toFixed(2)})` : ''}.`,
  };
}

export function timingView(timing, reasons, now = Date.now()) {
  const profile = Array.isArray(timing?.profile) ? timing.profile.filter(item => item && Number.isInteger(item.hourUtc) && item.hourUtc >= 0 && item.hourUtc < 24) : [];
  if (!timing || !profile.length) return { ok: false, reason: reasonFor(reasons, 'timing') };
  const byHour = new Map(profile.map(item => [item.hourUtc, item]));
  const best = new Set();
  const windows = (Array.isArray(timing.bestWindows) ? timing.bestWindows : [])
    .filter(item => item && Number.isInteger(item.startUtc) && Number.isInteger(item.endUtc))
    .map(item => {
      const end = item.endUtc < item.startUtc ? item.endUtc + 24 : item.endUtc;
      for (let hour = item.startUtc; hour <= end; hour++) best.add(hour % 24);
      return { startUtc: item.startUtc, endUtc: item.endUtc, p10CapacityUsd: finite(item.p10CapacityUsd) ? item.p10CapacityUsd : null,
        label: `${hourUtc(item.startUtc)}–${hourUtc((item.endUtc + 1) % 24)} UTC`, p10Text: money(finite(item.p10CapacityUsd) ? item.p10CapacityUsd : null) };
    });
  const worst = new Set((Array.isArray(timing.worstHours) ? timing.worstHours : []).filter(Number.isInteger));
  const scale = Math.max(...profile.map(item => Math.max(item.medianCapacityUsd ?? 0, item.p10CapacityUsd ?? 0)), 1);
  const currentHour = new Date(now).getUTCHours();
  const bars = Array.from({ length: 24 }, (_, hour) => {
    const item = byHour.get(hour);
    const median = finite(item?.medianCapacityUsd) ? item.medianCapacityUsd : null;
    const p10 = finite(item?.p10CapacityUsd) ? item.p10CapacityUsd : null;
    return {
      hour, label: hourUtc(hour), median, p10,
      medianShare: median === null ? 0 : clamp01(median / scale), p10Share: p10 === null ? 0 : clamp01(p10 / scale),
      best: best.has(hour), worst: worst.has(hour), current: hour === currentHour,
      title: `${hourUtc(hour)} UTC · median ${money(median)} · P10 ${money(p10)}`,
    };
  });
  return {
    ok: true, bars, bestWindows: windows,
    worstHours: [...worst].sort((a, b) => a - b), worstLabel: worst.size ? [...worst].sort((a, b) => a - b).map(hourUtc).join(', ') + ' UTC' : null,
    nextBestStart: timing.nextBestStart ?? null,
    nextBestText: timing.nextBestStart ? `${relativeFuture(timing.nextBestStart, now)} · ${stampUtc(timing.nextBestStart)}` : null,
    basis: typeof timing.basis === 'string' ? timing.basis : null,
    currentHour,
  };
}

export function stampedeView(stampede, reasons) {
  if (!stampede || typeof stampede !== 'object' || !STAMPEDE_LEVELS[stampede.level]) return { ok: false, reason: reasonFor(reasons, 'stampede') };
  const level = STAMPEDE_LEVELS[stampede.level];
  const score = finite(stampede.score) ? clamp01(stampede.score) : null;
  const cluster = stampede.largeSellCluster && finite(stampede.largeSellCluster.count) ? stampede.largeSellCluster : null;
  return {
    ok: true, level: stampede.level, label: level.label, tone: level.tone, position: level.position, score,
    scoreText: score === null ? '—' : score.toFixed(2),
    currentHourSellShare: finite(stampede.currentHourSellShare) ? stampede.currentHourSellShare : null,
    baselineSellShare: finite(stampede.baselineSellShare) ? stampede.baselineSellShare : null,
    zScore: finite(stampede.zScore) ? stampede.zScore : null,
    zText: finite(stampede.zScore) ? `z ${stampede.zScore > 0 ? '+' : ''}${stampede.zScore.toFixed(1)}` : null,
    caption: finite(stampede.bucketMinutes) && stampede.bucketMinutes !== 60
      ? `latest ${stampede.bucketMinutes} min vs ${finite(stampede.baselineBuckets) ? `${stampede.baselineBuckets} earlier buckets` : 'the covered window'}`
      : 'this hour vs the covered window',
    cluster: cluster ? {
      count: cluster.count, windowMinutes: finite(cluster.windowMinutes) ? cluster.windowMinutes : null, threshold: finite(cluster.threshold) ? cluster.threshold : null,
      text: `${count(cluster.count)} large sell${cluster.count === 1 ? '' : 's'} in ${finite(cluster.windowMinutes) ? `${cluster.windowMinutes} min` : 'the window'}${finite(cluster.threshold) ? ` (alert at ${cluster.threshold})` : ''}`,
      baselineMedian: finite(cluster.baselineMedian) ? cluster.baselineMedian : null,
      over: finite(cluster.threshold) ? cluster.count >= cluster.threshold : false,
    } : null,
    signals: (Array.isArray(stampede.signals) ? stampede.signals : []).filter(item => item && typeof item.code === 'string').map(item => ({
      code: item.code, label: SIGNAL_LABELS[item.code] ?? item.code.toLowerCase().replaceAll('_', ' '), active: item.active === true,
      text: typeof item.text === 'string' ? item.text : '',
    })),
    activeSignals: (Array.isArray(stampede.signals) ? stampede.signals : []).filter(item => item?.active === true).length,
  };
}

/** Full-day hourly bars of trades above the market's size floor: the picture the full feed cannot give for a busy token. */
export function largeFlowView(large) {
  if (!large || typeof large !== 'object' || !Array.isArray(large.buckets)) return { ok: false, reason: null };
  const buckets = flowBucketsView({ buckets: large.buckets, windowStart: large.windowStart, windowEnd: large.windowEnd, coverage: { complete: large.complete === true } });
  const sellShare = finite(large.sellShare) ? clamp01(large.sellShare) : null;
  return {
    ok: true, buckets, sellShare,
    minUsd: finite(large.minUsd) ? large.minUsd : null,
    buyUsd: finite(large.buyUsd) ? large.buyUsd : null, sellUsd: finite(large.sellUsd) ? large.sellUsd : null,
    trades: finite(large.trades) ? large.trades : null,
    complete: large.complete === true,
    title: `Large-trade flow · ${large.complete === true ? '24h' : 'partial window'}`,
    caption: finite(large.minUsd) ? `trades of ${money(large.minUsd)} or more` : null,
  };
}

/** Hourly buy/sell bars for the real covered window, with an honest title when coverage is partial. */
export function flowBucketsView(flow) {
  if (!flow || typeof flow !== 'object') return { ok: false, reason: null };
  const detail = flow.detail && finite(flow.detail.bucketMinutes) && Array.isArray(flow.detail.buckets) ? flow.detail : null;
  const bucketMinutes = detail ? detail.bucketMinutes : 60;
  const buckets = (detail ? detail.buckets.map(item => item && { ...item, hourStart: item.start }) : Array.isArray(flow.buckets) ? flow.buckets : [])
    .filter(item => item && typeof item.hourStart === 'string');
  const coverage = flow.coverage && typeof flow.coverage === 'object' ? flow.coverage : null;
  const complete = coverage ? coverage.complete === true : null;
  const windowLabel = flow.windowStart && flow.windowEnd ? `${stampUtc(flow.windowStart)} – ${stampUtc(flow.windowEnd)}` : null;
  const start = Date.parse(flow.windowStart ?? '');
  const end = Date.parse(flow.windowEnd ?? '');
  const hours = Number.isFinite(start) && Number.isFinite(end) && end > start ? (end - start) / 3_600_000 : null;
  const scale = Math.max(...buckets.map(item => (finite(item.buyUsd) ? item.buyUsd : 0) + (finite(item.sellUsd) ? item.sellUsd : 0)), 1);
  return {
    ok: true,
    complete,
    bucketMinutes,
    bucketLabel: bucketMinutes === 60 ? 'Hourly' : `${bucketMinutes}-minute`,
    title: complete === false
      ? `Sell flow · last ${coverage && finite(coverage.tradesFetched) ? count(coverage.tradesFetched) : ''} trades`.replace('  ', ' ')
      : hours !== null && Math.abs(hours - 24) > 0.51 ? `Sell flow · ${hours < 1 ? `${Math.round(hours * 60)} min` : `${Math.round(hours * 10) / 10}h`}`
      : 'Sell flow · 24h',
    windowLabel,
    coverageNote: coverage?.note ?? (complete === false ? 'The provider did not return the full window.' : null),
    pools: coverage && finite(coverage.pools) ? coverage.pools : null,
    tradesFetched: coverage && finite(coverage.tradesFetched) ? coverage.tradesFetched : null,
    bars: buckets.map(item => {
      const buy = finite(item.buyUsd) ? item.buyUsd : 0;
      const sell = finite(item.sellUsd) ? item.sellUsd : 0;
      const label = clockUtc(item.hourStart);
      return {
        hourStart: item.hourStart, label, buy, sell,
        buyShare: clamp01(buy / scale), sellShare: clamp01(sell / scale), empty: buy === 0 && sell === 0,
        trades: finite(item.trades) ? item.trades : null,
        title: `${label} UTC · bought ${money(buy)} · sold ${money(sell)}${finite(item.trades) ? ` · ${count(item.trades)} trades` : ''}`,
      };
    }),
  };
}

export function topTradersView(topTraders, reasons) {
  const items = Array.isArray(topTraders?.items) ? topTraders.items.filter(item => item && typeof item.address === 'string') : null;
  if (!items) return { ok: false, reason: reasonFor(reasons, 'topTraders') };
  const total = items.reduce((sum, item) => sum + (finite(item.sellUsd) ? item.sellUsd : 0), 0);
  const dominance = topTraders.sellDominance ?? {};
  return {
    ok: true,
    scope: topTraders.scope === 'all-time' ? 'All-time figures' : topTraders.scope ?? null,
    dominance: { top1: finite(dominance.top1) ? dominance.top1 : null, top3: finite(dominance.top3) ? dominance.top3 : null },
    dominanceText: finite(dominance.top1) ? `Top wallet ${percent(dominance.top1)} of listed sells${finite(dominance.top3) ? ` · top 3 ${percent(dominance.top3)}` : ''}` : null,
    high: finite(dominance.top1) && dominance.top1 > 0.4,
    bots: items.filter(item => item.botLike === true).length,
    items: items.slice(0, 5).map((item, index) => ({
      rank: index + 1, address: item.address, short: shortAddress(item.address),
      sellUsd: finite(item.sellUsd) ? item.sellUsd : null, buyUsd: finite(item.buyUsd) ? item.buyUsd : null,
      sellShare: total > 0 && finite(item.sellUsd) ? clamp01(item.sellUsd / total) : 0,
      sellCount: finite(item.sellCount) ? item.sellCount : null, buyCount: finite(item.buyCount) ? item.buyCount : null,
      realizedPnlUsd: finite(item.realizedPnlUsd) ? item.realizedPnlUsd : null,
      botLike: item.botLike === true,
      explorerUrl: typeof item.explorerUrl === 'string' && /^https:\/\//.test(item.explorerUrl) ? item.explorerUrl : `https://solscan.io/account/${item.address}`,
      detail: `${count(item.sellCount)} sells · ${count(item.buyCount)} buys${finite(item.realizedPnlUsd) ? ` · ${compact(item.realizedPnlUsd)} realized` : ''}`,
    })),
  };
}

const SPARK = { width: 160, height: 44, pad: 3 };

export function holdersView(holders, reasons) {
  if (!holders || typeof holders !== 'object' || !finite(holders.current)) return { ok: false, reason: reasonFor(reasons, 'holdersTrend') };
  const pts = (Array.isArray(holders.points) ? holders.points : [])
    .map(point => Array.isArray(point) ? { at: Date.parse(point[0]), value: point[1] } : null)
    .filter(point => point && Number.isFinite(point.at) && finite(point.value))
    .sort((a, b) => a.at - b.at);
  let path = null;
  if (pts.length >= 2) {
    const min = Math.min(...pts.map(point => point.value));
    const max = Math.max(...pts.map(point => point.value));
    const span = Math.max(1, max - min);
    const first = pts[0].at;
    const last = pts.at(-1).at;
    path = pts.map((point, index) => {
      const x = SPARK.pad + (last > first ? (point.at - first) / (last - first) : 0) * (SPARK.width - SPARK.pad * 2);
      const y = SPARK.pad + (1 - (point.value - min) / span) * (SPARK.height - SPARK.pad * 2);
      return `${index ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }).join(' ');
  }
  const direction = ['up', 'down', 'flat'].includes(holders.direction) ? holders.direction : 'flat';
  const changePct = finite(holders.changePct) ? holders.changePct : null;
  return {
    ok: true, current: holders.current, start: finite(holders.start) ? holders.start : null,
    change: finite(holders.change) ? holders.change : null, changePct, direction,
    tone: direction === 'down' ? 'warn' : direction === 'up' ? 'good' : '',
    days: finite(holders.days) ? holders.days : null,
    changeText: changePct === null ? '—' : `${changePct > 0 ? '+' : changePct < 0 ? '−' : ''}${Math.abs(changePct).toFixed(1)}%`,
    label: `${direction === 'flat' ? 'Flat' : direction === 'up' ? 'Growing' : 'Falling'} over ${finite(holders.days) ? holders.days : '—'} days`,
    sparkline: path ? { viewBox: `0 0 ${SPARK.width} ${SPARK.height}`, path } : null,
    falling: changePct !== null && changePct <= -5,
  };
}

export function ladderView(ladder, impact) {
  const slices = Array.isArray(ladder?.slices) ? ladder.slices.filter(item => item && finite(item.sizeUsd)) : [];
  if (!ladder || !slices.length) return { ok: false, reason: null };
  const lambda = finite(impact?.lambdaPctPerKUsd) ? impact.lambdaPctPerKUsd : null;
  return {
    ok: true, source: ladder.source ?? 'Jupiter',
    recommendedSliceUsd: finite(ladder.recommendedSliceUsd) ? ladder.recommendedSliceUsd : null,
    totalOutUsd: finite(ladder.totalOutUsd) ? ladder.totalOutUsd : null,
    avgImpactPct: finite(ladder.avgImpactPct) ? ladder.avgImpactPct : null,
    slices: slices.map((slice, index) => ({
      index: index + 1, sizeUsd: slice.sizeUsd, outUsd: finite(slice.outUsd) ? slice.outUsd : null,
      priceImpactPct: finite(slice.priceImpactPct) ? slice.priceImpactPct : null,
      gapBps: finite(slice.gapBps) ? slice.gapBps : null,
      modelledPct: lambda === null ? null : lambda * slice.sizeUsd / 1000,
      quotedVsModelled: lambda !== null && finite(slice.priceImpactPct) ? slice.priceImpactPct - lambda * slice.sizeUsd / 1000 : null,
    })),
  };
}

/** `https://dial.to/?action=solana-action:<encoded absolute /actions/exit URL>` from the plan or the current origin. */
export function dialToUrl(plan, origin) {
  if (typeof plan?.actions?.dialTo === 'string' && /^https:\/\/dial\.to\//.test(plan.actions.dialTo)) return plan.actions.dialTo;
  const mint = plan?.mint;
  const usd = finite(plan?.ladder?.recommendedSliceUsd) ? plan.ladder.recommendedSliceUsd : finite(plan?.sizeUsd) ? plan.sizeUsd : null;
  if (typeof mint !== 'string' || usd === null || typeof origin !== 'string') return null;
  const action = `${origin}/actions/exit?${new URLSearchParams({ mint, usd: String(usd) })}`;
  return `https://dial.to/?action=${encodeURIComponent(`solana-action:${action}`)}`;
}

export function blinkView(plan, origin) {
  const url = dialToUrl(plan, origin);
  const blocked = plan?.verdict === 'blocked' || (Array.isArray(plan?.blockers) && plan.blockers.some(item => item?.severity === 'block'));
  const slice = finite(plan?.ladder?.recommendedSliceUsd) ? plan.ladder.recommendedSliceUsd : null;
  return {
    url, enabled: Boolean(url) && !blocked, sliceUsd: slice,
    label: slice === null ? 'Sell one slice via Blink' : `Sell ${money(slice)} slice via Blink`,
    reason: blocked ? 'The Blink refuses while a blocker is active.' : url ? null : 'No slice to sell yet.',
    actionUrl: typeof plan?.actions?.blink === 'string' ? plan.actions.blink : null,
  };
}

/** Composite view for the market page and the home tour. Each part degrades independently. */
export function exitPlanView(plan, { origin = null, now = Date.now() } = {}) {
  if (!plan || typeof plan !== 'object') return null;
  const reasons = plan.reasons ?? {};
  const ladder = ladderView(plan.ladder, plan.impact);
  const quoted = ladder.ok && ladder.slices[0].priceImpactPct !== null ? { sizeUsd: ladder.slices[0].sizeUsd, impactPct: ladder.slices[0].priceImpactPct } : null;
  return {
    verdict: verdictView(plan),
    score: exitScoreView(plan.exitScore, reasons),
    capacity: capacityView(plan.capacity, plan.sizeUsd),
    impact: impactCurveView(plan.impact, { sizeUsd: plan.sizeUsd, maxLossPct: plan.maxLossPct, quoted, lossBudgetUsd: plan.capacity?.lossBudgetUsd ?? null }, reasons),
    timing: timingView(plan.timing, reasons, now),
    stampede: stampedeView(plan.stampede, reasons),
    ladder,
    blink: blinkView(plan, origin),
    watchUrl: typeof plan.actions?.watch === 'string' ? plan.actions.watch : null,
    attribution: plan.attribution && typeof plan.attribution.url === 'string' ? plan.attribution : { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' },
    provider: plan.provider ?? null,
    token: { symbol: plan.token?.symbol ?? null, name: plan.token?.name ?? null, mint: plan.mint ?? null },
  };
}
