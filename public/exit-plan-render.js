import { compact, count, money, node, percent, points, stampUtc } from './format.js';

/** DOM renderers for the exit-plan view models. Charts are inline SVG with `role="img"` and a label. */

const SVG_NS = 'http://www.w3.org/2000/svg';
let impactGradientId = 0;
export function svg(tag, attrs = {}, text) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value !== null && value !== undefined) element.setAttribute(key, String(value));
  if (text !== undefined) element.textContent = text;
  return element;
}

export function emptyState(title, reason, className = 'ew-empty') {
  const wrap = node('div', className);
  wrap.dataset.state = 'empty';
  wrap.append(node('p', 'insight-empty', title), node('p', 'muted', reason ?? 'The data provider did not return this section.'));
  return wrap;
}

function toneNode(tag, className, text, tone) {
  const element = node(tag, className, text);
  if (tone) element.dataset.tone = tone;
  return element;
}

/* ---------- Exit Score dial + contributions ---------- */

export function renderScoreDial(view) {
  const wrap = node('div', 'score-dial');
  const graphic = svg('svg', { viewBox: '0 0 120 100', role: 'img', 'aria-label': `Exit Score ${view.value} of 100, band ${view.bandLabel}.`, class: 'score-dial-svg' });
  graphic.dataset.tone = view.tone;
  const arc = 'M18.43 84 A48 48 0 1 1 101.57 84';
  graphic.append(svg('path', { d: arc, class: 'score-track', pathLength: 100 }));
  for (const threshold of view.thresholds.filter(item => item.min > 0)) {
    graphic.append(svg('path', { d: arc, class: 'score-tick', pathLength: 100, 'stroke-dasharray': `0.6 100`, 'stroke-dashoffset': -threshold.min }));
  }
  graphic.append(svg('path', { d: arc, class: 'score-fill', pathLength: 100, 'stroke-dasharray': `${view.value} 100` }));
  graphic.append(svg('text', { x: 60, y: 66, class: 'score-value', 'text-anchor': 'middle' }, String(view.value)));
  graphic.append(svg('text', { x: 60, y: 84, class: 'score-max', 'text-anchor': 'middle' }, 'of 100'));
  wrap.append(graphic);
  const band = toneNode('p', 'score-band', view.bandLabel, view.tone);
  band.prepend(node('i'));
  wrap.append(band);
  return wrap;
}

export function renderContributions(view) {
  const list = node('ol', 'score-contributions');
  list.setAttribute('aria-label', 'Score contributions by factor');
  for (const item of view.contributions) {
    const li = node('li');
    if (item.missing) li.dataset.state = 'missing';
    const head = node('div', 'score-factor');
    head.append(node('span', '', item.label), node('strong', '', `${item.points} / ${item.max}`));
    const bar = node('div', 'score-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = node('i');
    fill.style.width = `${item.share * 100}%`;
    fill.dataset.level = item.share >= 0.75 ? 'good' : item.share >= 0.4 ? 'mid' : 'low';
    bar.append(fill);
    li.append(head, bar, node('p', 'muted', item.reason ?? item.text));
    list.append(li);
  }
  return list;
}

export function renderScore(target, view, { compactMode = false } = {}) {
  target.replaceChildren();
  if (!view.ok) {
    target.append(emptyState('Exit Score unavailable', view.reason));
    return;
  }
  const layout = node('div', compactMode ? 'score-layout compact' : 'score-layout');
  layout.append(renderScoreDial(view), renderContributions(view));
  target.append(layout);
  if (view.calibration) {
    const note = node('p', 'muted score-calibration');
    note.append(node('strong', '', `Calibration · ${view.calibration.source}. `), document.createTextNode(view.calibration.text));
    note.title = view.calibration.note;
    target.append(note);
  }
}

/* ---------- Capacity now / P10 / P10 outage ---------- */

export function renderCapacity(target, view) {
  target.replaceChildren();
  if (!view.ok) {
    target.append(emptyState('Capacity unavailable', view.reason));
    return;
  }
  const list = node('dl', 'capacity-rows');
  list.setAttribute('role', 'img');
  list.setAttribute('aria-label', `${view.bars.map(bar => `${bar.label} ${bar.text}`).join(', ')}${view.sizeUsd !== null ? `; position ${money(view.sizeUsd)}` : ''}.`);
  for (const bar of view.bars) {
    const row = node('div', 'capacity-row');
    row.dataset.key = bar.key;
    const dt = node('dt');
    dt.append(node('span', '', bar.label), node('small', 'muted', bar.hint));
    const dd = node('dd');
    const track = node('div', 'capacity-track');
    const fill = node('i', 'capacity-fill');
    fill.style.width = `${bar.share * 100}%`;
    if (bar.fits !== null) fill.dataset.tone = bar.fits ? 'good' : 'warn';
    track.append(fill);
    if (view.sizeShare !== null) {
      const marker = node('i', 'capacity-marker');
      marker.style.left = `${view.sizeShare * 100}%`;
      track.append(marker);
    }
    const value = toneNode('strong', '', bar.text, bar.fits === null ? '' : bar.fits ? 'good' : 'warn');
    dd.append(track, value);
    row.append(dt, dd);
    list.append(row);
  }
  target.append(list);
  const legend = node('p', 'muted capacity-note');
  const parts = [];
  if (view.sizeUsd !== null) parts.push(`Marker: your ${money(view.sizeUsd)} position${view.sizeVsP10 !== null ? ` (${percent(view.sizeVsP10)} of P10)` : ''}.`);
  if (view.participationShare !== null) parts.push(`${percent(view.participationShare)} participation.`);
  if (view.lossBudgetUsd !== null) parts.push(`Loss budget ${money(view.lossBudgetUsd)}.`);
  legend.textContent = parts.join(' ');
  target.append(legend);
  if (view.hourlyText) target.append(node('p', 'muted capacity-note', view.hourlyText));
}

/* ---------- Realized impact curve ---------- */

export function renderImpactCurve(target, view) {
  target.replaceChildren();
  if (!view.ok) {
    target.append(emptyState('Impact curve unavailable', view.reason));
    return;
  }
  const label = `Expected price impact by sell size. ${view.summary}${view.quoted ? ` ${view.quoted.label}.` : ''}${view.size ? ` ${view.size.label}.` : ''}`;
  const graphic = svg('svg', { viewBox: view.viewBox, class: 'impact-svg', role: 'img', 'aria-label': label });
  const gradientId = `impact-fill-${++impactGradientId}`;
  const defs = svg('defs');
  const gradient = svg('linearGradient', { id: gradientId, x1: 0, y1: 0, x2: 0, y2: 1 });
  gradient.append(
    svg('stop', { offset: '0%', 'stop-color': '#b6a2ff', 'stop-opacity': '0.26' }),
    svg('stop', { offset: '100%', 'stop-color': '#b6a2ff', 'stop-opacity': '0.01' }),
  );
  defs.append(gradient);
  graphic.append(defs);
  for (const tick of view.ticks) {
    graphic.append(svg('line', { x1: 44, x2: 310, y1: tick.y, y2: tick.y, class: 'chart-grid' }));
    graphic.append(svg('text', { x: 40, y: tick.y + 3.5, class: 'chart-axis', 'text-anchor': 'end' }, tick.label));
  }
  for (const tick of view.xTicks) graphic.append(svg('text', { x: tick.x, y: view.baselineY + 15, class: 'chart-axis', 'text-anchor': 'middle' }, tick.label));
  graphic.append(svg('path', { d: view.area, class: 'impact-area', fill: `url(#${gradientId})` }));
  if (view.upperPath) graphic.append(svg('path', { d: view.upperPath, class: 'impact-upper' }));
  graphic.append(svg('path', { d: view.path, class: 'impact-line' }));
  if (view.budget) {
    graphic.append(svg('line', { x1: 44, x2: 310, y1: view.budget.y, y2: view.budget.y, class: 'impact-budget' }));
    graphic.append(svg('text', { x: 308, y: view.budget.y - 4, class: 'chart-axis', 'text-anchor': 'end' }, view.budget.label));
  }
  if (view.size) {
    graphic.append(svg('line', { x1: view.size.x, x2: view.size.x, y1: 12, y2: view.baselineY, class: 'impact-size' }));
    graphic.append(svg('circle', { cx: view.size.x, cy: view.size.y, r: 3.2, class: 'impact-size-dot' }));
  }
  if (view.quoted) {
    graphic.append(svg('circle', { cx: view.quoted.x, cy: view.quoted.y, r: 4.5, class: 'impact-quote-dot' }));
    graphic.append(svg('circle', { cx: view.quoted.x, cy: view.quoted.y, r: 8, class: 'impact-quote-halo' }));
  }
  target.append(graphic);
  const legend = node('div', 'impact-legend');
  legend.append(node('span', 'impact-legend-curve', 'Realized curve'));
  if (view.upperPath) legend.append(node('span', 'impact-legend-upper', '95% bound'));
  if (view.quoted) legend.append(node('span', 'impact-legend-quote', 'Jupiter quote'));
  if (view.size) legend.append(node('span', 'impact-legend-size', 'Your size'));
  if (view.budget) legend.append(node('span', 'impact-legend-budget', 'Loss budget'));
  target.append(legend);
  const stats = node('div', 'insight-metrics');
  stats.append(
    metric('Impact per $1k', view.lambda === null ? '—' : points(view.lambda, 3)),
    metric('R²', view.r2 === null ? '—' : `${view.r2.toFixed(2)}${view.fitLabel ? ` · ${view.fitLabel}` : ''}`, view.r2 !== null && view.r2 < 0.1 ? 'warn' : ''),
    metric('Sample', view.sampleMinutes === null ? '—' : `${count(view.sampleMinutes)} min`),
    metric(view.upper === null ? 'Fits the budget' : 'Budget capacity · 95% bound', view.capacityForBudgetUsd === null ? '—' : money(view.capacityForBudgetUsd)),
  );
  target.append(stats);
  const note = node('p', 'muted impact-note', view.quoteGapText ?? view.summary);
  target.append(note);
  if (view.boundNote) target.append(node('p', 'muted impact-note', view.boundNote));
  if (view.budgetOffChart) target.append(node('p', 'muted impact-note', view.budgetOffChart));
}

export function metric(label, value, tone) {
  const item = node('div', 'insight-metric');
  item.append(node('span', '', label));
  item.append(toneNode('strong', '', value, tone));
  return item;
}

/* ---------- Timing profile ---------- */

export function renderTiming(target, view) {
  target.replaceChildren();
  if (!view.ok) {
    target.append(emptyState('Timing profile unavailable', view.reason));
    return;
  }
  const strip = node('div', 'timing-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', `P10 capacity by UTC hour. Best windows: ${view.bestWindows.map(item => item.label).join(', ') || 'none'}. Worst hours: ${view.worstLabel ?? 'none'}.`);
  const defaultReadout = 'Hover or focus an hour bar to inspect UTC capacity.';
  const readout = node('p', 'muted timing-hover', defaultReadout);
  readout.setAttribute('aria-live', 'polite');
  const showHour = title => {
    readout.textContent = title;
    readout.dataset.active = 'true';
  };
  const clearHour = () => {
    readout.textContent = defaultReadout;
    delete readout.dataset.active;
  };
  for (const bar of view.bars) {
    const column = node('div', 'timing-hour');
    if (bar.best) column.dataset.best = 'true';
    if (bar.worst) column.dataset.worst = 'true';
    if (bar.current) column.dataset.current = 'true';
    column.tabIndex = 0;
    column.setAttribute('aria-label', bar.title);
    column.title = bar.title;
    column.addEventListener('pointerenter', () => showHour(bar.title));
    column.addEventListener('focus', () => showHour(bar.title));
    const median = node('i', 'timing-median');
    median.style.height = `${bar.medianShare * 100}%`;
    const p10 = node('i', 'timing-p10');
    p10.style.height = `${bar.p10Share * 100}%`;
    column.append(median, p10);
    strip.append(column);
  }
  strip.addEventListener('pointerleave', clearHour);
  strip.addEventListener('focusout', event => {
    if (!strip.contains(event.relatedTarget)) clearHour();
  });
  const axis = node('div', 'timing-axis');
  axis.setAttribute('aria-hidden', 'true');
  for (const hour of [0, 6, 12, 18]) axis.append(node('span', '', `${String(hour).padStart(2, '0')}:00`));
  axis.append(node('span', '', '23:00'));
  target.append(strip, axis, readout);
  const windows = node('div', 'timing-windows');
  for (const [index, item] of view.bestWindows.entries()) {
    const chip = node('span', 'timing-window');
    if (index === 0) chip.dataset.primary = 'true';
    chip.append(node('strong', '', item.label), node('span', '', `P10 ${compact(item.p10CapacityUsd)}`));
    windows.append(chip);
  }
  if (view.worstLabel) {
    const worst = node('span', 'timing-window worst');
    worst.append(node('strong', '', 'Avoid'), node('span', '', view.worstLabel));
    windows.append(worst);
  }
  target.append(windows);
  const next = node('p', 'timing-next');
  if (view.nextBestText) {
    next.append(node('span', 'muted', 'Next best start '), node('strong', '', view.nextBestText));
  } else next.append(node('span', 'muted', 'No upcoming window above the daily P10 median.'));
  target.append(next);
  if (view.basis) target.append(node('p', 'muted timing-basis', view.basis));
}

/* ---------- Verdict banner ---------- */

export function renderVerdict(target, view, { sizeInput = null } = {}) {
  target.dataset.tone = view.tone;
  target.querySelector('[data-verdict-label]').textContent = view.label;
  target.querySelector('[data-verdict-text]').textContent = view.text;
  const confidence = target.querySelector('[data-verdict-confidence]');
  if (view.confidence) {
    confidence.hidden = false;
    confidence.dataset.level = view.confidence.level;
    confidence.replaceChildren(node('strong', '', `${view.confidence.level} confidence`), node('span', '', view.confidence.reasons.join(' · ')));
  } else confidence.hidden = true;
  const asOf = target.querySelector('[data-verdict-asof]');
  if (asOf) asOf.textContent = view.asOf ? `as of ${stampUtc(view.asOf)}` : '';
  if (sizeInput && view.sizeUsd !== null && document.activeElement !== sizeInput) sizeInput.value = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(view.sizeUsd);
}

/* ---------- Ladder: quoted vs modelled ---------- */

export function renderLadderGap(target, ladder, impact) {
  target.replaceChildren();
  if (!ladder.ok) return;
  const rows = node('table', 'ladder-model-table');
  const head = node('thead');
  const tr = node('tr');
  for (const label of ['Slice', 'Jupiter impact', 'Modelled impact', 'Gap']) tr.append(node('th', '', label));
  head.append(tr);
  const body = node('tbody');
  for (const slice of ladder.slices) {
    const row = node('tr');
    const gap = slice.quotedVsModelled;
    const gapCell = node('td', '', gap === null ? '—' : `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap).toFixed(2)} pts`);
    if (gap !== null && gap > 0.05) gapCell.dataset.quality = 'worse';
    row.append(node('td', '', `${slice.index} · ${money(slice.sizeUsd)}`), node('td', '', points(slice.priceImpactPct)), node('td', '', points(slice.modelledPct)), gapCell);
    body.append(row);
  }
  rows.append(head, body);
  target.append(rows);
  const foot = node('p', 'muted workflow-note');
  foot.textContent = impact.quoteGapText ?? `${ladder.source}: ${ladder.slices.length} slices of ${money(ladder.recommendedSliceUsd)}, average impact ${points(ladder.avgImpactPct)}, ${money(ladder.totalOutUsd)} out.`;
  target.append(foot);
}
