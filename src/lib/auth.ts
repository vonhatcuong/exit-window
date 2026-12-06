import { useEffect, useState } from 'react';
import { getOrCreateLocalWallet, getSavedLocalWalletAddress } from '@/lib/local-wallet';

export interface AuthConfig {
  url: string;
  publishableKey: string;
  siteUrl?: string;
}

export interface AuthSession {
  access_token: string;
  user: {
    id: string;
    user_metadata?: { address?: string };
    identities?: Array<{ provider: string; identity_data?: { address?: string } }>;
  };
}

export interface SessionState {
  mode: 'loading' | 'open' | 'accounts' | 'elsewhere';
  config: AuthConfig | null;
  auth: any | null;
  session: AuthSession | null;
}

let state: SessionState = { mode: 'loading', config: null, auth: null, session: null };
let loadingPromise: Promise<SessionState> | null = null;
const listeners = new Set<(s: SessionState) => void>();

function notify() {
  for (const l of listeners) l({ ...state });
}

export function safeNext(next: string | null): string {
  return typeof next === 'string' &&
    /^\/app(?:[/?#]|$)/.test(next) &&
    !next.includes('//') &&
    !next.includes('..') &&
    !next.includes('\\')
    ? next
    : '/app';
}

export function walletOf(session: AuthSession | null): string {
  const user = session?.user;
  const addr =
    user?.user_metadata?.address ??
    user?.identities?.find((id) => id.provider === 'web3')?.identity_data?.address;
  return typeof addr === 'string' && addr.length >= 32 ? addr : '';
}

async function initSession(): Promise<SessionState> {
  const res = await fetch('/api/auth/config');
  if (!res.ok) throw new Error('Sign-in service unavailable.');
  const config: AuthConfig | null = await res.json();
  if (!config) {
    state = { mode: 'open', config: null, auth: null, session: null };
    notify();
    return state;
  }
  if (config.siteUrl && config.siteUrl !== location.origin) {
    state = { mode: 'elsewhere', config, auth: null, session: null };
    notify();
    return state;
  }
  const { createClient } = await import('@supabase/supabase-js');
  const auth = createClient(config.url, config.publishableKey, {
    auth: { detectSessionInUrl: false },
  }).auth;
  const { data } = await auth.getSession();
  state = {
    mode: 'accounts',
    config,
    auth,
    session: (data.session as AuthSession | null) ?? null,
  };
  auth.onAuthStateChange((_event, next) => {
    state = { ...state, session: (next as AuthSession | null) ?? null };
    notify();
  });
  notify();
  return state;
}

export function loadSession(): Promise<SessionState> {
  loadingPromise ??= initSession().catch((err) => {
    loadingPromise = null;
    throw err;
  });
  return loadingPromise;
}

export function useSession(): SessionState {
  const [snap, setSnap] = useState<SessionState>(state);
  useEffect(() => {
    const fn = (next: SessionState) => setSnap(next);
    listeners.add(fn);
    loadSession().catch(() => {});
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return snap;
}

export async function signInWithSolana(): Promise<AuthSession> {
  const cur = await loadSession();
  if (!cur.auth) throw new Error('Account sign-in is disabled on this server.');
  const w = (window as any).phantom?.solana ?? (window as any).solana;
  if (!w) throw new Error('Install or unlock a Solana wallet (Phantom or Solflare) in this browser.');
  let signer = w;
  if (typeof w.signIn !== 'function') {
    if (typeof w.connect !== 'function' || typeof w.signMessage !== 'function') {
      throw new Error('This wallet does not support Solana message signing.');
    }
    const { publicKey } = await w.connect();
    signer = {
      publicKey,
      async signMessage(bytes: Uint8Array) {
        const result = await w.signMessage(bytes, 'utf8');
        return result.signature ?? result;
      },
    };
  }
  const { data, error } = await cur.auth.signInWithWeb3({
    chain: 'solana',
    wallet: signer,
    statement: 'Sign in to Exit Window. This proves you own this wallet and cannot move funds.',
    options: { url: new URL(location.pathname, location.origin).href },
  });
  if (error || !data?.session) throw new Error(error?.message ?? 'Solana sign-in did not complete.');
  state = { ...state, session: data.session as AuthSession };
  notify();
  return data.session as AuthSession;
}

export function isLocalWalletSession(session: AuthSession | null): boolean {
  const addr = walletOf(session);
  const local = getSavedLocalWalletAddress();
  return Boolean(addr && local && addr === local);
}

export async function signInWithLocalWallet(): Promise<AuthSession> {
  const cur = await loadSession();
  if (!cur.auth) {
    if (cur.mode === 'elsewhere' && cur.config?.siteUrl) {
      throw new Error(`Sign-in requires visiting ${cur.config.siteUrl}.`);
    }
    throw new Error('Account sign-in is disabled on this server.');
  }
  const signer = await getOrCreateLocalWallet();
  const { data, error } = await cur.auth.signInWithWeb3({
    chain: 'solana',
    wallet: signer,
    statement: 'Sign in to Exit Window. This proves you own this wallet and cannot move funds.',
    options: { url: new URL(location.pathname, location.origin).href },
  });
  if (error || !data?.session) {
    throw new Error(error?.message ?? 'Local Solana wallet sign-in did not complete.');
  }
  state = { ...state, session: data.session as AuthSession };
  notify();
  return data.session as AuthSession;
}

export async function signOutSession() {
  if (state.auth) await state.auth.signOut();
  state = { ...state, session: null };
  notify();
}

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (state.session?.access_token) {
    headers.set('authorization', `Bearer ${state.session.access_token}`);
  }
  return fetch(input, { ...init, headers });
}
