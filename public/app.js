import './shell.js';
import { FEATURES, HORIZONS, MARKETS, SOLANA_MINT_PATTERN, USDC, marketMint, marketPath, marketRoute } from './markets.js';
import { featureList } from './features.js';
import { api, requireSession } from './session.js';
import { drawChart } from './chart.js';
import { assessExit, compareExitScenarios } from './decision.js';
import { sizeExit } from './sizing.js';
import { createMarketWorkflow } from './market-workflow.js';
import { attachTerms } from './terms.js';
import { renderInsights } from './insights.js';
import { renderProofStrip } from './live-proof-summary.js';
import { exitPlanView } from './exit-plan-view.js';
import { renderCapacity, renderImpactCurve, renderLadderGap, renderScore, renderTiming, renderVerdict } from './exit-plan-render.js';
import { money, percent as percentText, points } from './format.js';
import { historyLine } from './history-line.js';

const el = id => document.getElementById(id);
const select = el('market');
const sizeInput = el('size');
const shareInput = el('share');
const planHorizon = el('plan-horizon');
const outageInput = el('outage');
const chart = el('chart');
const tooltip = el('chart-tooltip');
const dialog = el('method-dialog');
const sizingBudget = el('sizing-budget');
const sizingHours = el('sizing-hours');
const sizingCost = el('sizing-cost');
const workflow = createMarketWorkflow();

const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat('en-US', { style: 'percent', maximumFractionDigits: 0 });
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 5 });
const compact = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', notation: 'compact', maximumFractionDigits: 1,
});
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const stamp = new Intl.DateTimeFormat('en', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
});

let data = null;
let marketRequest;
let requestedMint;
let quoteRequest;
let selectedHours = Number(planHorizon.value);
let chartScenarios = null;
let chartBounds = null;
let sizingResult = null;

const insightTargets = {
  panel: el('insights-panel'), grid: el('insights-grid'), stamp: el('insights-stamp'),
  blockers: el('blockers-panel'), blockersList: el('blockers-list'), blockersCount: el('blockers-count'),
  blockersEmpty: el('blockers-empty'), sellShare: el('sell-share-hint'),
  caption: el('insights-caption'), attribution: el('insights-attribution'),
};
const FIXTURE_MODE = new URLSearchParams(location.search).get('fixture') === '1';
const verdictSize = el('verdict-size-input');
const features = featureList();
let currentFeature = FEATURES[0];
// The account's saved defaults; these stand in until they load and when accounts are off.
let userSettings = { defaultSizeUsd: 5000, maxLossPct: 3, participationPct: 5, horizonHours: 24, webhookUrl: '' };
let planRequest;
let planKey = '';
let planTimer;
let proofPayload = null;

/* ---------- Markets home / market view switch ---------- */
function setView(view) {
  document.body.dataset.view = view;
  if (view === 'home') document.title = 'Markets · Exit Window';
}

function loadHome() {
  setView('home');
  el('preset-markets').replaceChildren(...MARKETS.map(market => {
    const link = node('a', 'preset-market');
    link.href = marketPath(market.mint);
    link.dataset.mint = market.mint;
    link.append(node('strong', '', market.symbol), node('span', 'muted', market.name), node('span', 'preset-open', 'Open'));
    return link;
  }));
  el('home-feature-list').replaceChildren(...features.map(feature => {
    const item = node('li', 'feature-item');
    const card = node('div', 'feature-link');
    card.append(node('span', 'feature-index', String(feature.step).padStart(2, '0')), node('h3', '', feature.label),
      node('p', 'feature-question', feature.question), node('p', 'muted', feature.text));
    item.append(card);
    return item;
  }));
}

/* ---------- Exit plan (verdict, score, capacity, timing, impact, ladder gap, blink) ---------- */
function setPlanAvailable(available) {
  for (const section of document.querySelectorAll('[data-needs="exit-plan"]')) section.hidden = !available;
  el('verdict-skeleton').hidden = true;
  el('actions-panel').hidden = !data;
}

function renderPlan(plan, { sample = false } = {}) {
  const view = exitPlanView(plan, { origin: location.origin });
  if (!view) return setPlanAvailable(false);
  setPlanAvailable(true);
  renderVerdict(el('verdict-banner'), view.verdict, { sizeInput: verdictSize });
  el('verdict-sample').hidden = !sample;
  el('verdict-attribution').href = view.attribution.url;
  el('verdict-attribution').textContent = view.attribution.text;
  renderScore(el('score-body'), view.score);
  renderCapacity(el('capacity-body'), view.capacity);
  el('capacity-range').textContent = view.capacity.ok
    ? `${view.capacity.windowDays ?? '—'}d · ${percentText(view.capacity.participationShare)} participation` : '—';
  renderTiming(el('timing-body'), view.timing);
  renderImpactCurve(el('impact-body'), view.impact);
  el('impact-range').textContent = '1-minute data';
  renderLadderGap(el('ladder-model-body'), view.ladder, view.impact);
  renderToolLinks(view);
  el('ladder-model').hidden = !view.ladder.ok;
  const blink = el('blink-card');
  blink.hidden = false;
  blink.dataset.disabled = String(!view.blink.enabled);
  el('blink-label').textContent = view.blink.label;
  el('blink-caption').textContent = view.blink.reason ?? 'Opens dial.to; Jupiter builds the transaction, your wallet signs it.';
  const link = el('blink-link');
  if (view.blink.enabled) {
    link.href = view.blink.url;
    link.removeAttribute('aria-disabled');
    link.tabIndex = 0;
  } else {
    link.href = '#';
    link.setAttribute('aria-disabled', 'true');
    link.tabIndex = -1;
  }
}

async function loadExitPlan(mint, size) {
  planRequest?.abort();
  const controller = new AbortController();
  planRequest = controller;
  el('verdict-skeleton').hidden = !el('verdict-banner').hidden;
  try {
    const response = await api(`/api/exit-plan?${new URLSearchParams({ mint, size, maxLossPct: userSettings.maxLossPct })}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 404 && FIXTURE_MODE) {
      const { exitPlanJup } = await import('./dev-fixtures.js');
      renderPlan({ ...exitPlanJup, mint, sizeUsd: size }, { sample: true });
      return;
    }
    if (!response.ok) {
      setPlanAvailable(false);
      return;
    }
    renderPlan(await response.json());
  } catch (error) {
    if (!controller.signal.aborted) setPlanAvailable(false);
  } finally {
    if (planRequest === controller) {
      planRequest = undefined;
      el('verdict-skeleton').hidden = true;
    }
  }
}

function schedulePlan() {
  const { size } = settings();
  if (!data || size === null) return;
  const key = `${data.token.mint}:${size}`;
  if (key === planKey) return;
  planKey = key;
  clearTimeout(planTimer);
  planTimer = setTimeout(() => loadExitPlan(data.token.mint, size), 350);
}

function setLoading(loading) {
  el('check-exit').dataset.loading = String(loading);
  el('check-exit-label').textContent = loading ? 'Loading pool history…' : 'Check exit';
  el('analysis-skeleton').hidden = !loading;
  el('plan-skeleton').hidden = !loading;
}

function applyParticipation(value) {
  shareInput.value = String(value);
  render();
  shareInput.focus();
}
const shortMoney = value => value === null ? '—' : compact.format(value);
const formatTime = seconds => `${stamp.format(seconds * 1000)} UTC`;

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

for (const market of MARKETS) select.add(new Option(`${market.symbol} · ${market.name}`, market.mint));
select.add(new Option('Custom token mint', 'custom'));

function selectHorizon(hours) {
  selectedHours = hours;
  planHorizon.value = String(hours);
  render();
}

const cards = new Map(HORIZONS.map(hours => {
  const button = node('button', 'horizon');
  button.type = 'button';
  button.append(node('span'), node('strong'), node('span'));
  button.addEventListener('click', () => selectHorizon(hours));
  el('horizons').append(button);
  return [hours, button];
}));

function parseUsd(raw) {
  const trimmed = String(raw ?? '').trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(trimmed)) return null;
  const amount = Number(trimmed.replaceAll(',', ''));
  return amount >= 100 && amount <= 10_000_000 ? amount : null;
}

function syncSizePresets(container, amount) {
  if (!container) return;
  for (const button of container.querySelectorAll('[data-size-preset]')) {
    button.setAttribute('aria-pressed', String(amount !== null && Number(button.dataset.sizePreset) === amount));
  }
}

function settings() {
  return {
    size: parseUsd(sizeInput.value),
    share: Number(shareInput.value) / 100,
    removeTop: outageInput.checked,
  };
}

function resetQuote() {
  quoteRequest?.abort();
  quoteRequest = undefined;
  el('quote-result').hidden = true;
  el('quote-button').textContent = 'Get Jupiter quote';
}

async function json(url, signal) {
  const response = await api(url, { signal });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error ?? 'Request failed.');
  return payload;
}

function emptyPools(message) {
  const row = node('tr');
  const cell = node('td', 'table-empty', message);
  cell.colSpan = 4;
  row.append(cell);
  el('pool-rows').replaceChildren(row);
}

// How much history is stored for this token. The line is extra: any failure hides it.
async function showHistory(mint, signal) {
  const line = el('history-line');
  try {
    const response = await api(`/api/history?${new URLSearchParams({ mint })}`, { signal });
    if (!response.ok) throw new Error('History is unavailable.');
    const summary = await response.json();
    if (signal.aborted) return;
    line.textContent = historyLine(summary);
    line.hidden = false;
  } catch {
    if (!signal.aborted) line.hidden = true;
  }
}

async function loadMarket(mint, navigate = false) {
  if (navigate && SOLANA_MINT_PATTERN.test(mint) && mint !== USDC && marketMint(location.pathname) !== mint) {
    history.pushState(null, '', marketPath(mint, currentFeature));
  }
  requestedMint = mint;
  setView('market');
  showFeature(currentFeature);
  renderToolLinks(null);
  marketRequest?.abort();
  const controller = new AbortController();
  marketRequest = controller;
  resetQuote();
  data = null;
  planKey = '';
  planRequest?.abort();
  clearTimeout(planTimer);
  setPlanAvailable(false);
  el('verdict-skeleton').hidden = false;
  workflow.clear();
  sizingResult = null;
  chartScenarios = null;
  chartBounds = null;
  tooltip.hidden = true;
  el('analysis').setAttribute('aria-busy', 'true');
  el('results').hidden = true;
  el('decision-panel').hidden = true;
  el('sizing-panel').hidden = true;
  el('replay-unavailable').hidden = false;
  el('check-exit').disabled = true;
  setLoading(true);
  renderInsights(insightTargets, null);
  el('history-line').hidden = true;
  el('retry-market').hidden = true;
  el('export').disabled = true;
  el('quote-button').disabled = true;
  el('pool-count').textContent = '—';
  el('date-range').textContent = '28-day lookback';
  el('pool-caption').textContent = 'Direct token / USDC pools on Solana.';
  const market = MARKETS.find(item => item.mint === mint);
  el('pair').textContent = market ? `${market.symbol} / USDC` : 'Token / USDC';
  const status = el('market-status');
  status.className = 'state-message';
  status.textContent = 'Loading Solana pool history…';
  status.hidden = false;
  emptyPools('Loading pools…');
  try {
    const payload = await json(`/api/market?${new URLSearchParams({ mint })}`, controller.signal);
    if (controller.signal.aborted) return;
    data = payload;
    const usingCoinGecko = data.provider.startsWith('CoinGecko');
    el('source-name').textContent = usingCoinGecko ? 'Data by CoinGecko' : 'On-chain data from GeckoTerminal';
    el('source-link').href = usingCoinGecko ? 'https://www.coingecko.com/en/api' : 'https://www.geckoterminal.com/';
    el('source-link').title = data.provider;
    el('pair').textContent = `${data.token.symbol} / USDC`;
    el('date-range').textContent = `${shortDate.format(data.timeline[0] * 1000)} – ${shortDate.format(data.latestHourEnd * 1000)}`;
    el('date-range').title = `Last completed candle ended ${formatTime(data.latestHourEnd)}`;
    el('results').hidden = false;
    setLoading(false);
    if (FIXTURE_MODE && data.insights?.topTraders === undefined) {
      const { insightsV2Jup } = await import('./dev-fixtures.js');
      data.insights = insightsV2Jup;
    }
    renderInsights(insightTargets, data.insights, { onUseHint: applyParticipation });
    render();
    updateTitle();
    void showHistory(mint, controller.signal);
  } catch (error) {
    if (controller.signal.aborted) return;
    setLoading(false);
    el('verdict-skeleton').hidden = true;
    status.classList.add('error');
    status.textContent = error.message;
    el('retry-market').hidden = false;
    emptyPools('Pool history unavailable.');
    updateUnavailableWorkflow();
  } finally {
    if (marketRequest === controller) el('analysis').setAttribute('aria-busy', 'false');
  }
}

function updateUnavailableWorkflow() {
  if (!SOLANA_MINT_PATTERN.test(requestedMint ?? '') || requestedMint === USDC) return;
  const mint = requestedMint;
  const symbol = MARKETS.find(market => market.mint === mint)?.symbol ?? `${mint.slice(0, 4)}…${mint.slice(-4)}`;
  workflow.update({ market: { token: { mint, symbol } }, ...settings(), decision: null });
}

function renderPools(result, removeTop) {
  const total = [...result.contributions.values()].reduce((sum, value) => sum + value, 0);
  el('pool-count').textContent = `${result.observedPools} tracked`;
  el('pool-caption').textContent = `Direct ${data.token.symbol} / USDC pools · ${data.matchedPools} found among top pools`;
  const rows = data.pools.map(pool => {
    const row = node('tr');
    const source = node('td');
    const link = node('a', '', pool.dex);
    link.href = `https://www.geckoterminal.com/solana/pools/${pool.address}`;
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = pool.address;
    source.append(link, node('span', 'address', `${pool.address.slice(0, 4)}…${pool.address.slice(-4)}`));
    const fraction = total && result.contributions.has(pool.address) ? result.contributions.get(pool.address) / total : null;
    const share = node('td', '', fraction === null ? '—' : percent.format(fraction));
    if (fraction !== null) {
      const progress = node('span', 'share-bar');
      const bar = node('i');
      progress.setAttribute('aria-hidden', 'true');
      bar.style.width = `${fraction * 100}%`;
      progress.append(bar);
      share.append(progress);
    }
    const isTop = pool === result.top;
    const offline = pool.error || (isTop && removeTop);
    const state = node('span', offline ? 'pool-state offline' : 'pool-state',
      pool.error ? 'Missing history' : offline ? 'Offline' : isTop ? 'Largest' : 'Included');
    const stateCell = node('td');
    stateCell.append(state);
    row.append(source, share, node('td', '', shortMoney(pool.tvl)), stateCell);
    return row;
  });
  el('pool-rows').replaceChildren(...rows);
}

function renderDecision(config, scenarios) {
  const panel = el('decision-panel');
  panel.hidden = config.size === null;
  const decision = assessExit(data, { ...config, size: config.size ?? Infinity, hours: selectedHours }, scenarios);
  workflow.update({ market: data, size: config.size, share: config.share, decision });
  if (panel.hidden) return;
  panel.dataset.status = decision.status;
  el('decision-horizon').textContent = `· ${selectedHours}h`;
  const pool = decision.removedPool?.dex;
  el('decision-label').textContent = decision.status === 'pool_dependent' && pool
    ? `Depends on ${pool}` : decision.label;
  el('decision-baseline').textContent = money(decision.targetWindow.baselineP10Usd);
  el('decision-outage').textContent = money(decision.targetWindow.outageP10Usd);
  el('decision-outage-name').textContent = pool ? `Without ${pool}` : 'Without largest pool';
  const lines = [decision.reason];
  if (decision.earliestStressFitHours !== null && decision.earliestStressFitHours > selectedHours) {
    lines.push(`First tested window that fits both scenarios: ${decision.earliestStressFitHours}h.`);
  }
  el('decision-summary').textContent = lines.join(' ');
}

function renderSizing(config, history) {
  const status = el('sizing-status');
  const output = el('sizing-results');
  el('sizing-panel').hidden = false;
  el('replay-unavailable').hidden = true;
  output.hidden = true;
  sizingResult = null;
  if (!sizingBudget.value || !sizingBudget.checkValidity() || !sizingCost.value || !sizingCost.checkValidity()) {
    status.textContent = 'Enter a budget from $0 to $10 million and costs from 0 to 500 bps.';
    return;
  }

  const result = sizeExit(data, {
    positionUsd: config.size, share: config.share, hours: Number(sizingHours.value),
    lossBudgetUsd: sizingBudget.valueAsNumber, costBps: sizingCost.valueAsNumber,
  }, history);
  sizingResult = result;
  const coverage = `${result.samples}/${result.possibleWindows} complete windows`;
  status.textContent = result.status === 'refresh_data'
    ? 'A fresh market capture is required to calculate a position limit.'
    : result.source.missingPools ? 'A tracked pool is missing history. The position limit is unavailable.'
    : result.status === 'insufficient_data' ? `Price or volume coverage is insufficient. ${coverage}.`
    : `P10 across ${coverage} · ${percent.format(result.coverage)} coverage`;
  if (result.status !== 'ready') return;

  output.hidden = false;
  const { baseline, outage, replay } = result;
  el('sizing-base').textContent = money(baseline.p10SizeUsd);
  el('sizing-outage').textContent = money(outage.p10SizeUsd);
  el('sizing-base-volume').textContent = `Volume alone supports ${money(baseline.p10VolumeOnlyUsd)} at P10.`;
  el('sizing-outage-volume').textContent = `Volume alone supports ${money(outage.p10VolumeOnlyUsd)} at P10.`;
  el('apply-sizing').disabled = outage.p10SizeUsd < 100;
  el('sizing-fit').textContent = config.size === null ? 'Enter a position above to compare it against both limits.'
    : `${money(config.size)} met the deadline and loss budget in ${percent.format(baseline.observedPassRate)} of baseline windows and ${percent.format(outage.observedPassRate)} during the outage.`;
  const breach = replay.firstBudgetBreach
    ? ` Budget first exceeded ${formatTime(Date.parse(replay.firstBudgetBreach) / 1000)}.` : '';
  el('replay-summary').textContent = `Starting ${formatTime(Date.parse(replay.start) / 1000)}, removing ${result.removedPool.dex}. ${percent.format(replay.filledShare)} of ${money(replay.requestedUsd)} sold in the model with ${money(replay.adverseCostUsd)} adverse cost.${breach}`;
  const rows = replay.rows.map(step => {
    const row = node('tr');
    row.append(node('td', '', stamp.format(Date.parse(step.hourEnd))));
    const mark = node('td');
    if (step.markUsd !== null && step.markPool) {
      const link = node('a', '', price.format(step.markUsd));
      link.href = `https://www.geckoterminal.com/solana/pools/${step.markPool}`;
      link.target = '_blank';
      link.rel = 'noopener';
      mark.append(link);
    } else mark.textContent = '—';
    row.append(mark, node('td', '', formatter.format(step.soldTokens)),
      node('td', '', money(step.adverseCostUsd)));
    return row;
  });
  el('replay-rows').replaceChildren(...rows);
}

function render() {
  const config = settings();
  el('share-value').textContent = percent.format(config.share);
  sizeInput.setAttribute('aria-invalid', String(config.size === null));
  el('size-error').hidden = config.size !== null;
  syncSizePresets(el('plan-size-presets'), config.size);
  el('export').disabled = !data || config.size === null;
  el('check-exit').disabled = !data;
  el('quote-button').disabled = !data || config.size === null || Boolean(quoteRequest);
  if (!data) {
    updateUnavailableWorkflow();
    return;
  }

  const scenarios = compareExitScenarios(data, { ...config, size: config.size ?? Infinity });
  const result = config.removeTop ? scenarios.outage : scenarios.baseline;
  const status = el('market-status');
  const notices = [];
  if (data.isSnapshot) notices.push(`Showing a saved market snapshot from ${formatTime(Date.parse(data.capturedAt) / 1000)}. Live refresh unavailable.`);
  if (Date.now() / 1000 - data.latestHourEnd > 6 * 3600) notices.push(`Latest complete candle ended ${formatTime(data.latestHourEnd)}.`);
  if (result.observedPools < data.pools.length) notices.push('Some selected pools have no hourly data and were excluded.');
  if (result.baselineCoverage < 0.8) notices.push('Tracked pool history has material gaps.');
  status.className = 'state-message market-note';
  status.textContent = notices.join(' ');
  status.hidden = notices.length === 0;

  const hasCapacity = result.horizons.some(item => item.p10 !== null);
  const hasUnknown = result.horizons.some(item => item.p10 === null);
  const first = config.size === null ? null : result.firstFit;
  el('verdict').classList.toggle('none', !first);
  el('verdict-scenario').textContent = config.removeTop
    ? `Earliest fit without ${result.top?.dex ?? 'the largest pool'} at P10`
    : 'Earliest baseline fit at P10';
  el('verdict-main').textContent = config.size === null ? 'Enter a position value'
    : !hasCapacity ? 'Insufficient history'
    : first ? `${first.hours} hours`
    : hasUnknown ? 'No supported fit' : 'No fit within 72h';
  el('verdict-sub').textContent = first
    ? `${money(first.p10)} at P10 · ${percent.format(first.fit)} of sampled windows fit`
    : config.size === null || !hasCapacity ? '' : `P10 capacity falls short of ${money(config.size)}`;
  el('outage-caption').textContent = result.top
    ? `Remove ${result.top.dex}${result.topShare === null ? '' : ` · ${percent.format(result.topShare)} of sampled volume`}.`
    : 'Recalculate with the busiest pool removed.';

  for (const horizon of result.horizons) {
    const card = cards.get(horizon.hours);
    const active = horizon.hours === selectedHours;
    const [label, value, detail] = card.children;
    label.textContent = `${horizon.hours}h window`;
    value.textContent = shortMoney(horizon.p10);
    const fit = horizon.p10 !== null && config.size !== null && horizon.p10 >= config.size;
    detail.textContent = horizon.p10 === null ? 'Insufficient data'
      : config.size === null ? 'P10 capacity'
      : fit ? 'Fits at P10' : 'Below size';
    detail.className = config.size === null || horizon.p10 === null ? '' : fit ? 'fit' : 'shortfall';
    card.title = horizon.p10 === null ? `${horizon.samples} complete windows`
      : `P10: ${money(horizon.p10)} · Median: ${money(horizon.median)}`;
    card.setAttribute('aria-pressed', String(active));
  }

  const index = HORIZONS.indexOf(selectedHours);
  const baseline = scenarios.baseline.horizons[index];
  const outage = scenarios.outage.horizons[index];
  chartScenarios = { baseline: baseline.series, outage: outage.series };
  const outageLabel = result.top ? `Without ${result.top.dex}` : 'Without largest pool';
  el('chart-legend').textContent = `${selectedHours}h baseline`;
  el('outage-legend').textContent = outageLabel;
  el('position-legend').textContent = config.size === null ? 'Position size' : `${money(config.size)} position`;
  el('position-legend').parentElement.hidden = config.size === null;
  el('series-meta').textContent = `Coverage · Baseline ${percent.format(baseline.coverage)} · Outage ${percent.format(outage.coverage)}`;
  chart.setAttribute('aria-label', `${selectedHours}-hour capacity. Baseline P10 ${money(baseline.p10)}. ${outageLabel} P10 ${money(outage.p10)}. Position ${money(config.size)}.`);
  tooltip.hidden = true;
  repaint();
  renderDecision(config, scenarios);
  renderSizing(config, scenarios.history);
  renderPools(result, config.removeTop);
  if (document.activeElement !== verdictSize && config.size !== null) verdictSize.value = formatter.format(config.size);
  schedulePlan();
}

function repaint(activeIndex = null) {
  if (chartScenarios) chartBounds = drawChart(chart, chartScenarios, settings().size, activeIndex);
}

new ResizeObserver(() => repaint()).observe(el('chart-wrap'));
chart.addEventListener('pointermove', event => {
  if (!chartBounds || !chartScenarios) return;
  const { baseline, outage } = chartScenarios;
  const pos = event.clientX - chart.getBoundingClientRect().left;
  const relative = (pos - chartBounds.left) / (chartBounds.right - chartBounds.left);
  const index = Math.round(Math.max(0, Math.min(1, relative)) * (baseline.length - 1));
  const point = baseline[index];
  repaint(index);
  tooltip.textContent = `${formatTime(point.end)} · Baseline ${money(point.value)} · ${el('outage-legend').textContent} ${money(outage[index].value)}`;
  tooltip.hidden = false;
  tooltip.style.left = `${Math.max(0, Math.min(chartBounds.width - tooltip.offsetWidth, pos + 10))}px`;
});
chart.addEventListener('pointerleave', () => {
  tooltip.hidden = true;
  repaint();
});

select.addEventListener('change', () => {
  const custom = select.value === 'custom';
  el('custom-form').hidden = !custom;
  if (custom) el('mint').focus();
  else loadMarket(select.value, true);
});
el('custom-form').addEventListener('submit', event => {
  event.preventDefault();
  if (el('mint').value.trim()) loadMarket(el('mint').value.trim(), true);
});
el('retry-market').addEventListener('click', () => loadMarket(requestedMint));
planHorizon.addEventListener('change', () => selectHorizon(Number(planHorizon.value)));
el('exit-plan').addEventListener('submit', event => {
  event.preventDefault();
  render();
  if (settings().size === null) sizeInput.focus();
  else if (!el('decision-panel').hidden) el('decision-panel').focus();
});
el('watch-plan-link').addEventListener('click', () => {
  el('watch-horizon').value = String(selectedHours);
});
sizeInput.addEventListener('input', () => {
  resetQuote();
  render();
});
sizeInput.addEventListener('blur', () => {
  const { size } = settings();
  if (size !== null) sizeInput.value = formatter.format(size);
});
shareInput.addEventListener('input', render);
outageInput.addEventListener('change', render);
for (const input of [sizingBudget, sizingHours, sizingCost]) {
  input.addEventListener('input', () => {
    if (data) renderSizing(settings());
  });
}
el('apply-sizing').addEventListener('click', () => {
  if (sizingResult?.status !== 'ready') return;
  const cap = Math.min(10_000_000, Math.floor(sizingResult.outage.p10SizeUsd * 100) / 100);
  if (cap < 100) return;
  sizeInput.value = formatter.format(cap);
  resetQuote();
  render();
  sizeInput.focus();
});
el('method-button').addEventListener('click', () => dialog.showModal());
attachTerms();

async function loadProofStrip() {
  const strip = el('proof-strip');
  try {
    const response = await fetch('/api/live-proof', { cache: 'no-store' });
    if (!response.ok) throw new Error('Live proof unavailable');
    proofPayload = await response.json();
    renderProofStrip(strip, proofPayload);
  } catch {
    strip.hidden = true;
  }
}
loadProofStrip();
setInterval(() => {
  if (document.visibilityState === 'visible') loadProofStrip();
}, 60_000);
el('close-method').addEventListener('click', () => dialog.close());
el('method-footer').addEventListener('click', () => dialog.showModal());
if (!('closedBy' in HTMLDialogElement.prototype)) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    const isDialogContent = (
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width
    );
    if (!isDialogContent) dialog.close();
  });
}

el('plan-size-presets').addEventListener('click', event => {
  const button = event.target.closest('[data-size-preset]');
  if (!button) return;
  const amount = Number(button.dataset.sizePreset);
  const formatted = formatter.format(amount);
  sizeInput.value = formatted;
  verdictSize.value = formatted;
  resetQuote();
  render();
});

verdictSize.addEventListener('input', () => {
  sizeInput.value = verdictSize.value;
  resetQuote();
  render();
});
verdictSize.addEventListener('blur', () => {
  const { size } = settings();
  if (size !== null) verdictSize.value = formatter.format(size);
});
el('webhook-open').addEventListener('click', () => {
  setTimeout(() => el('watch-webhook-url').focus({ preventScroll: true }), 0);
});

/* ---------- Home hero form ---------- */
const heroMarket = el('hero-market');
for (const market of MARKETS) heroMarket.add(new Option(`${market.symbol} · ${market.name}`, market.mint));
heroMarket.add(new Option('Custom token mint', 'custom'));
heroMarket.addEventListener('change', () => {
  el('hero-custom').hidden = heroMarket.value !== 'custom';
  if (heroMarket.value === 'custom') el('hero-mint').focus();
});
el('hero-size').addEventListener('input', () => {
  syncSizePresets(el('hero-size-presets'), parseUsd(el('hero-size').value));
});
el('hero-size-presets').addEventListener('click', event => {
  const button = event.target.closest('[data-size-preset]');
  if (!button) return;
  const amount = Number(button.dataset.sizePreset);
  el('hero-size').value = formatter.format(amount);
  el('hero-size-error').hidden = true;
  el('hero-size').setAttribute('aria-invalid', 'false');
  syncSizePresets(el('hero-size-presets'), amount);
});
el('hero-form').addEventListener('submit', event => {
  event.preventDefault();
  const raw = el('hero-size').value.trim();
  const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw);
  const amount = valid ? Number(raw.replaceAll(',', '')) : 0;
  const ok = amount >= 100 && amount <= 10_000_000;
  el('hero-size-error').hidden = ok;
  el('hero-size').setAttribute('aria-invalid', String(!ok));
  if (!ok) return el('hero-size').focus();
  const mint = heroMarket.value === 'custom' ? el('hero-mint').value.trim() : heroMarket.value;
  if (!SOLANA_MINT_PATTERN.test(mint) || mint === USDC) return el('hero-mint').focus();
  sizeInput.value = formatter.format(amount);
  const preset = MARKETS.some(market => market.mint === mint);
  select.value = preset ? mint : 'custom';
  el('custom-form').hidden = preset;
  if (!preset) el('mint').value = mint;
  loadMarket(mint, true);
  scrollTo({ top: 0, behavior: 'auto' });
});

el('export').addEventListener('click', () => {
  const config = settings();
  if (!data || config.size === null) return;
  const scenarios = compareExitScenarios(data, config);
  const result = config.removeTop ? scenarios.outage : scenarios.baseline;
  const audit = {
    provider: data.provider, model: 'Hourly reported USD swap volume × participation rate, nearest-rank P10',
    config, firstFitHours: result.firstFit?.hours ?? null, topPool: result.top?.address ?? null,
    horizons: result.horizons, market: data,
    decision: assessExit(data, { ...config, hours: selectedHours }, scenarios),
    sizing: sizingResult,
  };
  const href = URL.createObjectURL(new Blob([JSON.stringify(audit, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = href;
  link.download = `exit-window-${data.token.mint.slice(0, 8)}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
});

el('quote-button').addEventListener('click', async () => {
  const { size } = settings();
  if (!data || size === null) return;
  const controller = new AbortController();
  quoteRequest = controller;
  const button = el('quote-button');
  const output = el('quote-result');
  button.disabled = true;
  button.textContent = 'Fetching quote…';
  output.hidden = true;
  try {
    const result = await json(`/api/quote?${new URLSearchParams({ mint: data.token.mint, size })}`, controller.signal);
    if (controller.signal.aborted) return;
    const markValue = result.units * result.mark;
    const estimate = formatter.format(result.outputUsdc);
    output.replaceChildren(
      node('strong', '', `${estimate} USDC estimated`),
      node('div', '', `${formatter.format(result.units)} ${data.token.symbol} at a ${money(markValue)} CoinGecko mark.`),
      node('div', '', `Jupiter · ${formatTime(Date.parse(result.receivedAt) / 1000)}${result.venues.length ? ` · ${result.venues.join(' / ')}` : ''}`),
    );
    output.hidden = false;
  } catch (error) {
    if (controller.signal.aborted) return;
    output.textContent = error.message;
    output.hidden = false;
  } finally {
    if (quoteRequest === controller) {
      quoteRequest = undefined;
      button.textContent = 'Refresh Jupiter quote';
      button.disabled = !data || settings().size === null;
    }
  }
});

function openCurrentMarket() {
  const mint = marketMint(location.pathname);
  if (!mint) {
    marketRequest?.abort();
    planRequest?.abort();
    requestedMint = undefined;
    loadHome();
    return;
  }
  const preset = MARKETS.some(market => market.mint === mint);
  select.value = preset ? mint : 'custom';
  el('custom-form').hidden = preset;
  if (!preset) el('mint').value = mint;
  loadMarket(mint);
}

/* ---------- One page per tool ---------- */
function updateTitle() {
  if (document.body.dataset.view !== 'market') return;
  const symbol = data?.token.symbol ?? MARKETS.find(market => market.mint === requestedMint)?.symbol ?? 'Market';
  document.title = `${symbol} ${features.find(feature => feature.id === currentFeature).label} · Exit Window`;
}

function toolHref(feature) {
  return requestedMint ? marketPath(requestedMint, feature) : '#';
}

/** Shows one tool's panels. The market data is already loaded, so switching never refetches. */
function showFeature(feature, { push = false } = {}) {
  currentFeature = FEATURES.includes(feature) ? feature : FEATURES[0];
  if (push && requestedMint && location.pathname !== toolHref(currentFeature)) history.pushState(null, '', toolHref(currentFeature));
  document.body.dataset.tool = currentFeature;
  for (const section of document.querySelectorAll('main [data-feature]')) {
    section.classList.toggle('feature-off', !section.dataset.feature.split(' ').includes(currentFeature));
  }
  const copy = features.find(item => item.id === currentFeature);
  el('feature-kicker').textContent = copy.label;
  el('feature-title').textContent = copy.question;
  el('feature-lead').textContent = copy.text;
  el('feature-nav').replaceChildren(...features.map(item => {
    const link = node('a', '', item.label);
    link.href = toolHref(item.id);
    link.dataset.featureLink = item.id;
    if (item.id === currentFeature) link.setAttribute('aria-current', 'page');
    return link;
  }));
  for (const link of document.querySelectorAll('main a[data-feature-link]')) link.href = toolHref(link.dataset.featureLink);
  // On a narrow screen the bar scrolls sideways: bring the current tool into it without moving the page.
  const bar = el('feature-nav');
  const current = bar.querySelector('[aria-current]').getBoundingClientRect();
  bar.scrollLeft += current.left - bar.getBoundingClientRect().left - (bar.clientWidth - current.width) / 2;
  updateTitle();
  if (currentFeature === 'capacity') repaint();
}

/** The overview's index of the other tools, each with one live number from the plan when there is one. */
function renderToolLinks(view) {
  const stats = view ? {
    capacity: view.capacity.ok ? `${view.capacity.bars.find(bar => bar.key === 'outage')?.text ?? '—'} on a bad day` : null,
    timing: view.timing.ok && view.timing.bestWindows[0] ? `Best ${view.timing.bestWindows[0].label}` : null,
    impact: view.impact.ok && view.impact.size ? `${points(view.impact.size.impactPct)} for the full size` : null,
    flow: view.stampede.ok ? `Sell pressure: ${view.stampede.label.toLowerCase()}` : null,
    execute: view.ladder.ok && view.ladder.recommendedSliceUsd !== null ? `${money(view.ladder.recommendedSliceUsd)} per slice` : null,
  } : {};
  el('tool-link-list').replaceChildren(...features.slice(1).map(feature => {
    const item = node('li');
    const link = node('a', 'tool-link');
    link.href = toolHref(feature.id);
    link.dataset.featureLink = feature.id;
    const text = node('span', 'tool-link-text');
    text.append(node('strong', '', feature.label), node('span', 'muted', feature.question));
    link.append(node('span', 'feature-index', String(feature.step).padStart(2, '0')), text);
    if (stats[feature.id]) link.append(node('span', 'tool-link-stat', stats[feature.id]));
    item.append(link);
    return item;
  }));
}

document.addEventListener('click', event => {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const preset = event.target.closest('a.preset-market');
  if (preset) {
    event.preventDefault();
    select.value = preset.dataset.mint;
    el('custom-form').hidden = true;
    loadMarket(preset.dataset.mint, true);
    return;
  }
  const link = event.target.closest('a[data-feature-link]');
  if (!link || !requestedMint) return;
  event.preventDefault();
  const fromNav = Boolean(link.closest('#feature-nav')); // showFeature rebuilds the nav, which detaches `link`
  showFeature(link.dataset.featureLink, { push: true });
  if (fromNav) el('feature-nav').querySelector('[aria-current]')?.focus();
  else el('feature-head').scrollIntoView({ block: 'start' });
});

function openCurrentPage() {
  const route = marketRoute(location.pathname);
  currentFeature = route?.feature ?? FEATURES[0];
  if (route && route.mint === requestedMint) showFeature(route.feature);
  else openCurrentMarket();
}

window.addEventListener('popstate', openCurrentPage);

/* ---------- Start: the gate first, then the account's defaults, then the page ---------- */
function applySettings(saved) {
  userSettings = { ...userSettings, ...saved };
  const size = formatter.format(userSettings.defaultSizeUsd);
  sizeInput.value = size;
  verdictSize.value = size;
  el('hero-size').value = size;
  syncSizePresets(el('plan-size-presets'), userSettings.defaultSizeUsd);
  syncSizePresets(el('hero-size-presets'), userSettings.defaultSizeUsd);
  shareInput.value = String(userSettings.participationPct);
  selectedHours = userSettings.horizonHours;
  planHorizon.value = String(selectedHours);
  el('watch-horizon').value = String(selectedHours);
  el('sizing-hours').value = String(selectedHours);
  el('watch-webhook-url').value = userSettings.webhookUrl;
}

requireSession().then(async account => {
  if (account.mode === 'accounts') {
    try {
      const response = await api('/api/settings');
      if (response.ok) applySettings((await response.json()).settings);
    } catch { /* the built-in defaults stand */ }
  }
  openCurrentPage();
});
