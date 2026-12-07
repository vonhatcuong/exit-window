import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMint, getMarket, getQuote, getTrendingSolanaTokens, PublicError, roundPositionUsd, searchSolanaTokens, setQuoteRecorder } from './lib/data.js';
import { createExitMcp } from './lib/mcp.js';
import { handleMcp } from './lib/mcp-http.js';
import { getQuoteLadder } from './lib/ladder.js';
import { discoverLongTail, getInsights } from './lib/insights.js';
import { buildExitPlan, checkMaxLoss, checkSize, publicBaseUrl, setPlanRecorder } from './lib/exit-plan.js';
import { startHistoryCollector } from './lib/history-collector.js';
import { createHistoryData } from './lib/history-data.js';
import { createLoaders } from './lib/loaders.js';
import { openHistoryStore } from './lib/history-store.js';
import { createAuthenticator, DEFAULT_SETTINGS, openAccountStore } from './lib/accounts.js';
import { handleAccount } from './lib/account-http.js';
import { buildExecutionReport, checkDays, checkWallet } from './lib/execution-report.js';
import { getWalletHoldings } from './lib/holdings.js';
import { ACTION_HEADERS, ACTIONS_RULES, actionMetadata, actionTransaction } from './lib/actions.js';
import { clientIp, createRateLimiter } from './lib/rate-limit.js';
import { openWatchStore } from './lib/watch-store.js';
import { handleWatch, hasBrowserWatches, readJsonBody, sendJson, startWatchWorker } from './lib/watch-http.js';
import { configureWatchAuth } from './lib/watch-auth.js';
import { evaluateWatch } from './lib/watch-rules.js';
import { startPoolProof } from './lib/pool-proof.js';
import { startKolTracker } from './lib/kol-tracker.js';
import { startWhaleRadar } from './lib/whale-radar.js';
import { FEATURED_MARKETS, MARKETS, marketRoute, movedPath } from './public/markets.js';

const fileRoot = fileURLToPath(new URL('./public/', import.meta.url));
const distRoot = fileURLToPath(new URL('./dist/', import.meta.url));
const browserSdk = new URL('./node_modules/@supabase/supabase-js/dist/umd/supabase.js', import.meta.url);
// Reachable without an account: sign-in config, evidence board, KOL leaderboard, wallet check, discover & landing sample.
const PUBLIC_API = new Set([
  '/api/auth/config', '/api/live-proof', '/api/sample', '/api/discover',
  '/api/trending', '/api/search', '/api/wallet/holdings',
  '/api/kol-tracker', '/api/kol-tracker/history', '/api/execution-report',
  '/api/whale-radar', '/api/webhooks/helius',
]);
const PAGES = {
  '/': 'landing.html', '/login': 'login.html', '/app': 'app.html', '/app/wallet': 'wallet.html',
  '/app/settings': 'settings.html', '/bots': 'bots.html', '/live-proof': 'live-proof.html', '/kols': 'landing.html', '/radar': 'landing.html',
};
const SPA_MARKET_ROUTE = /^\/app\/markets\/[1-9A-HJ-NP-Za-km-z]{32,44}(?:\/(?:capacity|timing|impact|flow|execute|replay|watch))?\/?$/;
const SAFE_STATIC_PATH = /^[a-z0-9/_.-]+$/i;
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const escapeAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function injectOgMeta(html, page, url) {
  let title = 'Exit Window · Know your exit before you enter';
  let description = 'See how much of a Solana token you can sell on a slow day, what slippage it will cost, and which hours have the deepest liquidity.';
  const mintMatch = url.pathname.match(/^\/app\/markets\/([1-9A-HJ-NP-Za-km-z]{32,44})/);
  if (page === '/kols') {
    title = 'Solana KOL Exit & Slippage Tracker · Exit Window';
    description = 'See how much hidden slippage top Solana KOL wallets paid on their exits over 30 days, and what splitting sells would have saved.';
  } else if (page === '/radar') {
    title = 'Whale Radar · Live Big Sells & Exit Suggestions · Exit Window';
    description = 'Live Solana big sells with realized slippage alongside top token holders and proactive split-sell exit recommendations.';
  } else if (page === '/live-proof') {
    title = 'Live Mainnet Exit Proof · Exit Window';
    description = 'Real Solana buys checked every 5 minutes against 28-day pool liquidity and live Jupiter quotes.';
  } else if (page === '/bots') {
    title = 'For Trading Bots & MCP · Exit Window';
    description = 'Connect Claude, Cursor, OpenClaw, n8n, or custom Solana agents via MCP or REST API.';
  } else if (page === '/app/wallet') {
    const w = url.searchParams.get('wallet');
    title = w && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(w)
      ? `Wallet Audit (${w.slice(0, 4)}…${w.slice(-4)}) · Exit Window`
      : 'Wallet Slippage Audit · Exit Window';
    description = 'Check how much invisible slippage any Solana wallet paid on past sells and compare against a 4-slice Jupiter ladder.';
  } else if (mintMatch) {
    const mint = mintMatch[1];
    const known = MARKETS.find(m => m.mint === mint);
    const label = known ? `${known.symbol} (${known.name})` : `${mint.slice(0, 6)}…${mint.slice(-4)}`;
    const sizeParam = Number(url.searchParams.get('size'));
    const sizeText = Number.isFinite(sizeParam) && sizeParam >= 100 ? ` · $${Math.round(sizeParam).toLocaleString('en-US')} exit plan` : '';
    title = `${label}${sizeText} · Exit Window`;
    description = `Check safe order size, slow-day exit room, best UTC hours, and top-pool outage stress test for ${label} on Solana.`;
  } else if (page === '/app') {
    title = 'Exit Planner · Exit Window';
  }
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${escapeAttr(title)}">`,
    `<meta property="og:description" content="${escapeAttr(description)}">`,
    `<meta property="og:url" content="${escapeAttr(url.origin + url.pathname + url.search)}">`,
    `<meta name="twitter:card" content="summary">`,
    `<meta name="twitter:title" content="${escapeAttr(title)}">`,
    `<meta name="twitter:description" content="${escapeAttr(description)}">`,
  ].join('\n  ');
  return html
    .replace(/<title>[^<]*<\/title>/, `<title>${escapeAttr(title)}</title>`)
    .replace('</head>', `  ${tags}\n</head>`);
}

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
  accounts = openAccountStore(),
  poolProof = startPoolProof(),
  kolTracker = startKolTracker({ enabled: false }),
  whaleRadar = startWhaleRadar({ enabled: false }),
  history = null,
  rateLimit = {},
  loadMarket = getMarket,
  loadQuote = getQuote,
  loadLadder = getQuoteLadder,
  loadInsights = getInsights,
  loadDiscover = discoverLongTail,
  loadSearch = searchSolanaTokens,
  loadTrending = getTrendingSolanaTokens,
  loadExitPlan = buildExitPlan,
  loadExecutionReport = buildExecutionReport,
  loadWalletHoldings = getWalletHoldings,
  loadAction = actionMetadata,
  loadActionTransaction = actionTransaction,
} = {}) {
  const limiter = createRateLimiter(rateLimit);
  const reportCache = new Map();
  const discoveredMints = new Set();
  const REPORT_CACHE_TTL_MS = 5 * 60_000;
  // Without Supabase there are no accounts: the gate is off and the account routes answer 503.
  const authenticate = watchAuth ? createAuthenticator({ verifyOwner: watchAuth.verifyOwner, accounts }) : null;
  const proofRows = () => poolProof.read().rows;
  const planDependencies = { loadMarket, loadLadder, loadInsights, loadProofRows: proofRows, loadQuote };
  // The MCP endpoint and the watch worker answer from the same loaders as the routes.
  const mcpOptions = () => ({ loadMarket, loadQuote, loadLadder, loadInsights, loadProofRows: proofRows });
  const watchCheck = plan => evaluateWatch(plan, {
    loadMarket, loadLadder, loadPlan: (mint, input) => loadExitPlan(mint, input, planDependencies),
  });

  // A token someone with an account asks about joins the collector's tracked set. Tracking never fails the request.
  function noteRequest(mint, identity) {
    if (!history || (authenticate && !identity)) return;
    try {
      history.touchRequested(checkMint(mint), Date.now());
    } catch (error) {
      if (!(error instanceof PublicError)) console.error('Request tracking failed:', error.name);
    }
  }

  async function exitPlan(request, url, identity) {
    const input = request.method === 'POST'
      ? await readJsonBody(request, { invalid: 'Send { "mint", "sizeUsd", "maxLossPct" } as JSON.' })
      : { mint: url.searchParams.get('mint'), sizeUsd: url.searchParams.get('size'), maxLossPct: url.searchParams.get('maxLossPct') ?? undefined };
    if (typeof input !== 'object' || input === null) throw new PublicError('Send { "mint", "sizeUsd", "maxLossPct" } as JSON.', 400);
    noteRequest(input.mint, identity);
    return loadExitPlan(input.mint, {
      sizeUsd: roundPositionUsd(checkSize(input.sizeUsd)), maxLossPct: checkMaxLoss(input.maxLossPct), baseUrl: publicBaseUrl(request),
    }, planDependencies);
  }

  async function actions(request, response, url) {
    const headers = { ...ACTION_HEADERS };
    if (request.method === 'OPTIONS') {
      response.writeHead(204, headers).end();
      return;
    }
    try {
      if (url.pathname === '/actions.json' && request.method === 'GET') {
        sendJson(response, 200, ACTIONS_RULES, headers);
        return;
      }
      if (url.pathname !== '/actions/exit') throw new PublicError('Unknown action.', 404);
      const mint = url.searchParams.get('mint');
      const usd = url.searchParams.get('usd');
      if (request.method === 'GET') {
        sendJson(response, 200, await loadAction(mint, usd, { baseUrl: publicBaseUrl(request), loadMarket, loadInsights }), headers);
        return;
      }
      if (request.method !== 'POST') throw new PublicError('Use GET or POST for this action.', 405);
      const body = await readJsonBody(request, { invalid: 'Send { "account": "<pubkey>" } as JSON.' });
      sendJson(response, 200, await loadActionTransaction(mint, usd, body?.account, { loadMarket, loadInsights }), headers);
    } catch (error) {
      if (!(error instanceof PublicError)) console.error('Action failed:', error);
      sendJson(response, error instanceof PublicError ? error.status : 500,
        { message: error instanceof PublicError ? error.message : 'The action could not be completed.' }, headers);
    }
  }

  async function route(request, response) {
    const url = new URL(request.url, 'http://localhost');
    const { pathname, searchParams } = url;
    if (pathname.startsWith('/api/') || pathname.startsWith('/watch') || pathname.startsWith('/actions')) {
      const verdict = limiter.take(clientIp(request));
      if (!verdict.allowed) {
        sendJson(response, 429, { error: 'Too many requests from this address. Try again shortly.' },
          { 'retry-after': String(verdict.retryAfter) });
        return;
      }
    }
    if (pathname === '/mcp') {
      await handleMcp(request, response, options => createExitMcp({ ...options, ...mcpOptions() }), watches.lookup, accounts.ownerOfKey,
        history ? { touch: mint => noteRequest(mint, true), countAll: !authenticate } : null);
      return;
    }
    if (pathname === '/actions.json' || pathname.startsWith('/actions/')) {
      await actions(request, response, url);
      return;
    }
    if (pathname.startsWith('/api/')) {
      try {
        let identity = null;
        if (authenticate && !PUBLIC_API.has(pathname)) {
          identity = await authenticate(request.headers.authorization);
          if (!identity) {
            sendJson(response, 401, { error: 'Sign in to Exit Window or send an API key to use this endpoint.' },
              { 'www-authenticate': 'Bearer realm="Exit Window"' });
            return;
          }
        }
        if (pathname === '/api/settings' || pathname === '/api/keys' || pathname.startsWith('/api/keys/')) {
          if (!identity) throw new PublicError('Accounts are not configured on this server.', 503);
          await handleAccount(request, response, url, accounts, identity);
          return;
        }
        if (pathname === '/api/watches' || pathname.startsWith('/api/watches/')) {
          await handleWatch(request, response, url, watches, authenticate);
          return;
        }
        if (pathname === '/api/exit-plan' && request.method === 'POST') {
          sendJson(response, 200, await exitPlan(request, url, identity));
          return;
        }
        if (pathname === '/api/webhooks/helius' && request.method === 'POST') {
          const secret = process.env.HELIUS_WEBHOOK_SECRET?.trim();
          if (secret) {
            const auth = request.headers.authorization?.trim() ?? '';
            if (auth !== secret && auth !== `Bearer ${secret}`) {
              throw new PublicError('Invalid Helius webhook authorization.', 401);
            }
          }
          const body = await readJsonBody(request, { invalid: 'Send an array of Helius swap events as JSON.' });
          sendJson(response, 200, await whaleRadar.ingestWebhook(body));
          return;
        }
        if (request.method !== 'GET') {
          const allow = pathname === '/api/exit-plan' ? 'GET, POST' : pathname === '/api/webhooks/helius' ? 'POST' : 'GET';
          response.writeHead(405, { allow }).end();
          return;
        }
        const mint = searchParams.get('mint');
        let payload;
        if (pathname === '/api/exit-plan') payload = await exitPlan(request, url, identity);
        else if (pathname === '/api/whale-radar') {
          payload = whaleRadar.read({
            mint: mint || null,
            minUsd: searchParams.get('minUsd') ? Number(searchParams.get('minUsd')) : 0,
            limit: searchParams.get('limit') ? Number(searchParams.get('limit')) : 50,
          });
        }
        else if (pathname === '/api/history') {
          if (!history) throw new PublicError('History is not configured on this server.', 503);
          payload = history.summary(checkMint(mint));
        }
        else if (pathname === '/api/execution-report') {
          const wallet = checkWallet(searchParams.get('wallet'));
          const filterMint = searchParams.get('mint') || null;
          const reportDays = checkDays(searchParams.get('days') ?? undefined);
          const cacheKey = `${wallet}:${filterMint ?? ''}:${reportDays}`;
          const cached = reportCache.get(cacheKey);
          if (cached && Date.now() - cached.at < REPORT_CACHE_TTL_MS) {
            payload = cached.data;
          } else {
            payload = await loadExecutionReport(wallet, { mint: filterMint, days: reportDays });
            if (reportCache.size >= 100) reportCache.delete(reportCache.keys().next().value);
            reportCache.set(cacheKey, { at: Date.now(), data: payload });
          }
        } else if (pathname === '/api/auth/config') {
          payload = watchAuth ? { ...watchAuth.config, canImport: hasBrowserWatches(request, watches) } : null;
        } else if (pathname === '/api/live-proof') payload = poolProof.read();
        else if (pathname === '/api/kol-tracker') payload = kolTracker.read();
        else if (pathname === '/api/kol-tracker/history') payload = kolTracker.history(checkWallet(searchParams.get('wallet')));
        else if (pathname === '/api/sample') {
          const sample = searchParams.get('mint') ?? MARKETS[0].mint;
          if (!FEATURED_MARKETS.some(market => market.mint === sample) && !discoveredMints.has(sample)) {
            throw new PublicError(`The public sample covers ${FEATURED_MARKETS.map(market => market.symbol).join(', ')}. Sign in to plan any token.`, 400);
          }
          const rawSize = searchParams.get('size');
          const rawLoss = searchParams.get('maxLossPct');
          const sizeUsd = rawSize ? roundPositionUsd(checkSize(rawSize)) : DEFAULT_SETTINGS.defaultSizeUsd;
          const maxLossPct = rawLoss ? checkMaxLoss(rawLoss) : DEFAULT_SETTINGS.maxLossPct;
          payload = await loadExitPlan(sample, {
            sizeUsd, maxLossPct, baseUrl: publicBaseUrl(request),
          }, planDependencies);
        }
        else if (pathname === '/api/market') {
          noteRequest(mint, identity);
          // Insights run alongside the market load and never block or break it.
          const [market, insights] = await Promise.all([
            loadMarket(mint),
            loadInsights(mint).catch(error => {
              console.error('Insights failed:', error);
              return null;
            }),
          ]);
          payload = { ...market, insights };
        } else if (pathname === '/api/insights') {
          noteRequest(mint, identity);
          payload = await loadInsights(mint);
        }
        else if (pathname === '/api/discover') {
          payload = await loadDiscover();
          for (const token of payload?.tokens ?? []) {
            if (token?.mint) discoveredMints.add(token.mint);
          }
        }
        else if (pathname === '/api/trending') {
          const tokens = await loadTrending();
          for (const token of tokens ?? []) {
            if (token?.mint) discoveredMints.add(token.mint);
          }
          payload = { capturedAt: new Date().toISOString(), tokens: tokens ?? [] };
        }
        else if (pathname === '/api/search') {
          const query = searchParams.get('q') ?? '';
          const tokens = await loadSearch(query);
          for (const token of tokens ?? []) {
            if (token?.mint) discoveredMints.add(token.mint);
          }
          payload = { query: query.trim(), tokens: tokens ?? [] };
        }
        else if (pathname === '/api/wallet/holdings') {
          const wallet = checkWallet(searchParams.get('wallet'));
          payload = await loadWalletHoldings(wallet);
          for (const item of payload?.holdings ?? []) {
            if (item?.mint) discoveredMints.add(item.mint);
          }
        }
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
    const moved = movedPath(pathname);
    if (moved) {
      response.writeHead(302, { location: moved + url.search }).end();
      return;
    }
    const page = pathname.length > 1 ? pathname.replace(/\/$/, '') : pathname;
    const isSpaRoute = Boolean(
      PAGES[page] || page === '/settings' || page === '/audit' || marketRoute(pathname) || SPA_MARKET_ROUTE.test(pathname),
    );
    const file = PAGES[page] ?? (marketRoute(pathname) ? 'app.html' : pathname.slice(1));
    if (isSpaRoute) {
      try {
        const body = await readFile(distRoot + 'index.html');
        const html = page === '/' ? body : injectOgMeta(body.toString('utf8'), page, url);
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(html);
        return;
      } catch {
        // Fall through to legacy static HTML when dist/ is absent.
      }
    }
    const type = contentTypes[extname(file)];
    if (!type || !SAFE_STATIC_PATH.test(file) || file.includes('..') || file.startsWith('/') || file.includes('//')) {
      response.writeHead(404).end('Not found');
      return;
    }
    try {
      const body = watchAuth && file === 'supabase.js'
        ? await readFile(browserSdk)
        : await readFile(distRoot + file).catch(() => readFile(fileRoot + file));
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

  return {
    handle, watches, proofRows, mcpOptions, evaluateWatch: watchCheck, whaleRadar,
    close: () => {
      watches.close();
      accounts.close();
      kolTracker.close?.();
      whaleRadar.close?.();
    },
  };
}

// The app as it runs: every loader reads through the history store. Anything in `options` overrides a default of createApp.
export function buildRuntime({ history, upstream, now, poolProof, kolTracker, whaleRadar, ...options } = {}) {
  const loaders = createLoaders(createHistoryData({ store: history, upstream, now }));
  const app = createApp({
    history,
    loadMarket: loaders.loadMarket, loadQuote: loaders.loadQuote, loadLadder: loaders.loadLadder, loadInsights: loaders.loadInsights,
    ...options,
    poolProof: poolProof ?? startPoolProof({
      loaders: { loadMarket: loaders.loadMarket, loadTrades: loaders.loadTrades, loadQuote: loaders.loadTokenQuote },
      loadDiscover: () => discoverLongTail(),
    }),
    kolTracker: kolTracker ?? startKolTracker(),
    whaleRadar: whaleRadar ?? startWhaleRadar(),
  });
  return { app, loaders };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.on('unhandledRejection', error => console.error('Unhandled rejection:', error));
  process.on('uncaughtException', error => console.error('Uncaught exception:', error));
  const port = Number(process.env.PORT || '3000');
  const history = openHistoryStore();
  setQuoteRecorder(history.saveQuote);
  setPlanRecorder(history.savePlan);
  const { app } = buildRuntime({ history });
  startWatchWorker(app.watches, { evaluate: app.evaluateWatch });
  startHistoryCollector({ store: history, watches: app.watches, loadProofRows: app.proofRows });
  const server = createServer(app.handle);
  server.on('error', error => {
    console.error('Exit Window could not start:', error.message);
    process.exit(1);
  });
  server.listen(port, '0.0.0.0', () => console.log(`Exit Window running on port ${server.address().port}`));
}
