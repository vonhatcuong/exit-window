import './shell.js';
import { MARKETS, marketPath } from './markets.js';
import { featureList } from './features.js';
import { describeTourSource, renderBotsStrip, renderTour, buildTourSkeleton } from './home.js';
import { renderProofStrip } from './live-proof-summary.js';
import { exitPlanView } from './exit-plan-view.js';
import { money, node } from './format.js';
import { currentSession, onSession, ready } from './session.js';

/** The public landing page: what the product does, shown with a live plan for a preset market. */

const EXTRA = [
  ['Wallet report', 'What your past sells really cost, measured against the pool price one minute before each fill.', '/app/wallet'],
  ['Settings and API keys', 'Set your default size, loss budget and webhook, and create API keys for your bots.', '/app/settings'],
];

const el = id => document.getElementById(id);
let sampleRequest;
let proofPayload = null;

function renderFeatures() {
  const mint = MARKETS[0].mint;
  const items = [
    ...featureList().map(feature => [feature.label, `${feature.question} ${feature.text}`, marketPath(mint, feature.id)]),
    ...EXTRA,
  ].map(([title, text, href], index) => {
    const item = node('li', 'feature-item');
    const link = node('a', 'feature-link');
    link.href = href;
    link.append(node('span', 'feature-index', String(index + 1).padStart(2, '0')), node('h3', '', title), node('p', 'muted', text),
      node('span', 'feature-open', 'Open in the app'));
    item.append(link);
    return item;
  });
  el('feature-list').replaceChildren(...items);
}

function renderSampleCard(plan) {
  const view = exitPlanView(plan, { origin: location.origin });
  const card = el('sample-card');
  card.setAttribute('aria-busy', 'false');
  el('sample-verdict').dataset.tone = view.verdict.tone;
  el('sample-verdict-label').textContent = view.verdict.label;
  el('sample-verdict-text').textContent = view.verdict.text;
  el('sample-size').textContent = money(plan.sizeUsd);
  el('sample-score').textContent = view.score.ok ? String(view.score.value) : '—';
  el('sample-band').textContent = view.score.ok ? `${view.score.band} · out of 100` : '';
  const bar = key => view.capacity.ok ? view.capacity.bars.find(item => item.key === key)?.text ?? '—' : '—';
  el('sample-now').textContent = bar('now');
  el('sample-p10').textContent = bar('outage');
}

function renderSwitch(active) {
  el('sample-switch').replaceChildren(...MARKETS.map(market => {
    const button = node('button', '', market.symbol);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(market.mint === active));
    button.addEventListener('click', () => loadSample(market.mint));
    return button;
  }));
}

async function loadSample(mint) {
  sampleRequest?.abort();
  const controller = new AbortController();
  sampleRequest = controller;
  renderSwitch(mint);
  el('sample-card').setAttribute('aria-busy', 'true');
  const grid = el('tour-grid');
  const badge = el('tour-badge');
  let plan = null;
  let live = false;
  try {
    const response = await fetch(`/api/sample?${new URLSearchParams({ mint })}`, { signal: controller.signal });
    if (response.ok) {
      plan = await response.json();
      live = true;
    }
  } catch { /* fall through to the recorded plan */ }
  if (controller.signal.aborted) return;
  if (!plan) ({ exitPlanJup: plan } = await import('./dev-fixtures.js'));
  if (controller.signal.aborted) return;
  const strip = el('proof-strip');
  renderTour(grid, plan, { origin: location.origin, proofStrip: strip });
  if (proofPayload) renderProofStrip(strip, proofPayload);
  renderSampleCard(plan);
  const source = describeTourSource(plan, live);
  el('tour-caption').textContent = source.caption;
  el('sample-source').textContent = live ? 'Live market data · updated every few minutes' : 'Saved example · live data is unavailable right now';
  badge.dataset.live = String(live);
  badge.lastElementChild.textContent = source.badge;
}

async function loadProof() {
  const strip = el('proof-strip');
  try {
    const response = await fetch('/api/live-proof', { cache: 'no-store' });
    if (!response.ok) throw new Error('Live proof unavailable');
    proofPayload = await response.json();
    renderProofStrip(strip, proofPayload);
  } catch {
    strip.hidden = true;
  }
}

function paintAccess() {
  const signedIn = !!currentSession();
  el('hero-open').textContent = signedIn ? 'Open the app' : 'Sign in to open the app';
  el('hero-note').hidden = signedIn;
}

renderFeatures();
buildTourSkeleton(el('tour-grid'));
renderBotsStrip(el('bots-strip-grid'), location.origin);
loadProof();
loadSample(MARKETS[0].mint);
onSession(paintAccess);
ready().then(state => {
  if (state.mode === 'open') {
    el('hero-open').textContent = 'Open the app';
    el('hero-note').textContent = 'Sign-in is turned off on this server. Open the app directly.';
  } else paintAccess();
}, () => {});
