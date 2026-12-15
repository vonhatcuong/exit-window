import { compareExitScenarios } from '../public/decision.js';
import { MAX_POSITION_USD, MIN_POSITION_USD } from '../public/markets.js';
import { attributionFor, checkMint, getMarket, getQuote, PublicError, roundPositionUsd } from './data.js';
import { calibrateFromProof, exitScore, expectedImpactPct, timingProfile } from './exit-model.js';
import { getInsights } from './insights.js';
import { getQuoteLadder } from './ladder.js';

export const DEFAULT_MAX_LOSS_PCT = 3;
export const PARTICIPATION_SHARE = 0.05;
export const HORIZON_HOURS = 24;
const DEFAULT_PUBLIC_URL = 'https://exit-window.ahaform.tech';
const MAX_SLICES = 20;
const MIN_HISTORY_DAYS = 21;
const money = value => `$${Math.round(value).toLocaleString('en-US')}`;
const cents = value => Math.round(value * 100) / 100;
const round = (value, places = 4) => Number.isFinite(value) ? Number(value.toFixed(places)) : null;

let planRecorder = null;

// Every plan the server computes is handed to the recorder, so forecasts can later be scored against what happened.
export function setPlanRecorder(recorder) {
  planRecorder = recorder;
}

export function publicBaseUrl(request = null) {
  if (process.env.PUBLIC_BASE_URL) return process.env.PUBLIC_BASE_URL.replace(/\/$/, '');
  const host = request?.headers?.['x-forwarded-host'] ?? request?.headers?.host;
  if (!host) return DEFAULT_PUBLIC_URL;
  const proto = request.headers['x-forwarded-proto'] ?? (request.socket?.encrypted ? 'https' : 'http');
  return `${proto}://${host}`;
}

export function checkSize(value) {
  const size = Number(value);
  if (!Number.isFinite(size) || size < MIN_POSITION_USD || size > MAX_POSITION_USD) {
    throw new PublicError('Enter a position between $100 and $10 million.', 400);
  }
  return size;
}

export function checkMaxLoss(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_MAX_LOSS_PCT;
  const pct = Number(value);
  if (!Number.isFinite(pct) || pct < 0.5 || pct > 20) throw new PublicError('Enter a maximum loss between 0.5% and 20%.', 400);
  return pct;
}

// One slice is what the thinnest hour absorbs with the largest pool offline, bounded by the position.
export function recommendedSliceUsd(sizeUsd, { hourlyP10OutageUsd = null, hourlyP10Usd = null } = {}) {
  const base = roundPositionUsd(Math.max(hourlyP10OutageUsd ?? hourlyP10Usd ?? 500, MIN_POSITION_USD));
  return Math.max(MIN_POSITION_USD, Math.min(sizeUsd, base));
}

// P10 at the market page's default horizon (24h) plus the 1-hour P10 that sizes one slice.
export function capacityOf(market, sizeUsd, share = PARTICIPATION_SHARE) {
  const { baseline, outage, history } = compareExitScenarios(market, { size: sizeUsd, share });
  const latest = history.hourly.at(-1);
  const target = baseline.horizons.findIndex(horizon => horizon.hours === HORIZON_HOURS);
  const trailing = baseline.horizons[target].series.at(-1)?.value;
  return {
    // Trailing window on the same horizon as the P10 pair, so the three numbers compare like for like.
    nowUsd: Number.isFinite(trailing) ? round(trailing, 2) : null,
    hourlyNowUsd: latest?.volume === null || latest === undefined ? null : round(latest.volume * share, 2),
    p10Usd: baseline.horizons[target].p10,
    p10OutageUsd: outage.horizons[target].p10,
    horizonHours: HORIZON_HOURS,
    hourlyP10Usd: baseline.horizons[0].p10,
    hourlyP10OutageUsd: outage.horizons[0].p10,
    windowDays: Math.round(market.timeline.length / 24),
    participationShare: share,
    historyCoverage: baseline.horizons[target].coverage,
  };
}

function sliceLadder(sizeUsd, capacity) {
  const target = recommendedSliceUsd(sizeUsd, capacity);
  const count = Math.min(MAX_SLICES, Math.max(1, Math.ceil(sizeUsd / target)));
  return { count, sliceUsd: cents(sizeUsd / count) };
}

async function ladderOf(mint, sizeUsd, capacity, loadLadder, loadQuote = null) {
  const { count, sliceUsd } = sliceLadder(sizeUsd, capacity);
  const lumpProbeUsd = Math.min(sizeUsd, 500_000);
  const quoteFn = loadQuote ?? (loadLadder === getQuoteLadder ? getQuote : null);
  const [quotedRes, lumpRes] = await Promise.allSettled([
    loadLadder(mint, sliceUsd, { expanded: false }),
    count > 1 && quoteFn ? quoteFn(mint, lumpProbeUsd) : Promise.resolve(null),
  ]);

  let quoted;
  let reason = null;
  if (quotedRes.status === 'fulfilled') {
    quoted = quotedRes.value;
  } else {
    const error = quotedRes.reason;
    reason = error instanceof PublicError ? error.message : 'Jupiter quotes are unavailable.';
  }

  const order = quoted?.samples.find(sample => sample.sizeUsd === sliceUsd);
  if (order && !order.quote) reason = order.error ?? 'Jupiter returned no quote for the slice.';
  const outUsd = order?.quote ? cents(order.quote.outputUsdc) : null;
  const totalOutUsd = outUsd === null ? null : cents(outUsd * count);
  const impactPct = outUsd === null ? null : round((1 - outUsd / sliceUsd) * 100);
  const slice = { sizeUsd: sliceUsd, outUsd, priceImpactPct: impactPct, gapBps: order?.gapBps === undefined ? null : round(order.gapBps, 2) };

  const lumpQuote = lumpRes.status === 'fulfilled' ? lumpRes.value : null;
  const lumpSumOutUsd = count === 1
    ? totalOutUsd
    : lumpQuote?.outputUsdc > 0
      ? cents(lumpQuote.outputUsdc * (sizeUsd / lumpProbeUsd))
      : null;
  const splitCostUsd = totalOutUsd === null ? null : cents(Math.max(0, sizeUsd - totalOutUsd));
  const lumpSumCostUsd = lumpSumOutUsd === null ? null : cents(Math.max(0, sizeUsd - lumpSumOutUsd));
  const lumpSumImpactPct = lumpSumOutUsd === null ? null : round((1 - lumpSumOutUsd / sizeUsd) * 100, 2);
  const savingsUsd = totalOutUsd !== null && lumpSumOutUsd !== null
    ? cents(Math.max(0, totalOutUsd - lumpSumOutUsd))
    : null;

  return {
    ladder: {
      source: 'Jupiter Swap V2',
      slices: Array.from({ length: count }, () => ({ ...slice })),
      totalOutUsd,
      avgImpactPct: impactPct,
      recommendedSliceUsd: sliceUsd,
      splitCostUsd,
      lumpSumOutUsd,
      lumpSumCostUsd,
      lumpSumImpactPct,
      savingsUsd,
      quotedAt: order?.quote?.receivedAt ?? null,
    },
    reason,
  };
}

function verdictOf(sizeUsd, capacity, blockers) {
  const block = blockers.find(warning => warning.severity === 'block');
  if (block) return { verdict: 'blocked', verdictText: `Blocked: ${block.text}` };
  const { p10Usd, p10OutageUsd } = capacity;
  const horizon = `${HORIZON_HOURS}-hour`;
  if (p10OutageUsd !== null && sizeUsd <= p10OutageUsd) {
    return { verdict: 'fits', verdictText: `A ${money(sizeUsd)} exit fits the P10 ${horizon} capacity with the largest pool offline.` };
  }
  if (p10Usd === null && p10OutageUsd === null) {
    return { verdict: 'tight', verdictText: `P10 ${horizon} capacity is unknown for this market, so the exit cannot be sized with confidence.` };
  }
  if (p10Usd !== null && sizeUsd > p10Usd) {
    return { verdict: 'tight', verdictText: `A ${money(sizeUsd)} exit exceeds the P10 ${horizon} capacity of ${money(p10Usd)} even with every pool online. Spread it over a longer window.` };
  }
  return {
    verdict: 'tight',
    verdictText: `A ${money(sizeUsd)} exit exceeds the ${money(p10OutageUsd ?? 0)} P10 ${horizon} capacity once the largest pool is offline. Sell in slices or wait for the best window.`,
  };
}

function confidenceOf({ capacity, insights, ladderReason, poolsTracked }) {
  const reasons = [];
  let missing = 0;
  if (capacity.windowDays >= MIN_HISTORY_DAYS && capacity.historyCoverage >= 0.8) reasons.push(`${capacity.windowDays} days of hourly pool history`);
  else {
    missing++;
    reasons.push(`only ${Math.round(capacity.windowDays * capacity.historyCoverage)} usable days of hourly history`);
  }
  const coverage = insights?.flow24h?.coverage;
  if (coverage?.complete) reasons.push('full 24h of trade flow');
  else {
    missing++;
    reasons.push(coverage ? 'trade flow covers part of the day' : 'trade flow unavailable');
  }
  if (ladderReason) {
    missing++;
    reasons.push(`Jupiter quotes unavailable: ${ladderReason}`);
  } else reasons.push('Jupiter quotes fresh');
  reasons.push(`${poolsTracked} pool${poolsTracked === 1 ? '' : 's'} tracked`);
  return { level: missing === 0 ? 'high' : missing === 1 ? 'medium' : 'low', reasons };
}

export async function buildExitPlan(mint, { sizeUsd, maxLossPct = DEFAULT_MAX_LOSS_PCT, share = PARTICIPATION_SHARE, baseUrl = DEFAULT_PUBLIC_URL, now = Date.now() }, {
  loadMarket = getMarket, loadLadder = getQuoteLadder, loadInsights = getInsights, loadProofRows = () => [], loadQuote = null,
} = {}) {
  checkMint(mint);
  checkSize(sizeUsd);
  checkMaxLoss(maxLossPct);
  const [market, insights] = await Promise.all([loadMarket(mint), loadInsights(mint)]);
  // A snapshot is the stored market shown while a refresh fails. It is for reading, never for a verdict.
  if (market.isSnapshot) {
    throw new PublicError('Live market data is unavailable, so no verdict is issued on the saved snapshot. Try again in a minute.', 503);
  }
  const capacity = capacityOf(market, sizeUsd, share);
  const { ladder, reason: ladderReason } = await ladderOf(mint, sizeUsd, capacity, loadLadder, loadQuote);
  const blockers = insights?.warnings ?? [];
  const blocked = blockers.some(warning => warning.severity === 'block');
  const reasons = { ...(insights?.reasons ?? {}) };
  if (ladderReason) reasons.ladder = ladderReason;
  const lossBudgetUsd = cents(sizeUsd * maxLossPct / 100);
  let impact = insights?.impact ?? null;
  if (impact) {
    const estimate = expectedImpactPct(impact, ladder.recommendedSliceUsd);
    // Sized on the 95% upper bound of the coefficient, so a weak fit shrinks the budget capacity.
    const budgetCapacity = Math.round(maxLossPct / (impact.lambdaUpperPctPerKUsd ?? impact.lambdaPctPerKUsd) * 1000);
    impact = {
      ...impact,
      capacityForBudgetUsd: budgetCapacity,
      extrapolated: impact.maxObservedNetSellUsd > 0 ? budgetCapacity > impact.maxObservedNetSellUsd : null,
      quoteGapPct: ladder.avgImpactPct === null || estimate === null ? null : round(ladder.avgImpactPct - estimate),
    };
  }
  const timing = timingProfile(market, { share, now });
  if (timing.reason) reasons.timing = timing.reason;
  const score = exitScore({
    sizeUsd, maxLossPct, p10Usd: capacity.p10Usd, impact, sellDominance: insights?.topTraders?.sellDominance ?? null,
    holdersTrend: insights?.holdersTrend ?? null, concentration: insights?.concentration ?? null, stampede: insights?.stampede ?? null,
    blocked, calibration: calibrateFromProof(loadProofRows()),
  });
  // Insight reasons are more specific than the score's factor reasons when both explain the same gap.
  for (const [factor, reason] of Object.entries(score.reasons)) reasons[factor] ??= reason;
  const { historyCoverage, ...capacityOut } = capacity;
  const activePools = market.pools.filter(pool => !pool.error);
  const poolsTracked = activePools.length;
  const totalReportedVol = activePools.reduce((sum, p) => sum + (p.reported24hVolume ?? 0), 0);
  const poolsSummary = activePools.map(p => ({
    address: p.address,
    dex: p.dex,
    tvlUsd: p.tvl ?? null,
    volume24hUsd: p.reported24hVolume ?? 0,
    sharePct: totalReportedVol > 0 ? Math.round(((p.reported24hVolume ?? 0) / totalReportedVol) * 100) : null,
  }));
  const MAX_BLINK_USD = 50_000;
  const BLINK_SLICE_MULTIPLE = 4;
  const blinkRecommendedUsd = Math.min(
    MAX_BLINK_USD,
    Math.max(MIN_POSITION_USD, roundPositionUsd(Math.max(capacity.hourlyP10OutageUsd ?? capacity.hourlyP10Usd ?? 500, MIN_POSITION_USD))),
  );
  const blinkCapUsd = Math.min(MAX_BLINK_USD, blinkRecommendedUsd * BLINK_SLICE_MULTIPLE);
  const blinkUsd = Math.min(blinkCapUsd, Math.max(MIN_POSITION_USD, ladder.recommendedSliceUsd));
  const blink = `${baseUrl}/actions/exit?mint=${mint}&usd=${blinkUsd}`;
  const validMarks = [];
  if (Array.isArray(market.timeline) && Array.isArray(market.hourlyMarks)) {
    for (let i = 0; i < market.timeline.length; i++) {
      const close = market.hourlyMarks[i]?.closeUsd;
      if (typeof close === 'number' && Number.isFinite(close) && close > 0) {
        validMarks.push({ ts: market.timeline[i], priceUsd: close });
      }
    }
  }
  const latestMark = validMarks.at(-1) ?? null;
  const pctFrom = hoursAgo => {
    if (!latestMark) return null;
    const targetTs = latestMark.ts - hoursAgo * 3600;
    let nearest = null;
    let bestDiff = Infinity;
    for (const point of validMarks) {
      const diff = Math.abs(point.ts - targetTs);
      if (diff < bestDiff && point.ts < latestMark.ts) {
        bestDiff = diff;
        nearest = point;
      }
    }
    if (!nearest || bestDiff > Math.max(6, hoursAgo * 0.25) * 3600 || !(nearest.priceUsd > 0)) return null;
    return round(((latestMark.priceUsd - nearest.priceUsd) / nearest.priceUsd) * 100, 2);
  };
  const recent7d = latestMark ? validMarks.filter(p => p.ts >= latestMark.ts - 168 * 3600) : [];
  const maxChartPoints = 48;
  const step = Math.max(1, (recent7d.length - 1) / (maxChartPoints - 1));
  const priceHistory = recent7d.length <= maxChartPoints
    ? recent7d.map(p => ({ at: new Date(p.ts * 1000).toISOString(), priceUsd: round(p.priceUsd, 8) }))
    : Array.from({ length: maxChartPoints }, (_, idx) => {
        const p = recent7d[Math.min(recent7d.length - 1, Math.round(idx * step))];
        return { at: new Date(p.ts * 1000).toISOString(), priceUsd: round(p.priceUsd, 8) };
      });
  const totalPoolTvl = poolsSummary.reduce((sum, p) => sum + (p.tvlUsd ?? 0), 0);
  const marketStats = {
    priceUsd: market.token.price ?? latestMark?.priceUsd ?? null,
    fdvUsd: market.token.fdvUsd ?? null,
    marketCapUsd: market.token.marketCapUsd ?? null,
    tvlUsd: market.token.tvlUsd ?? (totalPoolTvl > 0 ? totalPoolTvl : null),
    volume24hUsd: market.token.volume24hUsd ?? (totalReportedVol > 0 ? totalReportedVol : null),
    priceChange24hPct: pctFrom(24),
    priceChange7dPct: pctFrom(168),
  };
  const plan = {
    asOf: new Date(now).toISOString(),
    provider: market.provider,
    attribution: attributionFor(market.provider),
    mint,
    token: { symbol: market.token.symbol, name: market.token.name, image: market.token.image ?? null },
    marketStats,
    priceHistory,
    sizeUsd, maxLossPct,
    ...verdictOf(sizeUsd, capacity, blockers),
    capacity: { ...capacityOut, lossBudgetUsd },
    pools: poolsSummary,
    ladder,
    insights,
    impact,
    timing: timing.value,
    stampede: insights?.stampede ?? null,
    exitScore: score.value,
    blockers,
    confidence: confidenceOf({ capacity, insights, ladderReason, poolsTracked }),
    actions: {
      blink,
      blinkUsd,
      blinkCapUsd,
      dialTo: `https://dial.to/?action=${encodeURIComponent(`solana-action:${blink}`)}`,
      watch: `${baseUrl}/app/markets/${mint}/watch`,
    },
    reasons,
  };
  if (planRecorder) {
    try {
      planRecorder(plan);
    } catch (error) {
      console.error('Plan recording failed:', error.name);
    }
  }
  return plan;
}

// Summary the Exit Watch worker stores and the webhook reports.
export function planSummary(plan) {
  return {
    verdict: plan.verdict,
    'exitScore.band': plan.exitScore?.band ?? null,
    'stampede.level': plan.stampede?.level ?? null,
    'capacity.p10Usd': plan.capacity?.p10Usd ?? null,
    blockers: plan.blockers.filter(warning => warning.severity === 'block').length,
  };
}
