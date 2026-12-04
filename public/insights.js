import { compact, count, money, node, percent, shortAddress, stampUtc } from './format.js';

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
  return {
    capturedAt: insights.capturedAt ?? null,
    provider: insights.provider ?? null,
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
    } : { ok: false, reason: reasons.flow24h ?? null },
    largeSells: sells ? {
      ok: true,
      items: sells.filter(item => item && finite(item.usd)).map(item => ({
        usd: item.usd, at: item.at ?? null, tx: item.tx ?? null, pool: item.pool ?? null, dex: item.dex ?? null,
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

function card(title, caption) {
  const section = node('article', 'insight-card');
  const head = node('div', 'insight-head');
  head.append(node('h3', '', title));
  if (caption) head.append(node('span', 'muted', caption));
  section.append(head);
  return section;
}

function unavailable(title, reason) {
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

function flowCard(flow, hint, onUseHint) {
  if (!flow.ok) return unavailable('24h flow', flow.reason);
  const section = card('24h flow', flow.window);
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
  if (flow.anomalousExcluded) section.append(node('p', 'muted', `${count(flow.anomalousExcluded)} anomalous trades excluded by GeckoTerminal.`));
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

function largeSellsCard(sells) {
  if (!sells.ok) return unavailable('Largest sells · 24h', sells.reason);
  const section = card('Largest sells · 24h', `${sells.items.length} shown`);
  if (!sells.items.length) {
    section.append(node('p', 'muted', 'No large sells in the window.'));
    return section;
  }
  const list = node('ol', 'sell-list');
  const top = Math.max(...sells.items.map(item => item.usd));
  for (const item of sells.items) {
    const li = node('li');
    const amount = node('strong', '', money(item.usd));
    const detail = node('span', 'muted', `${item.dex ?? 'Pool'}${item.pool ? ` ${shortAddress(item.pool)}` : ''} · ${stampUtc(item.at)}`);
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
  grid.replaceChildren(
    flowCard(view.flow, view.hint, onUseHint),
    largeSellsCard(view.largeSells),
    tokenCard(view.token),
    concentrationCard(view.concentration),
  );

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
  blockersEmpty.textContent = 'No blockers flagged from the last 24 hours of trades and token controls.';
  blockers.dataset.level = view.blockers ? 'block' : view.warnings.length ? 'warn' : 'clear';
  return view;
}
