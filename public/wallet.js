import { executionReportView, WALLET_PATTERN, walletFromSources } from './wallet-view.js';
import { createWatchAuth } from './wallet-sign-in.js';
import { count, money, node, percent, points, shortAddress, stampUtc } from './format.js';

const el = id => document.getElementById(id);
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 5 });
const addressInput = el('wallet-address');
const daysSelect = el('wallet-days');
let request;
let sessionAddress = '';

function show(state) {
  el('wallet-empty').hidden = state !== 'empty';
  el('wallet-skeleton').hidden = state !== 'loading';
  el('wallet-error-state').hidden = state !== 'error';
  el('wallet-report').hidden = state !== 'report';
  el('wallet-submit').disabled = state === 'loading';
  el('wallet-submit').textContent = state === 'loading' ? 'Scoring…' : 'Score my sells';
}

function stat(label, value, detail, tone) {
  const card = node('div', 'stat-card');
  card.append(node('span', '', label));
  const strong = node('strong', '', value);
  if (tone) strong.dataset.tone = tone;
  card.append(strong);
  if (detail) card.append(node('small', '', detail));
  return card;
}

function link(href, text, title) {
  const anchor = node('a', '', text);
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener';
  if (title) anchor.title = title;
  return anchor;
}

function renderReport(report) {
  const view = executionReportView(report);
  const hero = el('cost-hero');
  hero.dataset.tone = view.totals.tone;
  el('cost-hero-value').textContent = view.totals.sells ? money(view.totals.hiddenCostUsd) : '$0';
  el('cost-hero-text').textContent = `${view.walletShort} · ${view.totals.sentence}`;
  el('report-attribution').href = view.attribution.url;
  el('report-attribution').textContent = view.attribution.text;

  if (view.empty) {
    const empty = el('wallet-empty');
    empty.replaceChildren(node('h2', '', 'No sells in this window'),
      node('p', 'muted', `${view.walletShort} made no token sells in the ${view.window.days ? `last ${view.window.days} days` : 'window'}${view.coverage ? ` (${count(view.coverage.tradesFetched)} trades fetched)` : ''}. Try a longer window or another wallet.`));
    show('empty');
    return;
  }

  const worst = view.totals.worst;
  el('wallet-stats').replaceChildren(
    stat('Sells scored', count(view.totals.sells), view.coverage?.text ?? ''),
    stat('Sold', money(view.totals.soldUsd), view.window.label),
    stat('Hidden cost', `${money(view.totals.hiddenCostUsd)} · ${points(view.totals.hiddenCostPct)}`, worst ? `worst fill ${points(worst.slippagePct)} below reference (${money(worst.hiddenCostUsd)})` : 'no sell below reference', view.totals.tone === 'warn' ? 'warn' : 'good'),
  );

  const breakdown = el('breakdown-body');
  breakdown.replaceChildren();
  if (view.byToken.length) {
    const list = node('ul', 'breakdown-list');
    for (const item of view.byToken) {
      const li = node('li');
      const bar = node('div', 'trader-bar');
      bar.setAttribute('aria-hidden', 'true');
      const fill = node('i');
      fill.style.width = `${item.share * 100}%`;
      bar.append(fill);
      const amount = node('span', 'breakdown-amount', `${money(item.hiddenCostUsd)} · ${points(item.hiddenCostPct)}`);
      amount.dataset.tone = item.tone;
      li.append(node('strong', '', item.symbol), bar, amount,
        node('p', 'muted', `${count(item.sells)} sell${item.sells === 1 ? '' : 's'} · ${money(item.soldUsd)} sold${item.mint ? ` · ${shortAddress(item.mint)}` : ''}`));
      list.append(li);
    }
    breakdown.append(list);
  } else breakdown.append(node('p', 'muted', 'No per-token breakdown returned.'));

  const compare = el('compare-body');
  compare.replaceChildren();
  if (!view.comparison.ok) {
    compare.append(node('p', 'insight-empty', 'Comparison unavailable'), node('p', 'muted', view.comparison.reason ?? 'The backend did not return a ladder comparison.'));
  } else if (!view.comparison.items.length) {
    compare.append(node('p', 'muted', 'No token had three or more sells, so there is nothing to compare.'));
  } else {
    const list = node('ul', 'compare-list');
    for (const item of view.comparison.items) {
      const li = node('li');
      const head = node('div', 'compare-head');
      const saved = node('span', '', item.savedText);
      if (item.savedUsd !== null && item.savedUsd > 0) saved.dataset.tone = 'good';
      head.append(node('strong', '', `${item.symbol} · ${money(item.soldUsd)} sold`), saved);
      const bars = node('div', 'compare-bars');
      for (const [kind, label, share, value] of [['actual', 'Your fills', item.actualShare, item.actualCostUsd], ['ladder', 'Exit Window ladder', item.ladderShare, item.ladderCostUsd]]) {
        const row = node('div', 'compare-bar');
        row.dataset.kind = kind;
        const track = node('div');
        const fill = node('i');
        fill.style.width = `${Math.max(share * 100, value === null ? 0 : 1.5)}%`;
        track.append(fill);
        row.append(node('span', '', label), track, node('strong', '', money(value)));
        bars.append(row);
      }
      li.append(head, bars);
      if (item.note) li.append(node('p', 'muted', item.note));
      list.append(li);
    }
    compare.append(list);
    if (view.comparison.totalSavedUsd > 0) {
      compare.append(node('p', 'muted', `Laddering the same totals would have cost ${money(view.comparison.totalSavedUsd)} less across the compared tokens, at today’s quotes.`));
    }
  }

  el('sells-window').textContent = view.window.label;
  el('sells-caption').textContent = view.trades.ok
    ? `Newest first · reference = ${view.trades.rows[0]?.refSource?.startsWith('pool-') ? 'pool price in the minute before the sell' : 'pool minute reference'} · ${view.coverage?.text ?? ''}`
    : view.trades.reason ?? 'Trades unavailable.';
  const rows = view.trades.ok ? view.trades.rows.map(row => {
    const tr = node('tr');
    if (row.worst) tr.dataset.worst = 'true';
    tr.append(node('td', '', stampUtc(row.at)));
    const token = node('td', 'token-cell');
    token.append(node('strong', '', row.symbol));
    if (row.mint) token.append(node('span', '', shortAddress(row.mint)));
    tr.append(token);
    const pool = node('td');
    if (row.pool) pool.append(link(`https://www.geckoterminal.com/solana/pools/${row.pool}`, row.dex ?? 'pool', row.pool));
    else pool.textContent = row.dex ?? '—';
    tr.append(pool);
    tr.append(node('td', 'num', money(row.fillUsd)));
    tr.append(node('td', 'num', `${row.fillPriceUsd === null ? '—' : price.format(row.fillPriceUsd)} / ${row.refPriceUsd === null ? '—' : price.format(row.refPriceUsd)}`));
    const slip = node('td', 'num', row.slippagePct === null ? '—' : `${row.slippagePct > 0 ? '−' : row.slippagePct < 0 ? '+' : ''}${Math.abs(row.slippagePct).toFixed(2)}%`);
    slip.dataset.tone = row.tone;
    tr.append(slip);
    const cost = node('td', 'num', money(row.hiddenCostUsd));
    if (row.anomalous) cost.append(node('span', 'anomalous', ' anomalous'));
    tr.append(cost);
    const tx = node('td');
    if (row.explorerUrl) tx.append(link(row.explorerUrl, shortAddress(row.tx), row.tx));
    else tx.textContent = '—';
    tr.append(tx);
    return tr;
  }) : [];
  if (!rows.length) {
    const tr = node('tr');
    const td = node('td', 'table-empty', view.trades.ok ? 'No sells scored.' : view.trades.reason ?? 'Trades unavailable.');
    td.colSpan = 8;
    tr.append(td);
    rows.push(tr);
  }
  el('sells-rows').replaceChildren(...rows);
  show('report');
}

function fail(title, text) {
  el('wallet-error-title').textContent = title;
  el('wallet-error-text').textContent = text;
  el('cost-hero').dataset.tone = 'idle';
  el('cost-hero-value').textContent = '—';
  show('error');
}

async function load(address, days) {
  request?.abort();
  const controller = new AbortController();
  request = controller;
  show('loading');
  el('cost-hero').dataset.tone = 'idle';
  el('cost-hero-value').textContent = '…';
  el('cost-hero-text').textContent = `Scoring sells of ${shortAddress(address)} over the last ${days} days…`;
  try {
    const response = await fetch(`/api/execution-report?${new URLSearchParams({ wallet: address, days })}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    if (response.status === 404) {
      const { executionReport } = await import('./dev-fixtures.js');
      if (new URLSearchParams(location.search).get('fixture') === '1') return renderReport({ ...executionReport, wallet: address });
      return fail('Report endpoint not available yet', 'This deployment does not serve /api/execution-report. The page renders as soon as the backend ships it; see the dev page for the layout.');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) return fail(response.status === 429 ? 'Rate limited' : 'Report unavailable', payload.error ?? 'The request could not be completed.');
    renderReport(payload);
  } catch (error) {
    if (!controller.signal.aborted) fail('Network error', error.message);
  } finally {
    if (request === controller) request = undefined;
  }
}

function submit() {
  const address = addressInput.value.trim();
  const valid = WALLET_PATTERN.test(address);
  el('wallet-error').hidden = valid;
  addressInput.setAttribute('aria-invalid', String(!valid));
  if (!valid) return addressInput.focus();
  const days = daysSelect.value;
  const url = new URL(location.href);
  url.searchParams.set('wallet', address);
  url.searchParams.set('days', days);
  history.replaceState(null, '', url);
  load(address, days);
}

el('wallet-form').addEventListener('submit', event => {
  event.preventDefault();
  submit();
});
el('wallet-retry').addEventListener('click', submit);
el('wallet-use-session').addEventListener('click', () => {
  addressInput.value = sessionAddress;
  submit();
});
daysSelect.addEventListener('change', () => {
  if (WALLET_PATTERN.test(addressInput.value.trim()) && !el('wallet-report').hidden) submit();
});

async function prefill() {
  const params = new URLSearchParams(location.search);
  if (['7', '30', '90'].includes(params.get('days'))) daysSelect.value = params.get('days');
  let session = null;
  try {
    const response = await fetch('/api/auth/config');
    const config = response.ok ? await response.json() : null;
    if (config && (!config.siteUrl || config.siteUrl === location.origin)) {
      const auth = await createWatchAuth(config);
      ({ data: { session } } = await auth.getSession());
    }
  } catch { /* sign-in unavailable: manual entry only */ }
  const { address, source } = walletFromSources({ search: location.search, session });
  if (source === 'session') {
    sessionAddress = address;
    el('wallet-prefill-text').textContent = `Signed in as ${shortAddress(address)}.`;
    el('wallet-prefill').hidden = false;
  }
  if (address) {
    addressInput.value = address;
    submit();
  }
}
show('empty');
prefill();
