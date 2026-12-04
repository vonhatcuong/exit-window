import './shell.js';
import { api } from './session.js';
import { botSnippets, codeBlock } from './home.js';
import { exitPlanJup, executionReport } from './dev-fixtures.js';
import { node } from './format.js';

const el = id => document.getElementById(id);
const origin = location.origin;
const snippets = botSnippets(origin);
const pretty = value => JSON.stringify(value, null, 2);

el('quick-start-code').append(codeBlock('POST /api/exit-plan', snippets.curl, { caption: 'bash' }));
el('auth-code').append(codeBlock('Public sample, no key', snippets.sample, { caption: 'bash' }));

const planExcerpt = {
  ...exitPlanJup,
  insights: '… section 1 object (flow24h with 24 hourly buckets, topTraders, holdersTrend, token, concentration, warnings, reasons)',
  impact: { ...exitPlanJup.impact, curve: exitPlanJup.impact.curve.slice(0, 3).concat(['…']) },
  timing: { ...exitPlanJup.timing, profile: exitPlanJup.timing.profile.slice(0, 2).concat(['… 24 entries']) },
};
el('exit-plan-code').append(
  codeBlock('Request', pretty({ mint: exitPlanJup.mint, sizeUsd: exitPlanJup.sizeUsd, maxLossPct: exitPlanJup.maxLossPct }), { caption: 'POST body or GET query' }),
  codeBlock('Response', pretty(planExcerpt), { caption: 'recorded · JUP' }),
);

const reportExcerpt = { ...executionReport, trades: executionReport.trades.slice(0, 2).concat(['… up to 200 trades']) };
el('report-code').append(
  codeBlock('Request', snippets.report, { caption: 'bash' }),
  codeBlock('Response', pretty(reportExcerpt), { caption: 'recorded · 12 sells' }),
);

const endpoints = [
  ['POST', '/api/exit-plan', 'The plan for a size: verdict, score, capacity, impact, timing, stampede, ladder, blockers, actions.', 'verdict · exitScore · capacity.p10OutageUsd · ladder.recommendedSliceUsd · timing.nextBestStart'],
  ['GET', '/api/exit-plan?mint=&size=&maxLossPct=', 'Same as POST, for quick checks.', ''],
  ['GET', '/api/execution-report?wallet=&days=', 'Every sell of a wallet scored against the pool price in the minute before it, plus the ladder comparison.', 'totals.hiddenCostUsd · trades[] · byToken[] · ladderComparison[]'],
  ['GET', '/api/insights?mint=', 'Flow with real coverage, large sells, top traders, holders trend, token controls, concentration, impact and stampede.', 'flow24h.coverage · topTraders.sellDominance · stampede.level'],
  ['GET', '/api/market?mint=', 'Hourly pool history behind the P10 model, plus insights.', 'pools · timeline · insights'],
  ['GET', '/api/ladder?mint=&size=', 'Jupiter quotes around a size.', 'samples[].quote.outputUsdc · gapBps'],
  ['GET', '/api/quote?mint=&size=', 'One Jupiter quote for the full size.', 'outputUsdc · venues · receivedAt'],
  ['POST', '/api/watches', 'Start an Exit Watch; optional webhookUrl.', 'watch · key · webhook.secret (once)'],
  ['POST', '/api/watches/:id/test-webhook', 'Send a signed test event to the watch’s webhook.', ''],
  ['GET', '/actions/exit?mint=&usd=', 'Solana Action metadata; POST returns the transaction.', 'links.actions[] · transaction'],
  ['GET', '/api/sample?mint=', 'Public: the $5,000 plan for a preset market (JUP, WIF, JitoSOL). No key needed.', 'same shape as /api/exit-plan'],
  ['POST', '/mcp', 'Streamable HTTP MCP with the same tools.', 'plan_exit · wallet_execution_report'],
];
el('endpoint-table').querySelector('tbody').append(...endpoints.map(([method, route, purpose, fields]) => {
  const tr = node('tr');
  const first = node('td');
  const badge = node('span', 'method-badge', method);
  badge.dataset.method = method;
  first.append(badge, document.createTextNode(' '), node('code', '', route));
  tr.append(first, node('td', '', purpose), node('td', '', fields || '—'));
  return tr;
}));

const mcp = {
  claude: codeBlock('Claude Code', `# send your API key as the bearer token:\nclaude mcp add --transport http exit-window ${origin}/mcp --header "Authorization: Bearer $EXIT_WINDOW_KEY"\n\n# then in a session:\n#   plan_exit { "mint": "${exitPlanJup.mint}", "sizeUsd": 5000, "maxLossPct": 3 }`, { caption: 'CLI' }),
  codex: codeBlock('Codex', `codex mcp add exit-window --url ${origin}/mcp\n# remote with a secret in an env var:\ncodex mcp add exit-window --url ${origin}/mcp --bearer-token-env-var EXIT_WINDOW_KEY\n\n# local stdio from a checkout:\ncodex mcp add exit-window-local -- node "--env-file-if-exists=$PWD/.env" "$PWD/mcp.js"`, { caption: 'CLI' }),
  cursor: codeBlock('Cursor · .cursor/mcp.json', pretty({ mcpServers: { 'exit-window': { url: `${origin}/mcp`, headers: { Authorization: 'Bearer ${env:EXIT_WINDOW_KEY}' } } } }), { caption: 'JSON' }),
};
function selectMcp(client) {
  for (const tab of el('mcp-tabs').querySelectorAll('[role="tab"]')) tab.setAttribute('aria-selected', String(tab.dataset.client === client));
  el('mcp-code').replaceChildren(mcp[client]);
}
el('mcp-tabs').addEventListener('click', event => {
  const tab = event.target.closest('[role="tab"]');
  if (tab) selectMcp(tab.dataset.client);
});
selectMcp('claude');

el('webhook-code').append(
  codeBlock('Delivery', snippets.webhook, { caption: 'headers + body' }),
  codeBlock('Verify in Node', snippets.verify, { caption: 'HMAC-SHA256' }),
);
el('blink-code').append(codeBlock('Actions flow', snippets.blink, { caption: 'Solana Actions 2.4' }));

/* ---------- Try it ---------- */
let running;
el('try-form').addEventListener('submit', async event => {
  event.preventDefault();
  const mint = el('try-mint').value.trim();
  const size = el('try-size').valueAsNumber;
  const maxLossPct = el('try-loss').valueAsNumber;
  const status = el('try-status');
  const output = el('try-output');
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(mint)) return (status.textContent = 'Enter a Solana mint (32–44 base58 characters).');
  if (!(size >= 100 && size <= 10_000_000)) return (status.textContent = 'Size must be between $100 and $10,000,000.');
  running?.abort();
  const controller = new AbortController();
  running = controller;
  el('try-run').disabled = true;
  status.textContent = 'Calling /api/exit-plan…';
  output.replaceChildren();
  const started = performance.now();
  try {
    const params = new URLSearchParams({ mint, size: String(size) });
    if (Number.isFinite(maxLossPct)) params.set('maxLossPct', String(maxLossPct));
    const response = await api(`/api/exit-plan?${params}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { body = text; }
    const ms = Math.round(performance.now() - started);
    if (response.status === 404) {
      status.textContent = `HTTP 404 in ${ms} ms · /api/exit-plan is not deployed here yet. Showing the recorded JUP response so you can see the shape.`;
      output.append(codeBlock('Recorded response', pretty(planExcerpt), { caption: 'fixture' }));
      return;
    }
    status.textContent = `HTTP ${response.status} in ${ms} ms${response.headers.get('retry-after') ? ` · retry-after ${response.headers.get('retry-after')}s` : ''}`;
    if (response.status === 401) status.textContent += ' · this call needs an account: sign in from the header, then run it again. A bot sends an API key instead.';
    output.append(codeBlock(response.ok ? 'Response' : 'Error', typeof body === 'string' ? body : pretty(body), { caption: response.ok ? `${body.verdict ?? ''} · score ${body.exitScore?.value ?? '—'}` : '' }));
  } catch (error) {
    if (!controller.signal.aborted) status.textContent = `Request failed: ${error.message}`;
  } finally {
    if (running === controller) {
      running = undefined;
      el('try-run').disabled = false;
    }
  }
});
