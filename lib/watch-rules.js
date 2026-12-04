import { assessExit } from '../public/decision.js';
import { getMarket, PublicError } from './data.js';
import { buildExitPlan, planSummary } from './exit-plan.js';
import { getQuoteLadder } from './ladder.js';

const P10_DROP_SHARE = 0.25;

function errorMessage(error, fallback) {
  return error instanceof PublicError ? error.message : fallback;
}

export async function evaluateWatch(plan, { loadMarket = getMarket, loadLadder = getQuoteLadder, loadPlan = buildExitPlan } = {}) {
  const [market, ladder, exitPlan] = await Promise.allSettled([
    Promise.resolve().then(() => loadMarket(plan.mint)),
    plan.maxGapBps === null ? null : Promise.resolve().then(() => loadLadder(plan.mint, plan.positionUsd, { expanded: false })),
    Promise.resolve().then(() => loadPlan(plan.mint, { sizeUsd: plan.positionUsd })),
  ]);
  const checkedAt = new Date().toISOString();
  let capacity;
  if (market.status === 'fulfilled') {
    const assessment = assessExit(market.value, {
      size: plan.positionUsd, share: plan.participationPct / 100, hours: plan.horizonHours,
    });
    const cap = assessment.stressedBudgetUsd;
    capacity = {
      status: cap === null ? 'unknown' : cap < plan.positionUsd ? 'breached' : 'ok',
      p10Usd: cap,
      thresholdUsd: plan.positionUsd,
      marketStatus: assessment.status,
      reason: cap === null ? assessment.reason : cap < plan.positionUsd
        ? 'Outage P10 capacity is below the saved position.' : 'Outage P10 capacity covers the saved position.',
      provider: assessment.source.provider,
      marketCapturedAt: assessment.source.capturedAt,
      latestCandleEnd: assessment.source.latestCandleEnd,
      removedPool: assessment.removedPool,
    };
  } else {
    capacity = {
      status: 'unknown', p10Usd: null, thresholdUsd: plan.positionUsd,
      reason: errorMessage(market.reason, 'Market history could not be loaded.'),
    };
  }

  let quote = { status: 'disabled', reason: 'This plan tracks capacity only.' };
  if (plan.maxGapBps !== null) {
    const samples = ladder.status === 'fulfilled' ? ladder.value.samples : [];
    const order = samples.find(item => item.sizeUsd === plan.positionUsd);
    const anchor = samples.find(item => item.sizeUsd === ladder.value?.referenceSizeUsd);
    const gapBps = order?.gapBps ?? null;
    quote = {
      status: gapBps === null ? 'unknown' : gapBps > plan.maxGapBps ? 'breached' : 'ok',
      gapBps,
      thresholdBps: plan.maxGapBps,
      referenceSizeUsd: anchor?.sizeUsd ?? null,
      outputUsdc: order?.quote?.outputUsdc ?? null,
      quoteAt: order?.quote?.receivedAt ?? null,
      referenceQuoteAt: anchor?.quote?.receivedAt ?? null,
      reason: gapBps === null ? order?.error ?? anchor?.error ??
        errorMessage(ladder.reason, 'A comparable small-order quote is unavailable.')
        : gapBps > plan.maxGapBps ? 'The quoted price per token fell below your tolerance.' : 'The quoted price per token is within tolerance.',
      provider: 'Jupiter Swap V2',
    };
  }

  const rules = [capacity.status, quote.status];
  const status = rules.includes('breached') ? 'alert' : rules.includes('unknown') ? 'data_unavailable' : 'within_limits';
  return { checkedAt, status, capacity, quote, plan: exitPlan.status === 'fulfilled' ? planSummary(exitPlan.value) : null };
}

// Webhook triggers: verdict, Exit Score band or stampede level changed, or P10 fell more than 25% below its reference.
// The P10 reference only moves up or resets after a drop fired, so a slow slide still triggers once it adds up.
export function planChanges(previous, current) {
  if (!current) return { state: previous, changes: [] };
  const state = { ...current, p10Ref: previous?.p10Ref ?? current['capacity.p10Usd'] };
  const changes = [];
  if (previous) {
    for (const field of ['verdict', 'exitScore.band', 'stampede.level']) {
      if (current[field] !== null && previous[field] !== undefined && previous[field] !== current[field]) {
        changes.push({ field, from: previous[field], to: current[field] });
      }
    }
  }
  const p10 = current['capacity.p10Usd'];
  const reference = state.p10Ref;
  if (p10 !== null && reference !== null && reference !== undefined) {
    if (p10 < reference * (1 - P10_DROP_SHARE)) {
      changes.push({ field: 'capacity.p10Usd', from: reference, to: p10 });
      state.p10Ref = p10;
    } else if (p10 > reference) state.p10Ref = p10;
  } else if (p10 !== null) state.p10Ref = p10;
  return { state, changes };
}

export function watchTransitions(previous, current) {
  const known = { ...previous };
  const events = [];
  for (const rule of ['capacity', 'quote']) {
    const check = current[rule];
    if (check.status !== 'ok' && check.status !== 'breached') continue;
    if (check.status === 'breached' && known[rule] !== 'breached') {
      events.push({ rule, type: 'breached', at: current.checkedAt, details: check });
    } else if (check.status === 'ok' && known[rule] === 'breached') {
      events.push({ rule, type: 'recovered', at: current.checkedAt, details: check });
    }
    known[rule] = check.status;
  }
  return { known, events };
}
