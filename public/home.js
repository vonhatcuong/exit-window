import { exitPlanView } from './exit-plan-view.js';
import { insightCards, insightsView } from './insights.js';
import { renderCapacity, renderImpactCurve, renderScore, renderTiming } from './exit-plan-render.js';
import { money, node, stampUtc } from './format.js';

/** Home page: the product tour rendered from an exit plan, and the "built for bots" snippets. */

const TOUR = [
  { id: 'score', step: 1, span: 5, title: 'Exit Score', why: 'One number a bot can threshold, with every factor and its weight shown.' },
  { id: 'capacity', step: 2, span: 7, title: 'Capacity now · P10 · largest pool offline', why: 'How much sells in 24 hours right now, on a bad day, and on a bad day with the busiest pool gone.' },
  { id: 'impact', step: 3, span: 7, title: 'Realized impact curve', why: 'What selling actually did to the price in the covered minutes, next to what Jupiter quotes right now.' },
  { id: 'timing', step: 4, span: 5, title: 'Timing profile', why: 'Which UTC hours carry capacity and which to avoid, so a bot can schedule the exit.' },
  { id: 'flow', step: 5, span: 7, title: 'Sell flow', why: 'Hourly buys against sells for the real covered window, never relabelled as 24h when it is not.' },
  { id: 'stampede', step: 6, span: 5, title: 'Stampede detector', why: 'This hour’s sell share and large-sell cluster against the window’s distribution.' },
  { id: 'traders', step: 7, span: 4, title: 'Top traders', why: 'Who dominates the sells and whether they trade like a bot.' },
  { id: 'holders', step: 8, span: 4, title: 'Holders trend', why: 'Seven days of holder count; a −5% slide is a warning.' },
  { id: 'sells', step: 9, span: 4, title: 'Largest sells', why: 'The biggest single sells in the window, each with its transaction.' },
  { id: 'proof', step: 10, span: 12, title: 'Live Proof', why: 'Real purchases re-checked against the model, so the score has a public calibration.' },
];

function tourCard(config) {
  const card = node('article', 'tour-card');
  card.dataset.span = String(config.span);
  card.dataset.tour = config.id;
  const header = node('header');
  const text = node('div');
  text.append(node('h3', '', config.title), node('p', 'muted', config.why));
  header.append(text, node('span', 'tour-step', String(config.step)));
  card.append(header, node('div', 'tour-body'));
  return card;
}

export function buildTourSkeleton(grid) {
  const cards = new Map();
  for (const config of TOUR) {
    const card = tourCard(config);
    card.dataset.skeleton = 'true';
    const body = card.querySelector('.tour-body');
    const skeleton = node('div', 'skeleton');
    skeleton.setAttribute('aria-hidden', 'true');
    skeleton.append(node('i'), node('i'), node('i'));
    skeleton.lastChild.style.height = '120px';
    body.append(skeleton);
    cards.set(config.id, card);
  }
  grid.replaceChildren(...cards.values());
  return cards;
}

/** Renders the tour from a plan (live or fixture). Returns the card map so the proof strip can be slotted in. */
export function renderTour(grid, plan, { origin, proofStrip = null } = {}) {
  const cards = buildTourSkeleton(grid);
  const view = exitPlanView(plan, { origin });
  const insights = insightsView(plan?.insights);
  const body = id => {
    const card = cards.get(id);
    card.dataset.skeleton = 'false';
    const target = card.querySelector('.tour-body');
    target.replaceChildren();
    return target;
  };
  renderScore(body('score'), view.score);
  renderCapacity(body('capacity'), view.capacity);
  renderImpactCurve(body('impact'), view.impact);
  renderTiming(body('timing'), view.timing);
  if (insights) {
    const [flow, largeFlow, stampede, traders, holders, sells] = insightCards(insights);
    body('flow').append(...[flow, largeFlow].filter(Boolean));
    body('stampede').append(stampede);
    body('traders').append(traders);
    body('holders').append(holders);
    body('sells').append(sells);
  } else {
    for (const id of ['flow', 'stampede', 'traders', 'holders', 'sells']) body(id).append(node('p', 'muted', 'Insights unavailable for this plan.'));
  }
  const proof = body('proof');
  if (proofStrip) proof.append(proofStrip);
  proof.append(node('p', 'muted proof-fallback', 'Live Proof sampling is not running on this deployment, so there is no calibration board to show here.'));
  return view;
}

export function describeTourSource(plan, live) {
  const symbol = plan?.token?.symbol ?? 'JUP';
  const size = money(plan?.sizeUsd ?? 5000);
  return {
    caption: `The same models that power POST /api/exit-plan, rendered for a ${size} ${symbol} exit${plan?.asOf ? ` as of ${stampUtc(plan.asOf)}` : ''}.`,
    badge: live ? `Live · ${plan?.provider ?? 'CoinGecko'}` : 'Sample · recorded plan, backend offline',
  };
}

/* ---------- Code blocks with copy buttons (shared with /bots) ---------- */

export function codeBlock(title, code, { caption = '' } = {}) {
  const wrap = node('div', 'code-wrap');
  if (title) {
    const head = node('p', 'code-title', title);
    if (caption) head.append(node('span', '', caption));
    wrap.append(head);
  }
  const pre = node('pre', 'code-block');
  pre.tabIndex = 0;
  pre.append(node('code', '', code));
  const button = node('button', 'copy-button', 'Copy');
  button.type = 'button';
  button.setAttribute('aria-label', `Copy ${title || 'snippet'}`);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      button.dataset.copied = 'true';
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Select to copy';
      const range = document.createRange();
      range.selectNodeContents(pre.firstChild);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    }
    setTimeout(() => {
      button.dataset.copied = 'false';
      button.textContent = 'Copy';
    }, 1600);
  });
  const holder = node('div', 'code-wrap');
  holder.append(pre, button);
  wrap.append(holder);
  return wrap;
}

export function botSnippets(origin, mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN') {
  const base = origin.replace(/\/$/, '');
  return {
    curl: `curl -s ${base}/api/exit-plan \\
  -H "authorization: Bearer $EXIT_WINDOW_KEY" \\
  -H 'content-type: application/json' \\
  -d '{"mint":"${mint}","sizeUsd":5000,"maxLossPct":3}' \\
  | jq '{verdict, score: .exitScore.value, band: .exitScore.band,
         p10: .capacity.p10OutageUsd, slice: .ladder.recommendedSliceUsd,
         nextBest: .timing.nextBestStart, stampede: .stampede.level}'`,
    mcp: `{
  "mcpServers": {
    "exit-window": {
      "type": "http",
      "url": "${base}/mcp",
      "headers": { "Authorization": "Bearer <your API key>" }
    }
  }
}
// then: plan_exit { "mint": "${mint}", "sizeUsd": 5000 }`,
    mcpCli: `claude mcp add --transport http exit-window ${base}/mcp
codex mcp add exit-window --url ${base}/mcp`,
    webhook: `POST https://bot.example.com/exit-window
content-type: application/json
x-exit-window-event: exit_watch
x-exit-window-signature: sha256=3f1c…e9a2   // HMAC-SHA256(raw body, secret)

{
  "event": "exit_watch",
  "watchId": "w_8f2…",
  "mint": "${mint}",
  "at": "2026-12-04T13:05:00.000Z",
  "changes": [
    { "field": "verdict", "from": "fits", "to": "tight" },
    { "field": "exitScore.band", "from": "open", "to": "narrow" }
  ],
  "current": { "verdict": "tight", "capacity": { "p10Usd": 41000 }, "blockers": 1 }
}`,
    verify: `import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyExitWindow(rawBody, header, secret) {
  const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
  return header?.length === expected.length && timingSafeEqual(Buffer.from(header), Buffer.from(expected));
}`,
    blink: `GET  ${base}/actions.json
GET  ${base}/actions/exit?mint=${mint}&usd=1250
POST ${base}/actions/exit?mint=${mint}&usd=1250
     { "account": "<your wallet pubkey>" }   →   { "transaction": "<base64, you sign>" }

Share: https://dial.to/?action=solana-action:${encodeURIComponent(`${base}/actions/exit?mint=${mint}&usd=1250`)}`,
    sample: `curl -s '${base}/api/sample?mint=${mint}' | jq '{verdict, score: .exitScore.value}'`,
    report: `curl -s '${base}/api/execution-report?wallet=<address>&days=30' \\
  -H "authorization: Bearer $EXIT_WINDOW_KEY" \\
  | jq '{sells: .totals.sells, soldUsd: .totals.soldUsd, hiddenCostUsd: .totals.hiddenCostUsd, worst: .totals.worst}'`,
  };
}

export function renderBotsStrip(grid, origin) {
  const snippets = botSnippets(origin);
  grid.replaceChildren(
    codeBlock('One call for the plan', snippets.curl, { caption: 'HTTP' }),
    codeBlock('Same tool over MCP', snippets.mcp, { caption: 'plan_exit' }),
    codeBlock('Webhook when the window moves', snippets.webhook, { caption: 'signed' }),
  );
}
