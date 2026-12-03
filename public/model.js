import { HOUR, HORIZONS } from './markets.js';

export function percentile(values, p) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}

export function rollingCapacity(hourly, hours, share) {
  let sum = 0;
  let missing = 0;
  return hourly.map((hour, index) => {
    sum += hour.volume ?? 0;
    if (hour.volume === null) missing++;
    if (index >= hours) {
      const expired = hourly[index - hours].volume;
      sum -= expired ?? 0;
      if (expired === null) missing--;
    }
    return {
      end: hour.time + HOUR,
      value: index + 1 >= hours && missing === 0 ? Math.max(sum, 0) * share : null,
    };
  });
}

export function combinePools(pools, timeline) {
  return timeline.map((time, index) => {
    const volumes = pools.map(pool => pool.volumes[index]);
    const complete = volumes.every(Number.isFinite);
    return { time, volume: complete ? volumes.reduce((sum, value) => sum + value, 0) : null };
  });
}

export function getPoolHistory(market) {
  const ranked = market.pools.filter(pool => pool.volumes.some(Number.isFinite));
  const common = combinePools(ranked, market.timeline);
  const contributions = new Map(ranked.map(pool => [
    pool.address,
    common.reduce((sum, hour, index) => hour.volume === null ? sum : sum + pool.volumes[index], 0),
  ]));
  const top = [...ranked].sort((a, b) => contributions.get(b.address) - contributions.get(a.address))[0] ?? null;
  const hourly = common.map((hour, index) => ({
    time: hour.time,
    volume: ranked.length ? hour.volume : null,
    outageVolume: !top || hour.volume === null ? null : Math.max(0, hour.volume - top.volumes[index]),
  }));
  const total = [...contributions.values()].reduce((sum, value) => sum + value, 0);
  return {
    hourly, top, contributions,
    topShare: total && top ? contributions.get(top.address) / total : null,
    observedPools: ranked.length,
    baselineCoverage: hourly.length ? hourly.filter(hour => hour.volume !== null).length / hourly.length : 0,
  };
}

export function analyze(market, { size, share, removeTop }, history = getPoolHistory(market)) {
  const { hourly: historyHours, ...poolStats } = history;
  const hourly = removeTop ? historyHours.map(hour => ({ time: hour.time, volume: hour.outageVolume })) : historyHours;
  const horizons = HORIZONS.map(hours => {
    const series = rollingCapacity(hourly, hours, share).slice(hours - 1);
    const values = series.map(point => point.value).filter(Number.isFinite);
    const coverage = series.length ? values.length / series.length : 0;
    const supported = coverage >= 0.8 && values.length >= 30;
    const p10 = supported ? percentile(values, 0.1) : null;
    const median = supported ? percentile(values, 0.5) : null;
    const fit = supported ? values.filter(value => value >= size).length / values.length : null;
    return { hours, series, coverage, samples: values.length, p10, median, fit };
  });
  return {
    ...poolStats,
    horizons,
    firstFit: horizons.find(horizon => horizon.p10 !== null && horizon.p10 >= size) ?? null,
  };
}
