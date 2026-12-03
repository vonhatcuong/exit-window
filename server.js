import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMarket, getQuote, PublicError } from './lib/data.js';
import { handleMcp } from './lib/mcp-http.js';
import { getQuoteLadder } from './lib/ladder.js';
import { openWatchStore } from './lib/watch-store.js';
import { handleWatch, sendJson, startWatchWorker } from './lib/watch-http.js';
import { marketMint } from './public/markets.js';

const fileRoot = fileURLToPath(new URL('./public/', import.meta.url));
const watches = openWatchStore();
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

async function handle(request, response) {
  const url = new URL(request.url, 'http://localhost');
  const { pathname, searchParams } = url;
  if (pathname === '/mcp') {
    await handleMcp(request, response, undefined, watches.lookup);
    return;
  }
  if (pathname.startsWith('/api/')) {
    try {
      if (pathname === '/api/watches' || pathname.startsWith('/api/watches/')) {
        await handleWatch(request, response, url, watches);
        return;
      }
      if (request.method !== 'GET') {
        response.writeHead(405, { allow: 'GET' }).end();
        return;
      }
      const mint = searchParams.get('mint');
      let payload;
      if (pathname === '/api/market') payload = await getMarket(mint);
      else if (pathname === '/api/quote') payload = await getQuote(mint, Number(searchParams.get('size')));
      else if (pathname === '/api/ladder') payload = await getQuoteLadder(mint, Number(searchParams.get('size')));
      else throw new PublicError('Unknown API route.', 404);
      sendJson(response, 200, payload);
    } catch (error) {
      if (!(error instanceof PublicError)) console.error(error);
      sendJson(response, error instanceof PublicError ? error.status : 500, {
        error: error instanceof PublicError ? error.message : 'The request could not be completed.',
      });
    }
    return;
  }
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' }).end();
    return;
  }
  const file = pathname === '/' || marketMint(pathname) ? 'index.html' : pathname.slice(1);
  const type = contentTypes[extname(file)];
  if (!type || !/^[a-z0-9.-]+$/i.test(file)) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const body = await readFile(fileRoot + file);
    response.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff' }).end(body);
  } catch {
    response.writeHead(404).end('Not found');
  }
}

const port = Number(process.env.PORT || '3000');
startWatchWorker(watches);
createServer(handle).listen(port, '0.0.0.0', () => console.log(`Exit Window running on port ${port}`));
