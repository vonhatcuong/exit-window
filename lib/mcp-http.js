import { timingSafeEqual } from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createExitMcp } from './mcp.js';

const loopbackHost = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;

function onLoopback(request) {
  const ip = request.socket.remoteAddress;
  return (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') &&
    loopbackHost.test(request.headers.host ?? '');
}

function reject(response, status, message, headers = {}) {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  response.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

function matchesBearer(header, secret) {
  if (!header?.startsWith('Bearer ')) return false;
  const received = Buffer.from(header.slice(7));
  const expected = Buffer.from(secret);
  return received.length === expected.length && timingSafeEqual(received, expected);
}

// `tracking` is { touch, countAll }: `touch(mint)` runs for calls made with an account key, or for every call when `countAll`.
export async function handleMcp(request, response, makeServer = createExitMcp, lookupWatch, lookupKey, tracking = null) {
  if (request.headers.origin !== undefined) {
    reject(response, 403, 'Connect using a native MCP client without a browser Origin header.');
    return;
  }
  const token = process.env.MCP_BEARER_TOKEN;
  const watchKey = request.headers.authorization?.match(/^Bearer (ew_watch_[A-Za-z0-9_-]{43})$/)?.[1];
  const readWatch = watchKey && lookupWatch ? () => lookupWatch(watchKey) : undefined;
  const apiKey = request.headers.authorization?.match(/^Bearer (ew_live_[A-Za-z0-9_-]{43})$/)?.[1];
  const account = apiKey && lookupKey ? lookupKey(apiKey) : null;
  if ((watchKey && !readWatch?.()) || (apiKey && !account) ||
      (!readWatch && !account && token && !matchesBearer(request.headers.authorization, token))) {
    reject(response, 401, 'MCP bearer authentication required.', { 'www-authenticate': 'Bearer realm="Exit Window MCP"' });
    return;
  }
  if (!readWatch && !account && !token && !onLoopback(request)) {
    reject(response, 403, 'Set MCP_BEARER_TOKEN to accept remote MCP connections.');
    return;
  }

  const server = makeServer({ readWatch, onRequest: tracking && (account || tracking.countAll) ? tracking.touch : undefined });
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  response.setHeader('cache-control', 'no-store');
  response.on('close', () => {
    server.close().catch(error => console.error('MCP close failed:', error.name));
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(request, response);
  } catch (error) {
    console.error('MCP HTTP failed:', error.name);
    if (!response.headersSent) reject(response, 500, 'MCP request failed.');
    else response.end();
  }
}
