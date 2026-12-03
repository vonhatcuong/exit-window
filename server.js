import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getMarket, getQuote, PublicError } from './lib/data.js';
import { handleMcp } from './lib/mcp-http.js';

const fileRoot = fileURLToPath(new URL('./public/', import.meta.url));
const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

async function handle(request, response) {
  const { pathname, searchParams } = new URL(request.url, 'http://localhost');
  if (pathname === '/mcp') {
    await handleMcp(request, response);
    return;
  }
  if (request.method !== 'GET') {
    response.writeHead(405, { allow: 'GET' }).end();
    return;
  }
  if (pathname.startsWith('/api/')) {
    try {
      const mint = searchParams.get('mint');
      let payload;
      if (pathname === '/api/market') payload = await getMarket(mint);
      else if (pathname === '/api/quote') payload = await getQuote(mint, Number(searchParams.get('size')));
      else throw new PublicError('Unknown API route.', 404);
      response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
      response.end(JSON.stringify(payload));
    } catch (error) {
      if (!(error instanceof PublicError)) console.error(error);
      response.writeHead(error instanceof PublicError ? error.status : 500, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify({ error: error instanceof PublicError ? error.message : 'Unable to load market data.' }));
    }
    return;
  }
  const file = pathname === '/' ? 'index.html' : pathname.slice(1);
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
createServer(handle).listen(port, '0.0.0.0', () => console.log(`Exit Window running on port ${port}`));
