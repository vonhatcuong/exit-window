import { createHmac } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { PublicError } from './data.js';

export const WEBHOOK_DELAYS_MS = [0, 30_000, 5 * 60_000];
const TIMEOUT_MS = 5000;
const MAX_URL_LENGTH = 500;

export function checkWebhookUrl(value) {
  if (value === undefined || value === null || value === '') return null;
  let url;
  try {
    url = new URL(String(value));
  } catch {
    throw new PublicError('Enter an https webhook URL.', 400);
  }
  const host = url.hostname.toLowerCase();
  if (url.protocol !== 'https:' || String(value).length > MAX_URL_LENGTH || url.username || url.password ||
      host === 'localhost' || host.endsWith('.localhost') || /^[\d.]+$/.test(host) || host.startsWith('[')) {
    throw new PublicError('Webhook URLs must be https, at most 500 characters, and point at a public host name.', 400);
  }
  return url.href;
}

export function signBody(secret, body) {
  return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
}

// Three attempts (0 s, 30 s, 5 min). Resolves with the final status; never throws.
export async function deliverWebhook({ url, secret, payload, fetch = globalThis.fetch, delays = WEBHOOK_DELAYS_MS }) {
  const body = JSON.stringify(payload);
  const headers = {
    'content-type': 'application/json',
    'x-exit-window-signature': signBody(secret, body),
    'x-exit-window-event': payload.event,
    'user-agent': 'ExitWindow-Webhook/1.5',
  };
  let status = 'failed';
  for (const [attempt, wait] of delays.entries()) {
    if (wait) await delay(wait);
    try {
      const response = await fetch(url, { method: 'POST', headers, body, redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT_MS) });
      await response.body?.cancel?.();
      status = `${response.status}`;
      if (response.ok) return { status: `delivered ${response.status}`, attempts: attempt + 1, at: new Date().toISOString() };
      status = `failed ${response.status}`;
    } catch (error) {
      status = `failed ${error?.name === 'TimeoutError' ? 'timeout' : 'network'}`;
    }
  }
  return { status, attempts: delays.length, at: new Date().toISOString() };
}

export function webhookPayload(watch, changes, current, at = new Date().toISOString()) {
  return { event: 'exit_watch', watchId: watch.id, mint: watch.mint, at, changes, current };
}
