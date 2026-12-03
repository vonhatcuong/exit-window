import { HORIZONS, HOUR } from './markets.js';
import { marketSource } from './decision.js';
import { getPoolHistory, percentile } from './model.js';

const TAIL_PERCENTILE = 0.1;
const hasMark = mark => Number.isFinite(mark) && mark > 0;

function lossPerToken(entry, close, input) {
  return Math.max(0, entry - close) + close * input.costBps / 10_000;
}

function sampleCap(steps, entry, input, volumeKey) {
  let volumeUnits = 0;
  let sizedUnits = 0;
  let lossAtFullCapacity = 0;
  for (const step of steps) {
    if (step[volumeKey] === 0) continue;
    const units = step[volumeKey] * input.share / step.closeUsd;
    const unitLoss = lossPerToken(entry, step.closeUsd, input);
    volumeUnits += units;
    if (lossAtFullCapacity <= input.lossBudgetUsd) {
      const affordable = unitLoss ? (input.lossBudgetUsd - lossAtFullCapacity) / unitLoss : Infinity;
      sizedUnits += Math.min(units, affordable);
    }
    lossAtFullCapacity += units * unitLoss;
  }
  return { sizeUsd: sizedUnits * entry, volumeOnlyUsd: volumeUnits * entry };
}

function summarize(samples, input, key) {
  const capacities = samples.map(sample => sample[key]);
  const sizes = capacities.map(capacity => capacity.sizeUsd);
  const passing = input.positionUsd == null ? null : sizes.filter(size => size >= input.positionUsd).length;
  return {
    p10SizeUsd: percentile(sizes, TAIL_PERCENTILE),
    p10VolumeOnlyUsd: percentile(capacities.map(capacity => capacity.volumeOnlyUsd), TAIL_PERCENTILE),
    passingWindows: passing,
    observedPassRate: passing === null ? null : passing / samples.length,
  };
}

function replayPosition(sample, input, market) {
  const requestedUsd = input.positionUsd ?? sample.outage.sizeUsd;
  const targetUnits = requestedUsd / sample.entry;
  let remaining = targetUnits;
  let adverseCostUsd = 0;
  let receivedUsd = 0;
  const rows = [];
  for (const step of sample.steps) {
    const offered = step.outageVolume === 0 ? 0 : step.outageVolume * input.share / step.closeUsd;
    const units = Math.min(remaining, offered);
    if (units > 0) {
      remaining -= units;
      adverseCostUsd += units * lossPerToken(sample.entry, step.closeUsd, input);
      receivedUsd += units * step.closeUsd * (1 - input.costBps / 10_000);
    }
    rows.push({
      hourEnd: new Date((step.time + HOUR) * 1000).toISOString(),
      markUsd: step.closeUsd,
      markPool: step.markPool,
      volumeUsd: step.outageVolume,
      soldTokens: units,
      adverseCostUsd,
    });
  }
  return {
    start: new Date(market.timeline[sample.start] * 1000).toISOString(),
    end: new Date((sample.steps.at(-1).time + HOUR) * 1000).toISOString(),
    referenceEntryUsd: sample.entry,
    requestedUsd,
    filledShare: targetUnits > 0 ? 1 - remaining / targetUnits : 1,
    adverseCostUsd,
    modelProceedsUsd: receivedUsd,
    firstBudgetBreach: rows.find(row => row.adverseCostUsd - input.lossBudgetUsd > 1e-8)?.hourEnd ?? null,
    rows,
  };
}

export function sizeExit(market, input, history = getPoolHistory(market), now = Date.now()) {
  if (!HORIZONS.includes(input.hours) ||
      !Number.isFinite(input.share) || input.share < 0.01 || input.share > 0.2 ||
      !Number.isFinite(input.lossBudgetUsd) || input.lossBudgetUsd < 0 || input.lossBudgetUsd > 10_000_000 ||
      !Number.isFinite(input.costBps) || input.costBps < 0 || input.costBps > 500 ||
      (input.positionUsd != null && (!Number.isFinite(input.positionUsd) || input.positionUsd <= 0))) {
    throw new RangeError('Enter a supported horizon, participation rate and loss budget.');
  }

  const source = marketSource(market, history.observedPools, now);
  const possibleWindows = Math.max(0, history.hourly.length - input.hours);
  const sampleHours = history.hourly.map((hour, index) => {
    const mark = market.hourlyMarks?.[index];
    return { ...hour, closeUsd: mark?.closeUsd ?? null, markPool: mark?.pool ?? null };
  });
  const samples = [];
  for (let start = 1; start <= possibleWindows; start++) {
    const entry = sampleHours[start - 1].closeUsd;
    if (!hasMark(entry)) continue;
    const steps = sampleHours.slice(start, start + input.hours);
    const complete = steps.every((step, index) => (
      step.time === sampleHours[start - 1].time + (index + 1) * HOUR &&
      Number.isFinite(step.volume) && (step.volume === 0 || hasMark(step.closeUsd))
    ));
    if (!complete) continue;
    samples.push({
      start, entry, steps,
      baseline: sampleCap(steps, entry, input, 'volume'),
      outage: sampleCap(steps, entry, input, 'outageVolume'),
    });
  }

  const coverage = possibleWindows ? samples.length / possibleWindows : 0;
  const status = source.needsRefresh ? 'refresh_data'
    : source.missingPools || samples.length < 30 || coverage < 0.8 ? 'insufficient_data' : 'ready';
  const ordered = status === 'ready' ? [...samples].sort((a, b) => a.outage.sizeUsd - b.outage.sizeUsd || b.start - a.start) : [];
  const witness = ordered.length ? ordered[Math.ceil(ordered.length * TAIL_PERCENTILE) - 1] : null;

  return {
    policyVersion: 1,
    status,
    input: { ...input, positionUsd: input.positionUsd ?? null },
    coverage,
    samples: samples.length,
    possibleWindows,
    baseline: witness ? summarize(samples, input, 'baseline') : null,
    outage: witness ? summarize(samples, input, 'outage') : null,
    removedPool: history.top ? { address: history.top.address, dex: history.top.dex, volumeShare: history.topShare } : null,
    replay: witness ? replayPosition(witness, input, market) : null,
    source,
  };
}
