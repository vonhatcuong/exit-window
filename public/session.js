import { createWatchAuth } from './wallet-sign-in.js';

/**
 * One browser session for every page. `ready()` resolves to the state below; gated pages call
 * `requireSession()` and every call to a protected API goes through `api()`.
 *
 * mode 'open'      the server has no accounts configured, nothing is gated
 * mode 'accounts'  Supabase Sign-in-with-Solana; `session` is null when signed out
 * mode 'elsewhere' accounts live on another origin (`config.siteUrl`)
 */
let state = { mode: 'loading', config: null, auth: null, session: null };
let loading;
const listeners = new Set();

/** Only in-app paths are accepted as a return target, so `next` cannot send a visitor off-site. */
export function safeNext(next) {
  return typeof next === 'string' && /^\/app(?:[/?#]|$)/.test(next) && !next.includes('//') && !next.includes('..') && !next.includes('\\') ? next : '/app';
}

export function loginPath(next = location.pathname + location.search + location.hash) {
  return `/login?next=${encodeURIComponent(safeNext(next))}`;
}

/** The wallet address behind a Supabase web3 session, or ''. */
export function walletOf(session) {
  const user = session?.user;
  const address = user?.user_metadata?.address ??
    user?.identities?.find(identity => identity.provider === 'web3')?.identity_data?.address;
  return typeof address === 'string' && address.length >= 32 ? address : '';
}

function setSession(next) {
  const changed = state.session?.user.id !== next?.user.id;
  state = { ...state, session: next };
  if (changed) for (const listener of listeners) listener(next);
}

async function load() {
  const response = await fetch('/api/auth/config');
  if (!response.ok) throw new Error('Sign-in is temporarily unavailable. Reload to try again.');
  const config = await response.json();
  if (!config) return (state = { mode: 'open', config: null, auth: null, session: null });
  if (config.siteUrl && config.siteUrl !== location.origin) {
    return (state = { mode: 'elsewhere', config, auth: null, session: null });
  }
  const auth = await createWatchAuth(config);
  const { data, error } = await auth.getSession();
  if (error) throw error;
  state = { mode: 'accounts', config, auth, session: data.session };
  // Token refreshes arrive here too, so the stored session always carries a usable token.
  auth.onAuthStateChange((_event, next) => setSession(next));
  return state;
}

export function ready() {
  loading ??= load().catch(error => {
    loading = undefined;
    throw error;
  });
  return loading;
}

export const currentSession = () => state.session;
export const sessionMode = () => state.mode;

/** Calls `listener(session)` when the signed-in account changes (sign-in, sign-out, another account). */
export function onSession(listener) {
  listeners.add(listener);
}

export function authHeaders() {
  return state.session ? { authorization: `Bearer ${state.session.access_token}` } : {};
}

/** Resolves once the visitor may use a gated page; otherwise sends them to sign in and never resolves. */
export async function requireSession() {
  const current = await ready();
  if (current.mode === 'elsewhere') {
    location.replace(new URL(location.pathname + location.search, current.config.siteUrl).href);
    return new Promise(() => {});
  }
  if (current.mode === 'accounts' && !current.session) {
    location.replace(loginPath());
    return new Promise(() => {});
  }
  document.documentElement.dataset.gate = 'open';
  return current;
}

/** `fetch` for the protected API: adds the bearer token and sends an expired session back to sign in. */
export async function api(path, options = {}) {
  await ready();
  if (state.auth) {
    const { data } = await state.auth.getSession();
    if (data.session !== state.session) setSession(data.session);
  }
  const response = await fetch(path, { ...options, headers: { ...options.headers, ...authHeaders() } });
  if (response.status === 401 && state.mode === 'accounts' && document.documentElement.dataset.gate) {
    location.assign(loginPath());
  }
  return response;
}

export async function signOut() {
  if (!state.auth) return;
  const { error } = await state.auth.signOut({ scope: 'local' });
  if (error) throw error;
  setSession(null);
}
