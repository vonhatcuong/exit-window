import { compact, count, money, node, percent, shortAddress, stampUtc } from './format.js';
import { flowBucketsView, holdersView, largeFlowView, stampedeView, topTradersView } from './exit-plan-view.js';

export const SEVERITY_ORDER = { block: 0, warn: 1, info: 2 };
const SEVERITY_LABEL = { block: 'Blocker', warn: 'Warning', info: 'Note' };
const NOT_ENOUGH = 'Not enough data';
const finite = value => typeof value === 'number' && Number.isFinite(value);

function authority(value) {
  return value === true ? { text: 'Active', tone: 'warn' } : value === false ? { text: 'Revoked', tone: 'good' } : { text: 'Unknown', tone: '' };
}

/**
 * Maps the `market.insights` contract into card view models. Missing or null sections become
 * "Not enough data" cards with the backend's reason, so the UI never depends on a field being present.
 */
export function insightsView(insights) {
  if (!insights || typeof insights !== 'object') return null;
  const reasons = insights.reasons ?? {};
  const flow = insights.flow24h ?? null;
  const sells = Array.isArray(insights.largeSells) ? insights.largeSells.slice(0, 5) : null;
  const token = insights.token ?? null;
  const concentration = insights.concentration ?? null;
  const hint = insights.sellSideParticipationHint ?? null;
  const warnings = (Array.isArray(insights.warnings) ? insights.warnings : [])
    .filter(item => item && typeof item.text === 'string')
    .map(item => ({ code: item.code ?? '', severity: SEVERITY_ORDER[item.severity] === undefined ? 'info' : item.severity, text: item.text }))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
  const sellShare = flow && finite(flow.sellShare) ? Math.min(1, Math.max(0, flow.sellShare)) : null;
  const buckets = flowBucketsView(flow);
  return {
    capturedAt: insights.capturedAt ?? null,
    provider: insights.provider ?? null,
    attribution: insights.attribution && typeof insights.attribution.url === 'string' ? insights.attribution : null,
    windowTitle: buckets.ok ? buckets.title.replace('Sell flow · ', '') : null,
    warnings,
    blockers: warnings.filter(item => item.severity === 'block').length,
    sellShare: sellShare === null ? null : {
      value: sellShare,
      text: `${percent(sellShare)} of volume ${stampUtc(flow.windowStart)} – ${stampUtc(flow.windowEnd)} was sells`,
      trades: finite(flow.trades) ? flow.trades : null,
    },
    flow: flow ? {
      ok: true,
      buyUsd: finite(flow.buyUsd) ? flow.buyUsd : null,
      sellUsd: finite(flow.sellUsd) ? flow.sellUsd : null,
      sellShare,
      trades: finite(flow.trades) ? flow.trades : null,
      anomalousExcluded: finite(flow.anomalousExcluded) ? flow.anomalousExcluded : 0,
      window: flow.windowStart && flow.windowEnd ? `${stampUtc(flow.windowStart)} – ${stampUtc(flow.windowEnd)}` : null,
      buckets,
    } : { ok: false, reason: reasons.flow24h ?? null },
    topTraders: topTradersView(insights.topTraders, reasons),
    holders: holdersView(insights.holdersTrend, reasons),
    stampede: stampedeView(insights.stampede, reasons),
    largeFlow: largeFlowView(insights.largeFlow24h),
    largeSellsTitle: insights.largeSellsWindow?.complete === true ? '24h' : null,
    largeSellsCaption: finite(insights.largeSellsWindow?.minUsd) ? `${money(insights.largeSellsWindow.minUsd)} or more` : null,
    largeSells: sells ? {
      ok: true,
      items: sells.filter(item => item && finite(item.usd)).map(item => ({
        usd: item.usd, at: item.at ?? null, tx: item.tx ?? null, pool: item.pool ?? null, dex: item.dex ?? null, trader: item.trader ?? null,
      })),
    } : { ok: false, reason: reasons.largeSells ?? null },
    token: token ? {
      ok: true,
      gtScore: finite(token.gtScore) ? token.gtScore : null,
      holders: finite(token.holders) ? token.holders : null,
      mintAuthority: authority(token.mintAuthority),
      freezeAuthority: authority(token.freezeAuthority),
      top10HolderPct: finite(token.top10HolderPct) ? token.top10HolderPct : null,
    } : { ok: false, reason: reasons.token ?? null },
    concentration: concentration ? {
      ok: true,
      largestPoolShare: finite(concentration.largestPoolShare) ? concentration.largestPoolShare : null,
      hhi: finite(concentration.hhi) ? concentration.hhi : null,
      level: !finite(concentration.hhi) ? null : concentration.hhi >= 0.25 ? 'Concentrated' : concentration.hhi >= 0.15 ? 'Moderate' : 'Spread out',
    } : { ok: false, reason: reasons.concentration ?? null },
    hint: hint && typeof hint.text === 'string' ? {
      text: hint.text,
      value: finite(hint.value) ? hint.value : null,
    } : null,
  };
}

export function card(title, caption) {
  const section = node('article', 'insight-card');
  const head = node('div', 'insight-head');
  head.append(node('h3', '', title));
  if (caption) head.append(node('span', 'muted', caption));
  section.append(head);
  return section;
}

export function unavailable(title, reason) {
  const section = card(title);
  section.dataset.state = 'empty';
  section.append(node('p', 'insight-empty', NOT_ENOUGH), node('p', 'muted', reason ?? 'The data provider did not return this section.'));
  return section;
}

function metric(label, value, tone) {
  const item = node('div', 'insight-metric');
  item.append(node('span', '', label));
  const strong = node('strong', '', value);
  if (tone) strong.dataset.tone = tone;
  item.append(strong);
  return item;
}

function flowStrip(buckets) {
  const strip = node('div', 'flow-strip');
  strip.setAttribute('role', 'img');
  strip.setAttribute('aria-label', `${buckets.bucketLabel} buys and sells, ${buckets.bars.length} buckets${buckets.windowLabel ? `, ${buckets.windowLabel}` : ''}.`);
  if (buckets.bars.length !== 24) strip.style.gridTemplateColumns = `repeat(${buckets.bars.length}, minmax(0, 1fr))`;
  for (const bar of buckets.bars) {
    const column = node('div', 'flow-hour');
    if (bar.empty) column.dataset.empty = 'true';
    column.title = bar.title;
    const buy = node('i', 'flow-buy');
    buy.style.height = `${bar.buyShare * 100}%`;
    const sell = node('i', 'flow-sold');
    sell.style.height = `${bar.sellShare * 100}%`;
    column.append(sell, buy);
    strip.append(column);
  }
  return strip;
}

function flowCard(flow, hint, onUseHint) {
  const title = flow.ok && flow.buckets.ok ? flow.buckets.title : 'Sell flow';
  if (!flow.ok) return unavailable(title, flow.reason);
  const section = card(title, flow.window);
  section.classList.add('insight-wide');
  if (flow.buckets.ok && flow.buckets.complete === false) {
    const note = node('p', 'coverage-note');
    note.append(node('strong', '', 'Partial coverage. '), document.createTextNode(flow.buckets.coverageNote ?? ''));
    section.append(note);
  }
  if (flow.buckets.ok && flow.buckets.bars.length) {
    section.append(flowStrip(flow.buckets));
    const axis = node('div', 'flow-axis');
    axis.setAttribute('aria-hidden', 'true');
    const first = flow.buckets.bars[0];
    const last = flow.buckets.bars.at(-1);
    axis.append(node('span', '', `${first.label} UTC`), node('span', 'flow-axis-legend', `buys · sells · ${flow.buckets.bucketLabel.toLowerCase()} buckets`), node('span', '', `${last.label} UTC`));
    section.append(axis);
  }
  const bar = node('div', 'flow-bar');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `Buys ${money(flow.buyUsd)}, sells ${money(flow.sellUsd)}.`);
  const sell = node('i', 'flow-sell');
  sell.style.width = `${(flow.sellShare ?? 0) * 100}%`;
  bar.append(sell);
  section.append(bar);
  const metrics = node('div', 'insight-metrics');
  metrics.append(
    metric('Sell share', percent(flow.sellShare), flow.sellShare !== null && flow.sellShare > 0.6 ? 'warn' : ''),
    metric('Sold', compact(flow.sellUsd)),
    metric('Bought', compact(flow.buyUsd)),
    metric('Trades', count(flow.trades)),
  );
  section.append(metrics);
  const notes = [];
  if (flow.buckets.ok && flow.buckets.pools !== null) notes.push(`${count(flow.buckets.pools)} pool${flow.buckets.pools === 1 ? '' : 's'} · ${count(flow.buckets.tradesFetched ?? flow.trades)} trades fetched`);
  if (flow.anomalousExcluded) notes.push(`${count(flow.anomalousExcluded)} anomalous trades excluded`);
  if (notes.length) section.append(node('p', 'muted', `${notes.join(' · ')}.`));
  if (hint) {
    const line = node('p', 'insight-hint');
    line.append(node('span', '', hint.text));
    if (hint.value !== null && hint.value >= 1 && hint.value <= 20 && onUseHint) {
      const button = node('button', 'button quiet small', `Use ${Math.round(hint.value)}%`);
      button.type = 'button';
      button.addEventListener('click', () => onUseHint(Math.round(hint.value)));
      line.append(button);
    }
    section.append(line);
  }
  return section;
}

function largeFlowCard(large) {
  if (!large.ok) return null;
  const section = card(large.title, large.caption);
  section.classList.add('insight-wide');
  if (large.buckets.ok && large.buckets.bars.length) {
    section.append(flowStrip(large.buckets));
    const axis = node('div', 'flow-axis');
    axis.setAttribute('aria-hidden', 'true');
    axis.append(node('span', '', `${large.buckets.bars[0].label} UTC`), node('span', 'flow-axis-legend', 'buys · sells · hourly buckets'), node('span', '', `${large.buckets.bars.at(-1).label} UTC`));
    section.append(axis);
  }
  const metrics = node('div', 'insight-metrics');
  metrics.append(
    metric('Sell share', percent(large.sellShare), large.sellShare !== null && large.sellShare > 0.6 ? 'warn' : ''),
    metric('Sold', compact(large.sellUsd)),
    metric('Bought', compact(large.buyUsd)),
    metric('Large trades', count(large.trades)),
  );
  section.append(metrics);
  section.append(node('p', 'muted', 'Large trades are few enough to fetch for the whole day, so this strip is complete even when the full trade feed is not. The size floor is 2% of the median hourly volume.'));
  return section;
}

function largeSellsCard(sells, windowTitle, caption) {
  const title = `Largest sells · ${windowTitle ?? 'window'}`;
  if (!sells.ok) return unavailable(title, sells.reason);
  const section = card(title, `${caption ? `${caption} · ` : ''}${sells.items.length} shown`);
  if (!sells.items.length) {
    section.append(node('p', 'muted', 'No large sells in the window.'));
    return section;
  }
  const list = node('ol', 'sell-list');
  const top = Math.max(...sells.items.map(item => item.usd));
  for (const item of sells.items) {
    const li = node('li');
    const amount = node('strong', '', money(item.usd));
    const detail = node('span', 'muted', `${item.dex ?? 'Pool'}${item.pool ? ` ${shortAddress(item.pool)}` : ''}${item.trader ? ` · ${shortAddress(item.trader)}` : ''} · ${stampUtc(item.at)}`);
    const bar = node('i', 'sell-bar');
    bar.style.width = `${(item.usd / top) * 100}%`;
    bar.setAttribute('aria-hidden', 'true');
    li.append(amount, detail, bar);
    if (item.tx) {
      const link = node('a', 'sell-tx', 'View tx');
      link.href = `https://explorer.solana.com/tx/${item.tx}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.setAttribute('aria-label', `Transaction ${shortAddress(item.tx)} on Solana Explorer`);
      li.append(link);
    }
    list.append(li);
  }
  section.append(list);
  return section;
}

function tokenCard(token) {
  if (!token.ok) return unavailable('Token controls', token.reason);
  const section = card('Token controls', 'GeckoTerminal token info');
  const metrics = node('div', 'insight-metrics');
  metrics.append(
    metric('GT score', token.gtScore === null ? '—' : `${Math.round(token.gtScore)} / 100`, token.gtScore !== null && token.gtScore < 50 ? 'warn' : ''),
    metric('Holders', count(token.holders)),
    metric('Mint authority', token.mintAuthority.text, token.mintAuthority.tone),
    metric('Freeze authority', token.freezeAuthority.text, token.freezeAuthority.tone),
    metric('Top 10 holders', percent(token.top10HolderPct === null ? null : token.top10HolderPct / 100), token.top10HolderPct !== null && token.top10HolderPct > 50 ? 'warn' : ''),
  );
  section.append(metrics);
  return section;
}

function concentrationCard(concentration) {
  if (!concentration.ok) return unavailable('Pool concentration', concentration.reason);
  const section = card('Pool concentration', 'Tracked USDC pools');
  const metrics = node('div', 'insight-metrics');
  metrics.append(
    metric('Largest pool share', percent(concentration.largestPoolShare), concentration.largestPoolShare !== null && concentration.largestPoolShare > 0.6 ? 'warn' : ''),
    metric('HHI', concentration.hhi === null ? '—' : concentration.hhi.toFixed(2), concentration.level === 'Concentrated' ? 'warn' : ''),
    metric('Reading', concentration.level ?? '—'),
  );
  section.append(metrics);
  section.append(node('p', 'muted', 'HHI sums squared pool shares: 1.00 is a single pool, below 0.15 is spread across many.'));
  return section;
}

function stampedeCard(stampede) {
  if (!stampede.ok) return unavailable('Stampede detector', stampede.reason);
  const section = card('Stampede detector', stampede.caption);
  const meter = node('div', 'stampede-meter');
  meter.setAttribute('role', 'img');
  meter.setAttribute('aria-label', `Stampede level ${stampede.label}, score ${stampede.scoreText} of 1.`);
  meter.dataset.level = stampede.level;
  for (const [key, label] of [['calm', 'Calm'], ['elevated', 'Elevated'], ['stampede', 'Stampede']]) {
    const segment = node('span', 'stampede-segment', label);
    segment.dataset.level = key;
    if (key === stampede.level) segment.dataset.active = 'true';
    meter.append(segment);
  }
  if (stampede.score !== null) {
    const needle = node('i', 'stampede-needle');
    needle.style.left = `${stampede.score * 100}%`;
    meter.append(needle);
  }
  const head = node('div', 'stampede-head');
  const level = node('strong', 'stampede-level', stampede.label);
  level.dataset.tone = stampede.tone;
  head.append(level, node('span', 'muted', `score ${stampede.scoreText}${stampede.zText ? ` · ${stampede.zText}` : ''}`));
  section.append(head, meter);
  const metrics = node('div', 'insight-metrics');
  metrics.append(
    metric('Sell share now', percent(stampede.currentHourSellShare), stampede.currentHourSellShare !== null && stampede.baselineSellShare !== null && stampede.currentHourSellShare > stampede.baselineSellShare + 0.05 ? 'warn' : ''),
    metric('Baseline', percent(stampede.baselineSellShare)),
    metric('Large sells', stampede.cluster ? `${count(stampede.cluster.count)} / ${stampede.cluster.windowMinutes ?? '—'} min` : '—', stampede.cluster?.over ? 'warn' : ''),
    metric('Alert at', stampede.cluster?.threshold === null || !stampede.cluster ? '—' : `${count(stampede.cluster.threshold)} / hour`),
  );
  section.append(metrics);
  const signals = node('ul', 'signal-list');
  for (const signal of stampede.signals) {
    const li = node('li');
    li.dataset.active = String(signal.active);
    li.append(node('span', 'signal-dot'), node('strong', '', signal.label), node('span', 'muted', signal.text));
    li.title = signal.code;
    signals.append(li);
  }
  if (stampede.signals.length) section.append(signals);
  return section;
}

function topTradersCard(traders) {
  if (!traders.ok) return unavailable('Top traders', traders.reason);
  const section = card('Top traders', traders.scope ?? undefined);
  if (traders.dominanceText) {
    const line = node('p', 'dominance-line');
    line.dataset.tone = traders.high ? 'warn' : '';
    line.append(node('strong', '', traders.dominanceText), node('span', 'muted', traders.bots ? ` · ${traders.bots} bot-like` : ''));
    section.append(line);
  }
  const list = node('ol', 'trader-list');
  for (const item of traders.items) {
    const li = node('li');
    const link = node('a', 'trader-address', item.short);
    link.href = item.explorerUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    link.title = item.address;
    const head = node('div', 'trader-head');
    head.append(node('span', 'trader-rank', `#${item.rank}`), link);
    if (item.botLike) head.append(node('span', 'tag tag-bot', 'bot-like'));
    head.append(node('strong', 'trader-sold', compact(item.sellUsd)));
    const bar = node('div', 'trader-bar');
    bar.setAttribute('aria-hidden', 'true');
    const fill = node('i');
    fill.style.width = `${item.sellShare * 100}%`;
    bar.append(fill);
    li.append(head, bar, node('p', 'muted', `${percent(item.sellShare)} of listed sells · ${item.detail}`));
    list.append(li);
  }
  section.append(list);
  section.append(node('p', 'muted', 'Bot-like: 10k+ swaps, or 2k+ with sells roughly matching buys. Figures are GeckoTerminal all-time totals, not the last 24 hours.'));
  return section;
}

function holdersCard(holders) {
  if (!holders.ok) return unavailable('Holders trend', holders.reason);
  const section = card('Holders trend', holders.days ? `${holders.days} days` : undefined);
  const head = node('div', 'holders-head');
  const value = node('strong', 'holders-current', count(holders.current));
  const change = node('span', 'holders-change', holders.changeText);
  change.dataset.tone = holders.tone;
  head.append(value, change);
  section.append(head);
  if (holders.sparkline) {
    const graphic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    graphic.setAttribute('viewBox', holders.sparkline.viewBox);
    graphic.setAttribute('class', 'holders-spark');
    graphic.setAttribute('role', 'img');
    graphic.setAttribute('aria-label', `Holders ${count(holders.start)} to ${count(holders.current)} over ${holders.days ?? '—'} days (${holders.changeText}).`);
    graphic.setAttribute('preserveAspectRatio', 'none');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', holders.sparkline.path);
    path.dataset.tone = holders.tone;
    graphic.append(path);
    section.append(graphic);
  }
  section.append(node('p', 'muted', `${holders.label}${holders.change !== null ? ` · ${holders.change > 0 ? '+' : ''}${count(holders.change)} wallets` : ''}. Warning at −5%.`));
  return section;
}

/** The insight cards in story order (the large-trade card is null without the Analyst feed); reused by the market page, the home tour and the dev page. */
export function insightCards(view, { onUseHint } = {}) {
  return [
    flowCard(view.flow, view.hint, onUseHint),
    largeFlowCard(view.largeFlow),
    stampedeCard(view.stampede),
    topTradersCard(view.topTraders),
    holdersCard(view.holders),
    largeSellsCard(view.largeSells, view.largeSellsTitle ?? view.windowTitle, view.largeSellsCaption),
    tokenCard(view.token),
    concentrationCard(view.concentration),
  ];
}

/**
 * Renders the insights panel, the Exit blockers card and the sell-share hint. Passing `undefined`
 * or `null` hides all three, which is the state until the backend ships `market.insights`.
 */
export function renderInsights(targets, insights, { onUseHint } = {}) {
  const view = insightsView(insights);
  const { panel, grid, stamp, blockers, blockersList, blockersCount, blockersEmpty, sellShare } = targets;
  panel.hidden = !view;
  blockers.hidden = !view;
  sellShare.hidden = !view?.sellShare;
  if (!view) return null;

  stamp.textContent = view.capturedAt ? `Captured ${stampUtc(view.capturedAt)}` : 'Capture time unknown';
  if (view.provider) stamp.title = view.provider;
  grid.replaceChildren(...insightCards(view, { onUseHint }).filter(Boolean));
  if (targets.caption) targets.caption.textContent = `Sell-side flow, stampede signals, top traders, holders and token controls${view.windowTitle ? ` · ${view.windowTitle} window` : ''}.`;
  if (targets.attribution) {
    targets.attribution.hidden = !view.attribution;
    if (view.attribution) {
      targets.attribution.href = view.attribution.url;
      targets.attribution.textContent = view.attribution.text;
    }
  }

  if (view.sellShare) {
    sellShare.replaceChildren(node('strong', '', view.sellShare.text),
      document.createTextNode(view.sellShare.trades === null ? '' : ` · ${count(view.sellShare.trades)} trades`));
  }

  blockersList.replaceChildren(...view.warnings.map(item => {
    const li = node('li');
    li.dataset.severity = item.severity;
    li.append(node('span', 'severity', SEVERITY_LABEL[item.severity]), node('span', '', item.text));
    if (item.code) li.title = item.code;
    return li;
  }));
  blockersCount.textContent = view.warnings.length ? `${view.blockers ? `${view.blockers} blocking` : 'none blocking'}` : 'clear';
  blockersCount.dataset.tone = view.blockers ? 'block' : view.warnings.length ? 'warn' : 'good';
  blockersEmpty.hidden = view.warnings.length > 0;
  blockersEmpty.textContent = `No blockers flagged from the ${view.windowTitle ?? 'covered'} window of trades and token controls.`;
  blockers.dataset.level = view.blockers ? 'block' : view.warnings.length ? 'warn' : 'clear';
  return view;
}
