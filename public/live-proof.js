import { marketPath } from './markets.js';

const el = id => document.getElementById(id);
const select = el('proof-market');
const status = el('proof-status');
const table = el('proof-table');
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });
const time = new Intl.DateTimeFormat('en-GB', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
  hourCycle: 'h23', timeZone: 'UTC',
});
const money = value => value == null ? '—' : usd.format(value);
const stamp = value => value ? `${time.format(new Date(value))} UTC` : '—';

let proof;

function node(tag, text = '', className) {
  const result = document.createElement(tag);
  result.textContent = text;
  if (className) result.className = className;
  return result;
}

function cell(text, detail) {
  const td = node('td', text);
  if (detail) td.append(node('small', detail));
  return td;
}

function marketCell(row) {
  const { sample } = row;
  const td = node('td');
  const market = node('a', `${quantity.format(sample.units)} ${row.symbol}`);
  market.href = marketPath(row.mint);
  const details = node('small');
  const tx = node('a', `${sample.dex} · ${quantity.format(sample.inputUsdc)} USDC paid`);
  tx.href = `https://explorer.solana.com/tx/${sample.tx}`;
  tx.target = '_blank';
  tx.rel = 'noopener';
  tx.title = `Purchase at ${stamp(sample.tradedAt)} · ${sample.feedsAvailable}/${sample.feedsTotal} pool feeds available`;
  details.append(tx);
  td.append(market, details);
  return td;
}

function buildRow(row) {
  const tr = node('tr');
  const { assessment, positionUsd, quote } = row;
  const result = assessment?.status === 'pool_dependent' && assessment.removedPool
    ? `Depends on ${assessment.removedPool.dex}` : assessment?.label ?? 'Capacity unavailable';
  const verdict = cell(result, assessment?.reason);
  verdict.dataset.status = assessment?.status ?? 'unknown';
  tr.append(
    cell(stamp(row.checkedAt)),
    marketCell(row),
    cell(money(positionUsd), positionUsd !== null && assessment?.markAt ? `Mark ${stamp(assessment.markAt)}` : 'Mark unavailable'),
    cell(quote ? `${quantity.format(quote.outputUsdc)} USDC` : '—', quote ? stamp(quote.receivedAt) : 'Quote unavailable'),
    cell(money(assessment?.baselineP10Usd), assessment?.candleAt ? `Candles ${stamp(assessment.candleAt)}` : null),
    cell(money(assessment?.outageP10Usd), assessment?.removedPool ? `Without ${assessment.removedPool.dex}` : null),
    verdict,
  );
  return tr;
}

function highlight(rows) {
  const example = el('proof-example');
  const row = rows.find(({ assessment, quote, positionUsd }) =>
    assessment?.status === 'pool_dependent' && quote && positionUsd > 0 &&
    Math.abs(Date.parse(assessment.markAt) - Date.parse(quote.receivedAt)) <= 10 * 60_000 &&
    Math.abs(quote.outputUsdc / positionUsd - 1) <= 0.01);
  example.hidden = !row;
  if (!row) return;
  const pool = row.assessment.removedPool.dex;
  example.textContent = `${row.symbol} at ${stamp(row.checkedAt)}. The quote was within 1% of the mark. Exit Window estimated ${money(row.assessment.outageP10Usd)} of P10 capacity without ${pool}, below the ${money(row.positionUsd)} position.`;
}

function render() {
  if (!proof) return;
  const chosen = select.value;
  const rows = chosen ? proof.rows.filter(row => row.mint === chosen) : proof.rows;
  const issues = proof.markets.filter(token => token.issue && (!chosen || token.mint === chosen))
    .map(token => `${token.symbol}: ${token.issue}`);
  status.textContent = !proof.enabled ? 'Pool sampling is disabled on this deployment.'
    : rows.length ? issues.join(' ') : issues.join(' ') || 'Waiting for the first eligible pool purchase.';
  el('proof-policy').textContent = `Checks about every ${proof.checkEveryMinutes} minutes · ${proof.horizonHours}h horizon · ${proof.participationPct}% participation`;
  el('proof-rows').replaceChildren(...rows.map(buildRow));
  table.hidden = rows.length === 0;
  highlight(rows);
}

async function refresh() {
  try {
    const response = await fetch('/api/live-proof', { cache: 'no-store' });
    if (!response.ok) throw new Error('History unavailable');
    proof = await response.json();
    if (select.options.length === 1) {
      for (const token of proof.markets) select.add(new Option(token.symbol, token.mint));
      select.disabled = !proof.enabled;
    }
    render();
  } catch {
    status.textContent = proof ? 'Refresh failed. Showing the last loaded checks.' : 'Check history is temporarily unavailable.';
  } finally {
    setTimeout(refresh, 30_000);
  }
}

select.addEventListener('change', render);
refresh();
