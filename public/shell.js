import { currentSession, loginPath, onSession, ready, sessionMode, signOut, walletOf } from './session.js';

/**
 * The header every page shares. A page declares `<header class="topbar" data-nav="markets">` and this module
 * fills it in as soon as it is imported, so page scripts can rely on the header's ids.
 */
const PUBLIC_LINKS = [
  { id: 'tools', href: '/#features', label: 'Tools' },
  { id: 'bots', href: '/bots', label: 'For bots' },
  { id: 'proof', href: '/live-proof', label: 'Live proof' },
];
const APP_LINKS = [
  { id: 'markets', href: '/app', label: 'Markets' },
  { id: 'wallet', href: '/app/wallet', label: 'Wallet report' },
  { id: 'bots', href: '/bots', label: 'For bots' },
  { id: 'proof', href: '/live-proof', label: 'Live proof' },
];

/**
 * A visitor sees the public pages and "Sign in". The app's pages show up once there is a session (or the
 * server runs without accounts); settings and API keys live in the account menu, not in the bar.
 * Before the session is known, guess from the page and from Supabase's stored session so the bar does not flip.
 */
function looksSignedIn() {
  if (location.pathname.startsWith('/app')) return true;
  try {
    return Object.keys(localStorage).some(key => /^sb-.+-auth-token$/.test(key));
  } catch {
    return false;
  }
}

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
  const brand = element('a', { class: 'brand', id: 'brand-link', href: '/', 'aria-label': 'Exit Window home' }, brandMark, 'Exit', element('span', {}, 'Window'));
  const nav = element('nav', { class: 'header-nav', id: 'header-nav', 'aria-label': 'Main navigation' });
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
        element('a', { href: '/app/settings', id: 'account-settings' }, 'Settings'),
        element('a', { href: '/app/settings#keys', id: 'account-keys' }, 'API keys'),
        element('button', { id: 'import-watches', type: 'button', hidden: true }, 'Import browser watches'),
        element('button', { id: 'watch-sign-out', type: 'button' }, 'Sign out'))),
    element('p', { class: 'account-status', id: 'account-status', role: 'status' })));
  header.replaceChildren(element('div', { class: 'topbar-inner' }, brand, nav, actions));
  if (header.dataset.nav === 'settings') document.getElementById('account-settings').setAttribute('aria-current', 'page');
  paintNav(looksSignedIn());
}

function paintNav(inApp) {
  const header = document.querySelector('header.topbar');
  const nav = document.getElementById('header-nav');
  if (nav.dataset.app === String(inApp)) return;
  nav.dataset.app = String(inApp);
  document.getElementById('brand-link').href = inApp ? '/app' : '/';
  nav.replaceChildren(...(inApp ? APP_LINKS : PUBLIC_LINKS).map(link => {
    const anchor = element('a', { href: link.href, id: `nav-${link.id}` }, link.label);
    if (header.dataset.nav === link.id) anchor.setAttribute('aria-current', 'page');
    return anchor;
  }));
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
  document.documentElement.dataset.signedIn = String(mode === 'open' || !!session);
  if (mode !== 'loading') paintNav(mode === 'open' || !!session);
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
