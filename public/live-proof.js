import './shell.js';
import { buildProofCard, findShowcase, proofStats, quoteGap, summarizeProof } from './live-proof-summary.js';
import { money, signedPercent, stampUtc } from './format.js';

const el = id => document.getElementById(id);
const select = el('proof-market');
const status = el('proof-status');
const board = el('proof-cards');

let proof;

function highlight(rows) {
  const example = el('proof-example');
  const row = findShowcase(rows);
  example.hidden = !row;
  if (!row) return;
  const pool = row.assessment.removedPool.dex;
  example.replaceChildren();
  const lead = document.createElement('strong');
  lead.textContent = `${row.symbol} · ${stampUtc(row.checkedAt)}. `;
  example.append(lead, document.createTextNode(
    `The Jupiter quote was ${signedPercent(quoteGap(row))} from the mark, so a quote alone looked fine. Exit Window estimated ${money(row.assessment.outageP10Usd)} of P10 capacity without ${pool}, below the ${money(row.positionUsd)} position: the exit depends on one pool staying online.`,
  ));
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
  const summary = summarizeProof(chosen ? { ...proof, rows, markets: proof.markets.filter(token => token.mint === chosen) } : proof);
  el('proof-stats').replaceChildren(...proofStats(summary));
  el('proof-summary').hidden = !proof.enabled;
  board.replaceChildren(...rows.map(buildProofCard));
  board.hidden = rows.length === 0;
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
