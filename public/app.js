import { HORIZONS, MARKETS, SOLANA_MINT_PATTERN, USDC, marketMint, marketPath } from './markets.js';
import { drawChart } from './chart.js';
import { assessExit, compareExitScenarios } from './decision.js';
import { sizeExit } from './sizing.js';
import { createMarketWorkflow } from './market-workflow.js';
import { attachTerms } from './terms.js';
import { renderInsights } from './insights.js';
import { renderProofStrip } from './live-proof-summary.js';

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
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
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

const money = value => value === null ? '—' : usd.format(value);
const insightTargets = {
  panel: el('insights-panel'), grid: el('insights-grid'), stamp: el('insights-stamp'),
  blockers: el('blockers-panel'), blockersList: el('blockers-list'), blockersCount: el('blockers-count'),
  blockersEmpty: el('blockers-empty'), sellShare: el('sell-share-hint'),
};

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

function settings() {
  const raw = sizeInput.value.trim();
  const valid = /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw);
  const amount = valid ? Number(raw.replaceAll(',', '')) : 0;
  return {
    size: amount >= 100 && amount <= 10_000_000 ? amount : null,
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
  const response = await fetch(url, { signal });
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

async function loadMarket(mint, navigate = false) {
  if (navigate && SOLANA_MINT_PATTERN.test(mint) && mint !== USDC && marketMint(location.pathname) !== mint) {
    history.pushState(null, '', marketPath(mint));
  }
  requestedMint = mint;
  marketRequest?.abort();
  const controller = new AbortController();
  marketRequest = controller;
  resetQuote();
  data = null;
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
    el('source-name').textContent = usingCoinGecko ? 'CoinGecko API' : 'GeckoTerminal';
    el('source-link').href = usingCoinGecko ? 'https://www.coingecko.com/en/api' : 'https://www.geckoterminal.com/';
    el('source-link').title = data.provider;
    el('pair').textContent = `${data.token.symbol} / USDC`;
    el('date-range').textContent = `${shortDate.format(data.timeline[0] * 1000)} – ${shortDate.format(data.latestHourEnd * 1000)}`;
    el('date-range').title = `Last completed candle ended ${formatTime(data.latestHourEnd)}`;
    el('results').hidden = false;
    setLoading(false);
    renderInsights(insightTargets, data.insights, { onUseHint: applyParticipation });
    render();
  } catch (error) {
    if (controller.signal.aborted) return;
    setLoading(false);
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
    renderProofStrip(strip, await response.json());
  } catch {
    strip.hidden = true;
  }
}
loadProofStrip();
setInterval(() => {
  if (document.visibilityState === 'visible') loadProofStrip();
}, 60_000);
el('close-method').addEventListener('click', () => dialog.close());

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
  const mint = marketMint(location.pathname) ?? MARKETS[0].mint;
  if (location.pathname === '/') history.replaceState(null, '', marketPath(mint));
  const preset = MARKETS.some(market => market.mint === mint);
  select.value = preset ? mint : 'custom';
  el('custom-form').hidden = preset;
  if (!preset) el('mint').value = mint;
  loadMarket(mint);
}

const evidenceTabs = [...document.querySelectorAll('.evidence-tabs [role="tab"]')];

function activateEvidenceTab(active) {
  for (const tab of evidenceTabs) {
    const selected = tab === active;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    el(tab.getAttribute('aria-controls')).hidden = !selected;
  }
}

for (const [index, tab] of evidenceTabs.entries()) {
  tab.addEventListener('click', () => activateEvidenceTab(tab));
  tab.addEventListener('keydown', event => {
    const targets = {
      ArrowLeft: (index + evidenceTabs.length - 1) % evidenceTabs.length,
      ArrowRight: (index + 1) % evidenceTabs.length,
      Home: 0,
      End: evidenceTabs.length - 1,
    };
    if (!Object.hasOwn(targets, event.key)) return;
    event.preventDefault();
    const next = evidenceTabs[targets[event.key]];
    activateEvidenceTab(next);
    next.focus();
  });
}

function openEvidenceFromHash() {
  if (location.hash === '#ladder-panel') activateEvidenceTab(el('quotes-tab'));
  if (location.hash === '#sizing-panel') activateEvidenceTab(el('replay-tab'));
}

window.addEventListener('hashchange', openEvidenceFromHash);
window.addEventListener('popstate', () => {
  if (marketMint(location.pathname) !== requestedMint) openCurrentMarket();
});
openEvidenceFromHash();
openCurrentMarket();
