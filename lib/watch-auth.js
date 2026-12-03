import { createClient } from '@supabase/supabase-js';
import { PublicError } from './data.js';

export function configureWatchAuth(env = process.env) {
  const { SUPABASE_URL: rawUrl, SUPABASE_PUBLISHABLE_KEY: publishableKey, SUPABASE_SITE_URL: siteUrl } = env;
  if (!rawUrl && !publishableKey) return null;
  if (!rawUrl || !publishableKey?.startsWith('sb_publishable_')) {
    throw new Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to enable watch accounts.');
  }
  const url = new URL(rawUrl).origin;
  const issuer = `${url}/auth/v1`;
  const supabase = createClient(url, publishableKey, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });

  async function verifyOwner(authorization) {
    const token = authorization.match(/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i)?.[1];
    if (!token) return null;
    const { data, error } = await supabase.auth.getClaims(token);
    if (error?.status >= 500) throw new PublicError('Sign-in verification is temporarily unavailable.', 503);
    const claims = data?.claims;
    if (error || claims?.iss !== issuer || claims.aud !== 'authenticated' ||
        claims.role !== 'authenticated' || claims.is_anonymous ||
        claims.app_metadata?.provider !== 'web3' || typeof claims.sub !== 'string' || !claims.sub) {
      return null;
    }
    return `${issuer}:${claims.sub}`;
  }

  return { config: { url, publishableKey, siteUrl: siteUrl ? new URL(siteUrl).origin : null }, verifyOwner };
}
