import { getPoolHistory, percentile } from '../public/model.js';

// Pure, deterministic derived models. Weights and formulas are documented in docs/methodology.md.
// Each model returns { value, reason }: value is null whenever the inputs cannot support it.
const MINUTE_MS = 60_000;
const HOUR_MS = 3600_000;
const MIN_SAMPLE_MINUTES = 60;
const MAX_MINUTE_RETURN_PCT = 20;
const CURVE_SIZES = [1000, 5000, 25_000];
const MIN_HOUR_SAMPLES = 7;
const MIN_BUCKET_TRADES = 5;
const MIN_BASELINE_BUCKETS = 3;
const CLUSTER_WINDOW_MINUTES = 60;
const CLUSTER_THRESHOLD = 2;
const UPPER_Z = 1.645;
const MIN_CLUSTER_HOURS = 3;
const FIT_LEVELS = [[0.3, 'strong'], [0.1, 'moderate'], [0, 'weak']];
const SCORE_WEIGHTS = { size_vs_p10: 35, impact: 20, dominance: 15, holders: 10, concentration: 10, stampede: 10 };
const BLOCKED_SCORE_CAP = 24;
const BANDS = [[70, 'open'], [45, 'narrow'], [25, 'closing'], [0, 'shut']];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const round = (value, places = 4) => Number.isFinite(value) ? Number(value.toFixed(places)) : null;
const money = value => `$${Math.round(value).toLocaleString('en-US')}`;
const finite = value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

// Minute series per pool from raw trade rows: net flow and the last traded token price of each minute.
export function minuteSeries(trades, mint) {
  const byKey = new Map();
  for (const trade of trades) {
    const at = Date.parse(trade?.block_timestamp);
    const usd = finite(trade?.volume_in_usd);
    if (!Number.isFinite(at) || usd === null || usd < 0 || trade.is_anomalous) continue;
    const sell = trade.from_token_address === mint;
    const buy = trade.to_token_address === mint;
    if (!sell && !buy) continue;
    const price = finite(sell ? trade.price_from_in_usd : trade.price_to_in_usd);
    if (!(price > 0)) continue;
    const pool = trade.pool_address ?? trade.pool ?? 'pool';
    const minute = Math.floor(at / MINUTE_MS) * MINUTE_MS;
    const key = `${pool}:${minute}`;
    const entry = byKey.get(key) ?? { pool, minute, sellUsd: 0, buyUsd: 0, closeUsd: price, closeAt: -Infinity };
    if (sell) entry.sellUsd += usd;
    else entry.buyUsd += usd;
    if (at >= entry.closeAt) {
      entry.closeAt = at;
      entry.closeUsd = price;
    }
    byKey.set(key, entry);
  }
  return [...byKey.values()].sort((a, b) => a.pool.localeCompare(b.pool) || a.minute - b.minute)
    .map(({ closeAt, ...entry }) => entry);
}

function regression(points) {
  const n = points.length;
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / n;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const { x, y } of points) {
    sxx += (x - meanX) ** 2;
    sxy += (x - meanX) * (y - meanY);
    syy += (y - meanY) ** 2;
  }
  if (!(sxx > 0)) return null;
  const slope = sxy / sxx;
  const residual = Math.max(0, syy - slope * sxy);
  return { slope, r2: syy > 0 ? sxy ** 2 / (sxx * syy) : 0, slopeSe: n > 2 ? Math.sqrt(residual / (n - 2) / sxx) : 0 };
}

// |close-to-close minute return| regressed on net sell USD of the arriving minute, over net-selling minutes.
export function impactLambda(minutes, { maxLossPct = null, quoteImpactPct = null } = {}) {
  const points = [];
  const sorted = [...minutes].sort((a, b) => a.pool.localeCompare(b.pool) || a.minute - b.minute);
  for (let index = 1; index < sorted.length; index++) {
    const previous = sorted[index - 1];
    const current = sorted[index];
    if (current.pool !== previous.pool || current.minute - previous.minute !== MINUTE_MS) continue;
    const netSellUsd = current.sellUsd - current.buyUsd;
    if (!(netSellUsd > 0) || !(previous.closeUsd > 0) || !(current.closeUsd > 0)) continue;
    const returnPct = Math.abs(Math.log(current.closeUsd / previous.closeUsd)) * 100;
    if (returnPct > MAX_MINUTE_RETURN_PCT) continue;
    points.push({ x: netSellUsd / 1000, y: returnPct });
  }
  if (points.length < MIN_SAMPLE_MINUTES) {
    return { value: null, reason: `Impact needs at least ${MIN_SAMPLE_MINUTES} net-selling minutes with a price print; ${points.length} were available.` };
  }
  const fit = regression(points);
  if (!fit || !(fit.slope > 0)) {
    return { value: null, reason: `Price moves did not grow with net sells across ${points.length} minutes, so no impact coefficient is reported.` };
  }
  const lambda = fit.slope;
  // One-sided 95% upper bound of the coefficient: what sizing and the score use, so a noisy fit costs capacity.
  const upper = lambda + UPPER_Z * fit.slopeSe;
  return {
    value: {
      lambdaPctPerKUsd: round(lambda, 6),
      lambdaUpperPctPerKUsd: round(upper, 6),
      r2: round(fit.r2),
      fit: FIT_LEVELS.find(([floor]) => fit.r2 >= floor)[1],
      sampleMinutes: points.length,
      maxObservedNetSellUsd: Math.round(Math.max(...points.map(point => point.x)) * 1000),
      method: 'minute-regression-v1',
      capacityForBudgetUsd: maxLossPct > 0 ? Math.round(maxLossPct / upper * 1000) : null,
      curve: CURVE_SIZES.map(sellUsd => ({
        sellUsd, expectedImpactPct: round(lambda * sellUsd / 1000), upperImpactPct: round(upper * sellUsd / 1000),
      })),
      quoteGapPct: null,
    },
    reason: null,
  };
}

export function expectedImpactPct(impact, sizeUsd) {
  return impact?.lambdaPctPerKUsd > 0 && sizeUsd > 0 ? round(impact.lambdaPctPerKUsd * sizeUsd / 1000) : null;
}

// Impact at the 95% upper bound of the coefficient (the point estimate when no bound was fitted).
export function upperImpactPct(impact, sizeUsd) {
  const lambda = impact?.lambdaUpperPctPerKUsd ?? impact?.lambdaPctPerKUsd;
  return lambda > 0 && sizeUsd > 0 ? round(lambda * sizeUsd / 1000) : null;
}

// Runs of at least two hours whose P10 stays at or above a level; levels descend from the best hour to the daily median.
function bestWindowsOf(profile, threshold) {
  const levels = [...new Set(profile.map(entry => entry.p10CapacityUsd).filter(value => value >= threshold))].sort((a, b) => b - a);
  const windows = [];
  const seen = new Set();
  for (const level of levels) {
    const good = new Set(profile.filter(entry => entry.p10CapacityUsd >= level).map(entry => entry.hourUtc));
    const starts = good.size === 24 ? [0] : [...good].filter(hour => !good.has((hour + 23) % 24));
    for (const start of starts) {
      let length = 1;
      while (length < 24 && good.has((start + length) % 24)) length++;
      const key = `${start}:${length}`;
      if (length < 2 || seen.has(key)) continue;
      seen.add(key);
      windows.push({ startUtc: start, endUtc: (start + length) % 24, p10CapacityUsd: level });
    }
    if (windows.length >= 3) break;
  }
  return windows.sort((a, b) => b.p10CapacityUsd - a.p10CapacityUsd || a.startUtc - b.startUtc).slice(0, 3);
}

// Capacity by UTC hour of day from the 28-day hourly history already loaded for the market.
export function timingProfile(market, { share, now = Date.now(), history = getPoolHistory(market) } = {}) {
  const samples = Array.from({ length: 24 }, () => []);
  for (const hour of history.hourly) {
    if (hour.volume === null) continue;
    samples[new Date(hour.time * 1000).getUTCHours()].push(hour.volume * share);
  }
  const profile = samples.map((values, hourUtc) => ({
    hourUtc,
    medianCapacityUsd: values.length >= MIN_HOUR_SAMPLES ? round(percentile(values, 0.5), 2) : null,
    p10CapacityUsd: values.length >= MIN_HOUR_SAMPLES ? round(percentile(values, 0.1), 2) : null,
  }));
  const known = profile.filter(entry => entry.p10CapacityUsd !== null);
  if (known.length < 24) {
    return { value: null, reason: `Timing needs at least ${MIN_HOUR_SAMPLES} observed days for every UTC hour; ${known.length} of 24 hours qualify.` };
  }
  const bestWindows = bestWindowsOf(profile, percentile(known.map(entry => entry.p10CapacityUsd), 0.5));
  const worstHours = [...profile].sort((a, b) => a.p10CapacityUsd - b.p10CapacityUsd || a.hourUtc - b.hourUtc)
    .slice(0, 3).map(entry => entry.hourUtc);
  const hourStart = Math.floor(now / HOUR_MS) * HOUR_MS;
  const best = bestWindows[0];
  const bestLength = best ? (best.endUtc - best.startUtc + 24) % 24 || 24 : 0;
  let nextBestStart = null;
  for (let offset = 0; offset < 24 && best; offset++) {
    const candidate = hourStart + offset * HOUR_MS;
    if ((new Date(candidate).getUTCHours() - best.startUtc + 24) % 24 < bestLength) {
      nextBestStart = new Date(candidate).toISOString();
      break;
    }
  }
  return {
    value: { basis: `${Math.round(history.hourly.length / 24)}d hourly pool history, UTC hour of day`, profile, bestWindows, worstHours, nextBestStart },
    reason: null,
  };
}

function shareOf(bucket) {
  const total = bucket.buyUsd + bucket.sellUsd;
  return total > 0 ? bucket.sellUsd / total : null;
}

// Hourly counts of large sells over the covered hours before the cluster window: the cluster must beat a busy hour
// of this market. Without at least three covered hours there is no baseline and the cluster is reported but not scored.
function clusterThreshold(largeSells, windowStart, since) {
  const hours = Math.min(23, Math.floor((windowStart - since) / HOUR_MS));
  if (hours < MIN_CLUSTER_HOURS) return { threshold: null, baselineMedian: null, baselineHours: Math.max(0, hours) };
  const hourly = Array.from({ length: hours }, () => 0);
  for (const sell of largeSells) {
    const at = Date.parse(sell.at);
    if (!(at < windowStart)) continue;
    const hoursBack = Math.floor((windowStart - at) / HOUR_MS);
    if (hoursBack < hours) hourly[hoursBack]++;
  }
  return { threshold: Math.max(CLUSTER_THRESHOLD, percentile(hourly, 0.9)), baselineMedian: percentile(hourly, 0.5), baselineHours: hours };
}

// Latest-bucket sell share against the covered window's distribution, plus large-sell, top-trader and holder signals.
// `buckets` are consecutive and `bucketMinutes` wide; the default is the hourly series of a full day.
// `largeSellsSince` is where the large-sell list starts (default: a full day back).
export function stampedeDetector({ buckets, bucketMinutes = 60, largeSells, topTraders, holdersTrend, now = Date.now(), largeSellsSince = now - 24 * HOUR_MS }) {
  if (!Array.isArray(buckets) || !buckets.length) return { value: null, reason: 'Flow buckets are unavailable, so stampede pressure cannot be measured.' };
  const startOf = bucket => Date.parse(bucket.start ?? bucket.hourStart);
  const span = bucketMinutes === 60 ? 'hour' : `${bucketMinutes} minutes`;
  const current = [...buckets].reverse().find(bucket => startOf(bucket) <= now) ?? buckets.at(-1);
  const baseline = buckets.filter(bucket => bucket !== current && bucket.trades >= MIN_BUCKET_TRADES && shareOf(bucket) !== null);
  if (baseline.length < MIN_BASELINE_BUCKETS) {
    return { value: null, reason: `Stampede needs ${MIN_BASELINE_BUCKETS} flow buckets with at least ${MIN_BUCKET_TRADES} trades; ${baseline.length} were available.` };
  }
  const shares = baseline.map(shareOf);
  const mean = shares.reduce((sum, value) => sum + value, 0) / shares.length;
  const std = Math.max(0.02, Math.sqrt(shares.reduce((sum, value) => sum + (value - mean) ** 2, 0) / shares.length));
  const currentShare = current.trades >= MIN_BUCKET_TRADES ? shareOf(current) : null;
  const zScore = currentShare === null ? 0 : (currentShare - mean) / std;
  const windowStart = now - CLUSTER_WINDOW_MINUTES * MINUTE_MS;
  const recent = (largeSells ?? []).filter(sell => Date.parse(sell.at) >= windowStart && Date.parse(sell.at) <= now);
  const cluster = clusterThreshold(largeSells ?? [], windowStart, largeSellsSince);
  const topAddresses = new Set((topTraders?.items ?? []).map(item => item.address));
  const topSelling = (largeSells ?? []).filter(sell => sell.trader && topAddresses.has(sell.trader));
  const holdersFalling = holdersTrend?.changePct <= -5;
  const spike = zScore >= 2 && currentShare >= 0.55;
  const score = clamp(0.4 * clamp(zScore / 3, 0, 1) + 0.25 * (cluster.threshold === null ? 0 : clamp(recent.length / (2 * cluster.threshold), 0, 1)) +
    0.2 * (topSelling.length > 0) + 0.15 * holdersFalling, 0, 1);
  return {
    value: {
      level: score >= 0.6 ? 'stampede' : score >= 0.3 ? 'elevated' : 'calm',
      score: round(score, 2),
      currentHourSellShare: round(currentShare),
      baselineSellShare: round(mean),
      zScore: round(zScore, 2),
      bucketMinutes,
      baselineBuckets: baseline.length,
      largeSellCluster: { count: recent.length, windowMinutes: CLUSTER_WINDOW_MINUTES, ...cluster },
      signals: [
        {
          code: 'TOP_TRADER_SELLING', active: topSelling.length > 0,
          text: topSelling.length ? `${topSelling.length} of the largest recent sells came from an all-time top trader of this token.` : 'No large recent sell came from an all-time top trader.',
        },
        {
          code: 'HOLDERS_FALLING', active: Boolean(holdersFalling),
          text: holdersTrend ? `Holders changed ${holdersTrend.changePct}% over ${holdersTrend.days} days.` : 'Holder trend is unavailable.',
        },
        {
          code: 'SELL_SHARE_SPIKE', active: spike,
          text: currentShare === null ? `Fewer than ${MIN_BUCKET_TRADES} trades in the latest ${span}, so the current sell share is not scored.`
            : `In the latest ${span} sells are ${Math.round(currentShare * 100)}% of volume against a ${Math.round(mean * 100)}% baseline over ${baseline.length} buckets (z ${round(zScore, 1)}).`,
        },
      ],
    },
    reason: null,
  };
}

function linear(value, full, zero) {
  return clamp((value - zero) / (full - zero), 0, 1);
}

// Fixed-weight score. Every factor without data scores 0 and explains itself in reasons.
export function exitScore({
  sizeUsd, maxLossPct, p10Usd, impact, sellDominance, holdersTrend, concentration, stampede, blocked = false, calibration = null,
}) {
  const reasons = {};
  const contributions = [];
  const add = (factor, fraction, text, reason = null) => {
    const max = SCORE_WEIGHTS[factor];
    const points = reason ? 0 : Math.round(max * clamp(fraction, 0, 1));
    contributions.push({ factor, points, max, text: reason ?? text });
    if (reason) reasons[factor] = reason;
  };
  const ratio = p10Usd > 0 && sizeUsd > 0 ? sizeUsd / p10Usd : p10Usd === 0 ? Infinity : null;
  add('size_vs_p10', ratio === null ? 0 : 1 - ratio,
    ratio === Infinity ? `${money(sizeUsd)} exceeds a P10 capacity of $0.` : ratio === null ? '' : `${money(sizeUsd)} is ${Math.round(ratio * 100)}% of the P10 capacity.`,
    ratio === null ? 'P10 capacity is unavailable for this market.' : null);
  const expected = upperImpactPct(impact, sizeUsd);
  add('impact', expected === null ? 0 : 1 - expected / maxLossPct,
    expected === null ? '' : `Realized impact up to ${expected}% for the full size${impact.fit ? ` (95% bound, ${impact.fit} fit)` : ''} against a ${maxLossPct}% budget.`,
    expected === null ? 'The impact coefficient is unavailable, so slippage is not scored.' : null);
  const top1 = sellDominance?.top1;
  add('dominance', Number.isFinite(top1) ? 1 - linear(top1, 0.8, 0.2) : 0,
    Number.isFinite(top1) ? `One wallet made ${Math.round(top1 * 100)}% of top-trader sells.` : '',
    Number.isFinite(top1) ? null : 'Top-trader sell dominance is unavailable.');
  const change = holdersTrend?.changePct;
  add('holders', Number.isFinite(change) ? 1 - linear(-change, 10, 2) : 0,
    Number.isFinite(change) ? `Holders ${holdersTrend.direction} (${change}%) over ${holdersTrend.days} days.` : '',
    Number.isFinite(change) ? null : 'Holder trend is unavailable.');
  const poolShare = concentration?.largestPoolShare;
  add('concentration', Number.isFinite(poolShare) ? 1 - linear(poolShare, 1, 0.5) : 0,
    Number.isFinite(poolShare) ? `Largest pool holds ${Math.round(poolShare * 100)}% of volume.` : '',
    Number.isFinite(poolShare) ? null : 'Pool concentration is unavailable.');
  add('stampede', stampede ? 1 - stampede.score : 0,
    stampede ? { calm: 'Selling pressure is calm.', elevated: 'Selling pressure is elevated.', stampede: 'A sell stampede is under way.' }[stampede.level] ?? '' : '',
    stampede ? null : 'Stampede pressure is unavailable.');
  let value = contributions.reduce((sum, item) => sum + item.points, 0);
  if (blocked) value = Math.min(value, BLOCKED_SCORE_CAP);
  return {
    value: { value, band: BANDS.find(([floor]) => value >= floor)[1], contributions, calibration },
    reasons,
  };
}

// Live Proof rows: purchases that fit under the outage P10 are predicted to sell back within 1% of their mark.
export function calibrateFromProof(rows) {
  const fits = (rows ?? []).filter(row => row?.assessment?.outageP10Usd !== null && row?.assessment?.outageP10Usd !== undefined &&
    row.positionUsd > 0 && row.quote?.outputUsdc > 0 && row.positionUsd <= row.assessment.outageP10Usd);
  const within = fits.filter(row => (row.positionUsd - row.quote.outputUsdc) / row.positionUsd * 100 <= 1).length;
  return {
    source: 'Live Proof',
    samples: fits.length,
    withinBandShare: fits.length ? round(within / fits.length, 2) : null,
    note: 'Share of real purchases that fit under the outage P10 and whose immediate Jupiter sell-back quote stayed within 1% of their mark.',
  };
}
