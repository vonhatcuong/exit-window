import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMarket, getQuote, PublicError, roundPositionUsd } from './lib/data.js';
import { handleMcp } from './lib/mcp-http.js';
import { getQuoteLadder } from './lib/ladder.js';
import { discoverLongTail, getInsights } from './lib/insights.js';
import { clientIp, createRateLimiter } from './lib/rate-limit.js';
import { openWatchStore } from './lib/watch-store.js';
import { handleWatch, hasBrowserWatches, sendJson, startWatchWorker } from './lib/watch-http.js';
import { configureWatchAuth } from './lib/watch-auth.js';
import { startPoolProof } from './lib/pool-proof.js';
import { marketMint } from './public/markets.js';

const fileRoot = fileURLToPath(new URL('./public/', import.meta.url));
const browserSdk = new URL('./node_modules/@supabase/supabase-js/dist/umd/supabase.js', import.meta.url);
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function errorResponse(response, error) {
  const status = error instanceof PublicError ? error.status : 500;
  const headers = status === 429 && error.retryAfter > 0 ? { 'retry-after': String(error.retryAfter) } : {};
  sendJson(response, status, {
    error: error instanceof PublicError ? error.message : 'The request could not be completed.',
  }, headers);
}

export function createApp({
  watches = openWatchStore(),
  watchAuth = configureWatchAuth(),
  poolProof = startPoolProof(),
  rateLimit = {},
  loadMarket = getMarket,
  loadQuote = getQuote,
  loadLadder = getQuoteLadder,
  loadInsights = getInsights,
  loadDiscover = discoverLongTail,
} = {}) {
  const limiter = createRateLimiter(rateLimit);

  async function route(request, response) {
    const url = new URL(request.url, 'http://localhost');
    const { pathname, searchParams } = url;
    if (pathname.startsWith('/api/') || pathname.startsWith('/watch')) {
      const verdict = limiter.take(clientIp(request));
      if (!verdict.allowed) {
        sendJson(response, 429, { error: 'Too many requests from this address. Try again shortly.' },
          { 'retry-after': String(verdict.retryAfter) });
        return;
      }
    }
    if (pathname === '/mcp') {
      await handleMcp(request, response, undefined, watches.lookup);
      return;
    }
    if (pathname.startsWith('/api/')) {
      try {
        if (pathname === '/api/watches' || pathname.startsWith('/api/watches/')) {
          await handleWatch(request, response, url, watches, watchAuth?.verifyOwner);
          return;
        }
        if (request.method !== 'GET') {
          response.writeHead(405, { allow: 'GET' }).end();
          return;
        }
        const mint = searchParams.get('mint');
        let payload;
        if (pathname === '/api/auth/config') {
          payload = watchAuth ? { ...watchAuth.config, canImport: hasBrowserWatches(request, watches) } : null;
        } else if (pathname === '/api/live-proof') payload = poolProof.read();
        else if (pathname === '/api/market') {
          // Insights run alongside the market load and never block or break it.
          const [market, insights] = await Promise.all([
            loadMarket(mint),
            loadInsights(mint).catch(error => {
              console.error('Insights failed:', error);
              return null;
            }),
          ]);
          payload = { ...market, insights };
        } else if (pathname === '/api/insights') payload = await loadInsights(mint);
        else if (pathname === '/api/discover') payload = await loadDiscover();
        else if (pathname === '/api/quote') payload = await loadQuote(mint, roundPositionUsd(searchParams.get('size')));
        else if (pathname === '/api/ladder') payload = await loadLadder(mint, roundPositionUsd(searchParams.get('size')));
        else throw new PublicError('Unknown API route.', 404);
        sendJson(response, 200, payload);
      } catch (error) {
        if (!(error instanceof PublicError)) console.error(error);
        errorResponse(response, error);
      }
      return;
    }
    if (request.method !== 'GET') {
      response.writeHead(405, { allow: 'GET' }).end();
      return;
    }
    let file = pathname.slice(1);
    if (pathname === '/' || marketMint(pathname)) file = 'index.html';
    if (pathname === '/live-proof' || pathname === '/live-proof/') file = 'live-proof.html';
    if (pathname === '/wallet' || pathname === '/wallet/') file = 'wallet.html';
    if (pathname === '/bots' || pathname === '/bots/') file = 'bots.html';
    const type = contentTypes[extname(file)];
    if (!type || !/^[a-z0-9.-]+$/i.test(file)) {
      response.writeHead(404).end('Not found');
      return;
    }
    try {
      const body = await readFile(watchAuth && file === 'supabase.js' ? browserSdk : fileRoot + file);
      response.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(body);
    } catch {
      response.writeHead(404).end('Not found');
    }
  }

  // Any failure in routing answers the client instead of ending the process.
  async function handle(request, response) {
    try {
      await route(request, response);
    } catch (error) {
      const malformed = error instanceof TypeError && error.code === 'ERR_INVALID_URL';
      if (!malformed) console.error('Request failed:', error);
      if (response.headersSent) {
        response.destroy();
      } else {
        sendJson(response, malformed ? 400 : 500, { error: malformed ? 'Malformed request URL.' : 'The request could not be completed.' });
      }
    }
  }

  return { handle, watches, close: () => watches.close() };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('unhandledRejection', error => console.error('Unhandled rejection:', error));
  process.on('uncaughtException', error => console.error('Uncaught exception:', error));
  const port = Number(process.env.PORT || '3000');
  const app = createApp();
  startWatchWorker(app.watches);
  const server = createServer(app.handle);
  server.on('error', error => {
    console.error('Exit Window could not start:', error.message);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => console.log(`Exit Window running on port ${server.address().port}`));
}
