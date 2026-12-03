import { marketPath } from './markets.js';
import { compact, count, money, node, percent, shortAddress, signedPercent, stampUtc } from './format.js';

export const SLIP_THRESHOLD = 0.01;
const RISKY = new Set(['pool_dependent', 'reduce_size_or_extend_window']);
const quantity = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });

/** Fractional distance of the Jupiter quote from the position's mark value; negative means less USDC than the mark. */
export function quoteGap(row) {
  const output = row?.quote?.outputUsdc;
  const mark = row?.positionUsd;
  if (!(output > 0) || !(mark > 0)) return null;
  return output / mark - 1;
}

export function assessmentLabel(assessment) {
  if (!assessment) return 'Capacity unavailable';
  if (assessment.status === 'pool_dependent' && assessment.removedPool) return `Depends on ${assessment.removedPool.dex}`;
  return assessment.label ?? 'Capacity unavailable';
}

/** Aggregates the public live-proof payload into the numbers the home strip and board header show. */
export function summarizeProof(proof) {
  const rows = Array.isArray(proof?.rows) ? proof.rows : [];
  const markets = Array.isArray(proof?.markets) ? proof.markets : [];
  const purchases = new Set(rows.map(row => row.sample?.tx).filter(Boolean)).size;
  const flagged = rows.filter(row => RISKY.has(row.assessment?.status)).length;
  const assessed = rows.filter(row => row.assessment?.status).length;
  const quoted = rows.filter(row => quoteGap(row) !== null);
  const slipped = quoted.filter(row => quoteGap(row) <= -SLIP_THRESHOLD).length;
  const times = rows.map(row => Date.parse(row.checkedAt)).filter(Number.isFinite);
  const since = times.length ? new Date(Math.min(...times)).toISOString() : null;
  const until = times.length ? new Date(Math.max(...times)).toISOString() : null;
  const latest = markets.map(market => {
    const row = rows.find(item => item.mint === market.mint) ?? null;
    return { ...market, row, gap: quoteGap(row) };
  });
  return {
    enabled: Boolean(proof?.enabled),
    checks: rows.length,
    purchases,
    assessed,
    flagged,
    quoted: quoted.length,
    slipped,
    since,
    until,
    latest,
    policy: {
      checkEveryMinutes: proof?.checkEveryMinutes ?? null,
      horizonHours: proof?.horizonHours ?? null,
      participationPct: proof?.participationPct ?? null,
    },
  };
}

function stat(label, value, detail, tone) {
  const item = node('div', 'proof-stat');
  if (tone) item.dataset.tone = tone;
  item.append(node('dt', '', label), node('dd', '', value));
  if (detail) item.append(node('span', 'muted', detail));
  return item;
}

export function proofStats(summary) {
  const stats = [
    stat('Real purchases tracked', count(summary.purchases), summary.purchases ? 'largest USDC buy per market' : 'waiting for a trade'),
    stat('Exit checks run', count(summary.checks), summary.policy.checkEveryMinutes ? `every ${summary.policy.checkEveryMinutes} min · ${summary.policy.horizonHours}h · ${summary.policy.participationPct}%` : ''),
    stat('Flagged by Exit Window', summary.assessed ? `${count(summary.flagged)} of ${count(summary.assessed)}` : '—',
      'exit depends on one pool or exceeds P10', summary.flagged ? 'warn' : summary.assessed ? 'good' : ''),
    stat(`Quote ≥${SLIP_THRESHOLD * 100}% below mark`, summary.quoted ? `${count(summary.slipped)} of ${count(summary.quoted)}` : '—',
      'Jupiter quote vs CoinGecko mark', summary.slipped ? 'warn' : summary.quoted ? 'good' : ''),
  ];
  return stats;
}

/** Fills the home-page strip. Hides it when sampling is disabled or the payload is missing. */
export function renderProofStrip(root, proof) {
  const summary = summarizeProof(proof);
  root.hidden = !summary.enabled;
  if (root.hidden) return summary;
  root.querySelector('#proof-strip-caption').textContent = summary.checks
    ? `${summary.latest.map(item => item.symbol).join(', ')} · checks since ${stampUtc(summary.since)}. Each row prices a hypothetical exit of a real on-chain purchase.`
    : 'Waiting for the first eligible pool purchase. Each check prices a hypothetical exit of a real on-chain purchase.';
  root.querySelector('#proof-stats').replaceChildren(...proofStats(summary));
  const latest = summary.latest.map(item => {
    const li = node('li', 'proof-chip');
    const link = node('a');
    link.href = marketPath(item.mint);
    link.append(node('strong', '', item.symbol));
    const { row } = item;
    const status = row?.assessment?.status ?? (item.issue ? 'issue' : 'pending');
    li.dataset.status = status;
    if (row) {
      link.append(node('span', '', `${compact(row.positionUsd)} · ${assessmentLabel(row.assessment)}`));
      link.append(node('span', 'proof-chip-gap', item.gap === null ? 'No quote' : `Quote ${signedPercent(item.gap)}`));
    } else {
      link.append(node('span', '', item.issue ? 'Feed issue' : 'Waiting for a purchase'));
    }
    if (item.issue) link.title = item.issue;
    li.append(link);
    return li;
  });
  root.querySelector('#proof-latest').replaceChildren(...latest);
  return summary;
}

function field(label, value, detail, options = {}) {
  const wrap = node('div', 'proof-field');
  wrap.append(node('span', 'proof-field-label', label));
  const strong = node('strong', '', typeof value === 'string' ? value : undefined);
  if (value instanceof Node) strong.append(value);
  if (options.tone) strong.dataset.tone = options.tone;
  wrap.append(strong);
  if (detail) wrap.append(detail instanceof Node ? detail : node('small', 'muted', detail));
  return wrap;
}

function externalLink(href, text, title) {
  const link = node('a', '', text);
  link.href = href;
  link.target = '_blank';
  link.rel = 'noopener';
  if (title) link.title = title;
  return link;
}

function capacityBar(row) {
  const { assessment, positionUsd } = row;
  const base = assessment?.baselineP10Usd;
  const outage = assessment?.outageP10Usd;
  if (!(positionUsd > 0) || base == null || outage == null) return null;
  const scale = Math.max(base, outage, positionUsd) * 1.08;
  const bar = node('div', 'capacity-bar');
  bar.setAttribute('role', 'img');
  bar.setAttribute('aria-label', `Position ${money(positionUsd)} against baseline P10 ${money(base)} and outage P10 ${money(outage)}.`);
  const baseline = node('i', 'capacity-bar-base');
  baseline.style.width = `${(base / scale) * 100}%`;
  const stress = node('i', 'capacity-bar-outage');
  stress.style.width = `${(outage / scale) * 100}%`;
  const marker = node('i', 'capacity-bar-position');
  marker.style.left = `${(positionUsd / scale) * 100}%`;
  bar.append(baseline, stress, marker);
  return bar;
}

/** Builds one card per check for the Live Proof board; readable without horizontal scrolling. */
export function buildProofCard(row) {
  const card = node('article', 'proof-card');
  const { assessment, sample, quote, positionUsd } = row;
  const gap = quoteGap(row);
  const status = assessment?.status ?? 'unknown';
  card.dataset.status = status;

  const head = node('header', 'proof-card-head');
  const title = node('div');
  const market = node('a', 'proof-card-market');
  market.href = marketPath(row.mint);
  market.append(node('strong', '', row.symbol), node('span', '', `${quantity.format(sample.units)} ${row.symbol} · bought for ${money(sample.inputUsdc)}`));
  title.append(market);
  const txLink = externalLink(`https://explorer.solana.com/tx/${sample.tx}`, `${sample.dex} purchase ${stampUtc(sample.tradedAt)}`,
    `${sample.feedsAvailable}/${sample.feedsTotal} pool feeds available · tx ${sample.tx}`);
  const meta = node('p', 'muted proof-card-meta');
  meta.append(txLink, document.createTextNode(` · checked ${stampUtc(row.checkedAt)}`));
  title.append(meta);
  const verdict = node('div', 'proof-verdict');
  verdict.dataset.status = status;
  verdict.append(node('strong', '', assessmentLabel(assessment)));
  if (assessment?.reason) verdict.append(node('span', '', assessment.reason));
  head.append(title, verdict);
  card.append(head);

  const grid = node('div', 'proof-card-grid');
  grid.append(field('Position at mark', money(positionUsd),
    positionUsd !== null && assessment?.markAt ? `CoinGecko mark ${stampUtc(assessment.markAt)}` : 'Mark unavailable'));
  grid.append(field('Jupiter quote', quote ? `${quantity.format(quote.outputUsdc)} USDC` : '—',
    quote ? `${stampUtc(quote.receivedAt)}${quote.venues?.length ? ` · ${quote.venues.join(' / ')}` : ''}` : 'Quote unavailable'));
  grid.append(field('Quote vs mark', signedPercent(gap),
    gap === null ? 'Needs both a quote and a mark' : gap <= -SLIP_THRESHOLD ? `More than ${SLIP_THRESHOLD * 100}% below the mark` : 'Within tolerance of the mark',
    { tone: gap === null ? '' : gap <= -SLIP_THRESHOLD ? 'warn' : 'good' }));
  grid.append(field('Baseline P10', money(assessment?.baselineP10Usd),
    assessment?.candleAt ? `Candles through ${stampUtc(assessment.candleAt)}` : 'No capacity estimate'));
  grid.append(field(assessment?.removedPool ? `Without ${assessment.removedPool.dex}` : 'Outage P10', money(assessment?.outageP10Usd),
    assessment?.removedPool ? `${percent(assessment.removedPool.volumeShare)} of tracked volume · ${shortAddress(assessment.removedPool.address)}` : 'Largest pool removed',
    { tone: assessment && positionUsd > assessment.outageP10Usd ? 'warn' : assessment ? 'good' : '' }));
  card.append(grid);

  const bar = capacityBar(row);
  if (bar) {
    const legend = node('div', 'capacity-legend');
    legend.append(node('span', 'base', 'Baseline P10'), node('span', 'outage', 'Outage P10'), node('span', 'position', 'Position'));
    card.append(bar, legend);
  }
  return card;
}

/** The highlighted example: a recent check where the quote looked fine but the model flagged pool dependence. */
export function findShowcase(rows) {
  return rows.find(row => {
    const gap = quoteGap(row);
    return row.assessment?.status === 'pool_dependent' && gap !== null && row.assessment.markAt && row.quote?.receivedAt &&
      Math.abs(Date.parse(row.assessment.markAt) - Date.parse(row.quote.receivedAt)) <= 10 * 60_000 && Math.abs(gap) <= SLIP_THRESHOLD;
  }) ?? null;
}
