import { HORIZONS, HOUR } from './markets.js';
import { analyze, getPoolHistory } from './model.js';

const MAX_CANDLE_AGE_HOURS = 6;

export function compareExitScenarios(market, { size, share }) {
  const history = getPoolHistory(market);
  return {
    baseline: analyze(market, { size, share, removeTop: false }, history),
    outage: analyze(market, { size, share, removeTop: true }, history),
    history,
  };
}

function decisionFor(capacity, input, data) {
  if (data.needsRefresh) {
    return {
      status: 'refresh_data',
      label: 'Refresh market data',
      reason: 'A live refresh is needed before assessing the position.',
    };
  }
  if (data.missingPools || capacity.baselineP10Usd === null || capacity.outageP10Usd === null) {
    return {
      status: 'insufficient_data',
      label: 'Insufficient history',
      reason: 'The selected horizon needs usable baseline and outage history for all selected pools.',
    };
  }
  if (input.size > capacity.baselineP10Usd) {
    return {
      status: 'reduce_size_or_extend_window',
      label: 'Reduce size or extend window',
      reason: 'The baseline P10 capacity falls below the position value.',
    };
  }
  if (input.size > capacity.outageP10Usd) {
    return {
      status: 'pool_dependent',
      label: 'Depends on the largest pool',
      reason: 'The position fits at baseline P10. Capacity falls below the position when the largest pool is removed.',
    };
  }
  return {
    status: 'fits_under_stress',
    label: 'Fits the outage scenario',
    reason: 'The position fits at P10 in both the baseline and largest-pool outage scenarios.',
  };
}

export function marketSource(market, observedPools, now = Date.now()) {
  const latestHourEnd = market.latestHourEnd * 1000;
  const candleAge = now - latestHourEnd;
  const source = {
    provider: market.provider,
    capturedAt: market.capturedAt,
    latestCandleEnd: Number.isFinite(latestHourEnd) && latestHourEnd > 0 ? new Date(latestHourEnd).toISOString() : null,
    candleAgeHours: Number.isFinite(candleAge) && candleAge >= 0 ? candleAge / (HOUR * 1000) : null,
    fromSavedSnapshot: Boolean(market.isSnapshot),
    missingPools: market.pools.length - observedPools,
  };
  source.needsRefresh = source.fromSavedSnapshot || source.candleAgeHours === null ||
    source.candleAgeHours > MAX_CANDLE_AGE_HOURS;
  return source;
}

export function assessExit(market, input, scenarios = compareExitScenarios(market, input), now = Date.now()) {
  if (!HORIZONS.includes(input.hours)) throw new RangeError('Use a 1h, 6h, 24h, or 72h horizon.');
  const { baseline, outage } = scenarios;
  const source = marketSource(market, baseline.observedPools, now);

  const horizons = baseline.horizons.map((item, index) => {
    const stress = outage.horizons[index];
    return {
      hours: item.hours,
      baselineP10Usd: item.p10,
      outageP10Usd: stress.p10,
      baselineCoverage: item.coverage,
      outageCoverage: stress.coverage,
      baselineSamples: item.samples,
      outageSamples: stress.samples,
      baselineObservedFit: item.fit,
      outageObservedFit: stress.fit,
    };
  });
  const targetWindow = horizons.find(window => window.hours === input.hours);
  const verdict = decisionFor(targetWindow, input, source);
  const usable = !source.needsRefresh && source.missingPools === 0;
  const bothAvailable = targetWindow.baselineP10Usd !== null && targetWindow.outageP10Usd !== null;
  const stressedBudgetUsd = usable && bothAvailable ? Math.min(targetWindow.baselineP10Usd, targetWindow.outageP10Usd) : null;
  const firstStressFit = usable ? horizons.find(window => (
    window.baselineP10Usd !== null && window.outageP10Usd !== null &&
    input.size <= Math.min(window.baselineP10Usd, window.outageP10Usd)
  )) : null;

  return {
    policyVersion: 1,
    ...verdict,
    positionUsd: input.size,
    participationPct: input.share * 100,
    targetWindow,
    stressedBudgetUsd,
    shortfallUsd: stressedBudgetUsd === null ? null : Math.max(0, input.size - stressedBudgetUsd),
    earliestStressFitHours: firstStressFit?.hours ?? null,
    removedPool: baseline.top ? {
      address: baseline.top.address,
      dex: baseline.top.dex,
      volumeShare: baseline.topShare,
    } : null,
    horizons,
    source,
  };
}
