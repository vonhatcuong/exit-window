import { exitPlanView } from './exit-plan-view.js';
import { insightCards, insightsView } from './insights.js';
import { renderCapacity, renderImpactCurve, renderScore, renderTiming } from './exit-plan-render.js';
import { money, node, stampUtc } from './format.js';

/** Home page: the product tour rendered from an exit plan, and the "built for bots" snippets. */

const TOUR = [
  { id: 'score', step: 1, span: 5, title: 'Exit Score', why: 'One number your bot can set a threshold on, with every factor and its weight shown.' },
  { id: 'capacity', step: 2, span: 7, title: 'Exit capacity', why: 'How much you can sell in 24 hours: today, on a bad day, and on a bad day without the largest pool.' },
  { id: 'impact', step: 3, span: 7, title: 'Realized impact curve', why: 'How far past selling moved the price, next to what Jupiter quotes right now.' },
  { id: 'timing', step: 4, span: 5, title: 'Timing profile', why: 'The UTC hours with the most room to sell, and the hours to avoid.' },
  { id: 'flow', step: 5, span: 7, title: 'Sell flow', why: 'Buys against sells across the latest trades, so you can see which side is in control.' },
  { id: 'stampede', step: 6, span: 5, title: 'Stampede detector', why: 'Flags when selling in the latest hour runs well above this token’s normal.' },
  { id: 'traders', step: 7, span: 4, title: 'Top traders', why: 'Who does most of the selling, and whether they trade like bots.' },
  { id: 'holders', step: 8, span: 4, title: 'Holders trend', why: 'Holder count over seven days. A 5% drop raises a warning.' },
  { id: 'sells', step: 9, span: 4, title: 'Largest sells', why: 'The largest single sells in the window, each linked to its transaction.' },
  { id: 'proof', step: 10, span: 12, title: 'Live Proof', why: 'Real purchases, re-checked against the model every five minutes, so you can judge the score on its record.' },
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
  proof.append(node('p', 'muted proof-fallback', 'Live Proof isn’t running on this server, so there is no record to show yet.'));
  return view;
}

export function describeTourSource(plan, live) {
  const symbol = plan?.token?.symbol ?? 'JUP';
  const size = money(plan?.sizeUsd ?? 5000);
  return {
    caption: `A ${size} ${symbol} exit, planned on live data${plan?.asOf ? ` as of ${stampUtc(plan.asOf)}` : ''}. Your bot gets the same numbers from one API call.`,
    badge: live ? 'Live data · CoinGecko' : 'Saved example · live data unavailable',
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
