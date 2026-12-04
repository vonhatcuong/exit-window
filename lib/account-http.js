import { PublicError } from './data.js';
import { KEY_LIMIT } from './accounts.js';
import { readJsonBody, sendJson } from './watch-http.js';

const keyRoute = /^\/api\/keys\/([0-9a-f-]{36})\/revoke$/;

function sessionOnly(identity, what) {
  if (identity.via !== 'session') throw new PublicError(`Sign in to Exit Window in a browser to ${what}. An API key cannot do this.`, 403);
}

/** `/api/settings` and `/api/keys…` for an authenticated account. */
export async function handleAccount(request, response, url, accounts, identity) {
  const { pathname } = url;
  const { method } = request;
  if (pathname === '/api/settings') {
    if (method === 'GET') return sendJson(response, 200, { settings: accounts.settings(identity.owner) });
    if (method !== 'PUT') return sendJson(response, 405, { error: 'Use GET or PUT for settings.' }, { allow: 'GET, PUT' });
    sessionOnly(identity, 'change settings');
    return sendJson(response, 200, { settings: accounts.saveSettings(identity.owner, await readJsonBody(request)) });
  }
  sessionOnly(identity, 'manage API keys');
  if (pathname === '/api/keys') {
    if (method === 'GET') return sendJson(response, 200, { keys: accounts.keys(identity.owner), limit: KEY_LIMIT });
    if (method !== 'POST') return sendJson(response, 405, { error: 'Use GET or POST for API keys.' }, { allow: 'GET, POST' });
    const body = await readJsonBody(request);
    return sendJson(response, 201, accounts.createKey(identity.owner, body?.label));
  }
  const id = pathname.match(keyRoute)?.[1];
  if (!id) throw new PublicError('Account endpoint not found.', 404);
  if (method !== 'POST') return sendJson(response, 405, { error: 'Revoking a key requires POST.' }, { allow: 'POST' });
  const key = accounts.revokeKey(identity.owner, id);
  if (!key) throw new PublicError('API key not found.', 404);
  return sendJson(response, 200, { key });
}
