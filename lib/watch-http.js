import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { MAX_POSITION_USD, MIN_POSITION_USD } from '../public/markets.js';
import { checkMint, PublicError } from './data.js';
import { clientIp } from './rate-limit.js';
import { hashCredential } from './watch-store.js';
import { evaluateWatch } from './watch-rules.js';
import { checkWebhookUrl, deliverWebhook, webhookPayload } from './webhook.js';

const SESSION_COOKIE = 'ew_session';
const SESSION_MAX_AGE = 90 * 24 * 3600;
const WATCH_INTERVAL_MS = 5 * 60_000;
const routes = /^\/api\/watches(?:\/([a-f0-9-]{36})\/(stop|key|test-webhook))?$/;
const planSchema = z.object({
  mint: z.string().min(32).max(44),
  positionUsd: z.number().min(MIN_POSITION_USD).max(MAX_POSITION_USD),
  horizonHours: z.union([z.literal(1), z.literal(6), z.literal(24), z.literal(72)]),
  participationPct: z.number().min(1).max(20),
  maxGapBps: z.number().int().min(0).max(5000).nullable(),
  webhookUrl: z.string().max(500).optional(),
});

function cookieSecret(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)ew_session=([A-Za-z0-9_-]{43})(?:;|$)/)?.[1] ?? null;
}

export function hasBrowserWatches(request, store) {
  const secret = cookieSecret(request);
  return !!secret && store.hasWatches(hashCredential(secret));
}

function sessionHeader(request, secret) {
  const secure = request.socket.encrypted || request.headers['x-forwarded-proto'] === 'https';
  return `${SESSION_COOKIE}=${secret}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MAX_AGE}${secure ? '; Secure' : ''}`;
}

export async function readJsonBody(request, { limit = 4096, tooLarge = 'The request body is too large.', invalid = 'Send a valid JSON body.' } = {}) {
  if (Number(request.headers['content-length']) > limit) throw new PublicError(tooLarge, 413);
  let body = '';
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    body += chunk;
    if (Buffer.byteLength(body) > limit) {
      request.resume();
      throw new PublicError(tooLarge, 413);
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new PublicError(invalid, 400);
  }
}

async function readPlan(request) {
  const payload = await readJsonBody(request, { tooLarge: 'The watch plan is too large.', invalid: 'Enter a valid JSON watch plan.' });
  const result = planSchema.safeParse(payload);
  if (!result.success) throw new PublicError('Enter a supported position, horizon, participation rate and quote tolerance.', 400);
  const { webhookUrl, ...plan } = result.data;
  checkMint(plan.mint);
  plan.webhookUrl = checkWebhookUrl(webhookUrl);
  if (plan.maxGapBps !== null && plan.positionUsd <= MIN_POSITION_USD) {
    throw new PublicError('Quote alerts require a position above $100 to compare against a smaller order.', 400);
  }
  return plan;
}

async function testWebhook(store, owner, id, send) {
  const target = store.webhookFor(owner, id);
  if (!target) throw new PublicError('This watch has no webhook.', 404);
  const result = await send({ url: target.url, secret: target.secret, payload: { event: 'test', watchId: target.id, mint: target.mint, at: new Date().toISOString() } });
  store.markDelivery(target.id, Date.parse(result.at), result.status);
  return { delivered: result.status.startsWith('delivered'), status: result.status, attempts: result.attempts };
}

export function sendJson(response, code, payload, headers = {}) {
  response.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  response.end(JSON.stringify(payload));
}

export async function handleWatch(request, response, url, store, verifyOwner, { sendWebhook = deliverWebhook } = {}) {
  const importing = url.pathname === '/api/watches/import';
  const match = url.pathname.match(routes);
  if (!match && !importing) throw new PublicError('Watch endpoint not found.', 404);
  const [, id, action] = match ?? [];
  const secret = cookieSecret(request);
  const browserOwner = secret ? hashCredential(secret) : null;
  const authorization = request.headers.authorization;
  const account = verifyOwner && authorization ? await verifyOwner(authorization) : null;
  if (verifyOwner && authorization && !account) throw new PublicError('Sign in with Solana again.', 401);
  const owner = account ? hashCredential(`supabase:${account}`) : browserOwner;
  if (request.method === 'GET' && !id && !importing) {
    const mint = checkMint(url.searchParams.get('mint'));
    sendJson(response, 200, { watches: store.list(owner, mint) });
    return;
  }
  if (request.method !== 'POST') {
    sendJson(response, 405, { error: 'This endpoint requires POST.' }, { allow: id || importing ? 'POST' : 'GET, POST' });
    return;
  }
  const site = request.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') throw new PublicError('Open Exit Window to manage a watch.', 403);
  const contentType = request.headers['content-type']?.split(';')[0]?.trim();
  if (contentType !== 'application/json') throw new PublicError('Send watch requests as application/json.', 415);
  if (importing) {
    if (!account) throw new PublicError('Sign in with Solana to import watches.', 401);
    sendJson(response, 200, { imported: browserOwner ? store.transferOwner(browserOwner, owner) : 0 });
    return;
  }
  if (id) {
    if (action === 'test-webhook') {
      if (!account) throw new PublicError('Sign in with Solana to test a webhook.', 401);
      sendJson(response, 200, await testWebhook(store, owner, id, sendWebhook));
      return;
    }
    const result = action === 'stop' ? store.stop(owner, id) : store.rotate(owner, id);
    if (!result) throw new PublicError('Watch not found.', 404);
    sendJson(response, 200, action === 'stop' ? { watch: result } : result);
    return;
  }
  if (verifyOwner && !account) throw new PublicError('Sign in with Solana to start a watch.', 401);
  const { webhookUrl, ...plan } = await readPlan(request);
  if (webhookUrl && !account) throw new PublicError('Sign in with Solana to receive webhooks for a watch.', 401);
  const session = account ? null : secret ?? randomBytes(32).toString('base64url');
  const created = store.create(account ? owner : hashCredential(session), plan, Date.now(), hashCredential(clientIp(request)), webhookUrl);
  if (!created) throw new PublicError('The active watch limit has been reached. Stop a watch or try again later.', 429);
  sendJson(response, 201, created, session && !secret ? { 'set-cookie': sessionHeader(request, session) } : {});
}

async function notify(store, outcome, result, sendWebhook) {
  if (!outcome.webhook || !outcome.changes.length) return;
  const { webhook } = outcome;
  const current = { verdict: result.plan?.verdict ?? null, capacity: { p10Usd: result.plan?.['capacity.p10Usd'] ?? null }, blockers: result.plan?.blockers ?? null };
  const delivery = await sendWebhook({ url: webhook.url, secret: webhook.secret, payload: webhookPayload(webhook, outcome.changes, current, result.checkedAt) });
  store.markDelivery(webhook.id, Date.parse(delivery.at), delivery.status);
}

// One worker pass: claim the next due watch, evaluate it, record the result and notify the webhook.
export async function checkWatchesOnce(store, { evaluate = evaluateWatch, cadenceMs = WATCH_INTERVAL_MS, sendWebhook = deliverWebhook } = {}) {
  store.expireIdle(Date.now());
  const claim = store.claim(Date.now(), cadenceMs);
  if (!claim) return null;
  let result;
  try {
    result = await evaluate(claim.plan);
  } catch (error) {
    console.error('Exit Watch check failed:', error.name);
    const unknown = { status: 'unknown', reason: 'Check unavailable. Exit Watch will retry.' };
    result = { checkedAt: new Date().toISOString(), status: 'data_unavailable', capacity: unknown, quote: unknown, plan: null };
  }
  const outcome = store.record(claim, result);
  // Delivery retries can take minutes, so it runs outside the tick.
  const delivery = notify(store, outcome, result, sendWebhook).catch(error => console.error('Exit Watch webhook failed:', error.name));
  return { id: claim.id, changes: outcome.changes, delivery };
}

export function startWatchWorker(store, options = {}) {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await checkWatchesOnce(store, options);
    } catch (error) {
      console.error('Exit Watch persistence failed:', error.name);
    } finally {
      running = false;
    }
  }
  return setInterval(tick, 2000).unref();
}
