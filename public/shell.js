import { currentSession, loginPath, onSession, ready, sessionMode, signOut, walletOf } from './session.js';

/**
 * The header every page shares. A page declares `<header class="topbar" data-nav="markets">` and this module
 * fills it in as soon as it is imported, so page scripts can rely on the header's ids.
 */
const LINKS = [
  { id: 'markets', href: '/app', label: 'Markets', gated: true },
  { id: 'wallet', href: '/app/wallet', label: 'Wallet report', gated: true },
  { id: 'bots', href: '/bots', label: 'For bots' },
  { id: 'proof', href: '/live-proof', label: 'Live proof' },
  { id: 'settings', href: '/app/settings', label: 'Settings', gated: true },
];

function element(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === true) node.setAttribute(name, '');
    else if (value !== false && value !== null && value !== undefined) node.setAttribute(name, value);
  }
  node.append(...children);
  return node;
}

function build(header) {
  const brandMark = element('span', { class: 'brand-mark', 'aria-hidden': 'true' }, element('i'), element('i'), element('i'));
  const brand = element('a', { class: 'brand', href: '/', 'aria-label': 'Exit Window home' }, brandMark, 'Exit', element('span', {}, 'Window'));
  const nav = element('nav', { class: 'header-nav', 'aria-label': 'Main navigation' });
  for (const link of LINKS) {
    const anchor = element('a', { href: link.href, id: `nav-${link.id}` }, link.label);
    if (link.gated) anchor.dataset.gated = 'true';
    if (header.dataset.nav === link.id) anchor.setAttribute('aria-current', 'page');
    nav.append(anchor);
  }
  const actions = element('div', { class: 'header-actions' }, element('span', { class: 'network' }, element('i'), ' Solana mainnet'));
  if (document.getElementById('method-dialog')) {
    actions.append(element('button', { class: 'button quiet small', id: 'method-button', type: 'button', 'aria-label': 'Methodology' },
      element('span', { class: 'method-label' }, 'Methodology'), element('span', { class: 'method-icon', 'aria-hidden': 'true' }, '?')));
  }
  actions.append(element('div', { class: 'account-control', id: 'account-control', hidden: true },
    element('a', { class: 'button primary small', id: 'account-sign-in', href: '/login', hidden: true }, 'Sign in'),
    element('details', { class: 'account-menu', id: 'account-menu', hidden: true },
      element('summary', { class: 'button small', id: 'account-summary' }, 'Account'),
      element('div', { class: 'account-panel' },
        element('p', { class: 'account-wallet', id: 'account-wallet' }),
        element('a', { href: '/app/settings', id: 'account-settings' }, 'Settings and API keys'),
        element('button', { id: 'import-watches', type: 'button', hidden: true }, 'Import browser watches'),
        element('button', { id: 'watch-sign-out', type: 'button' }, 'Sign out'))),
    element('p', { class: 'account-status', id: 'account-status', role: 'status' })));
  header.replaceChildren(element('div', { class: 'topbar-inner' }, brand, nav, actions));
}

function paint() {
  const mode = sessionMode();
  const session = currentSession();
  const control = document.getElementById('account-control');
  const menu = document.getElementById('account-menu');
  const signIn = document.getElementById('account-sign-in');
  const summary = document.getElementById('account-summary');
  control.hidden = mode !== 'accounts';
  signIn.hidden = !!session;
  signIn.href = location.pathname.startsWith('/app') ? loginPath() : '/login';
  menu.hidden = !session;
  if (!session) menu.open = false;
  const wallet = walletOf(session);
  summary.textContent = wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'Account';
  if (wallet) summary.setAttribute('aria-label', `Signed in as wallet ${wallet}`);
  else summary.removeAttribute('aria-label');
  document.getElementById('account-wallet').textContent = wallet || 'Solana account';
  // A lock marks the pages that will ask a signed-out visitor to sign in.
  document.documentElement.dataset.signedIn = String(mode === 'open' || !!session);
}

function wire() {
  const menu = document.getElementById('account-menu');
  const status = document.getElementById('account-status');
  menu.addEventListener('toggle', () => {
    if (menu.open) status.textContent = '';
  });
  document.addEventListener('pointerdown', event => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.open) {
      menu.open = false;
      document.getElementById('account-summary').focus();
    }
  });
  document.getElementById('watch-sign-out').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await signOut();
      if (location.pathname.startsWith('/app')) location.assign('/');
    } catch (error) {
      menu.open = false;
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

const header = document.querySelector('header.topbar');
if (header) {
  build(header);
  wire();
  onSession(paint);
  ready().then(paint, error => {
    document.getElementById('account-control').hidden = false;
    document.getElementById('account-status').textContent = error.message;
  });
}
