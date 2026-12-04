import { randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { PublicError } from './data.js';
import { checkMaxLoss, checkSize } from './exit-plan.js';
import { DATABASE, hashCredential } from './watch-store.js';
import { checkWebhookUrl } from './webhook.js';
import { HORIZONS } from '../public/markets.js';

export const KEY_LIMIT = 5;
export const DEFAULT_SETTINGS = Object.freeze({
  defaultSizeUsd: 5000, maxLossPct: 3, participationPct: 5, horizonHours: 24, webhookUrl: '',
});
const API_KEY = /^ew_live_[A-Za-z0-9_-]{43}$/;
const LABEL_LENGTH = 40;
const USED_RESOLUTION_MS = 60_000;
const iso = time => (time === null ? null : new Date(time).toISOString());

/** The owner hash watches use for a signed-in account, so keys, settings and watches share one identity. */
export const accountOwner = account => hashCredential(`supabase:${account}`);

function checkSettings(current, input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new PublicError('Send the settings as a JSON object.', 400);
  const next = { ...current };
  if (input.defaultSizeUsd !== undefined) next.defaultSizeUsd = checkSize(input.defaultSizeUsd);
  if (input.maxLossPct !== undefined) next.maxLossPct = checkMaxLoss(input.maxLossPct);
  if (input.participationPct !== undefined) {
    if (!Number.isInteger(input.participationPct) || input.participationPct < 1 || input.participationPct > 20) {
      throw new PublicError('Enter a participation rate from 1% to 20%, in whole percent.', 400);
    }
    next.participationPct = input.participationPct;
  }
  if (input.horizonHours !== undefined) {
    if (!HORIZONS.includes(input.horizonHours)) throw new PublicError(`Choose a deadline of ${HORIZONS.join(', ')} hours.`, 400);
    next.horizonHours = input.horizonHours;
  }
  if (input.webhookUrl !== undefined) next.webhookUrl = checkWebhookUrl(input.webhookUrl) ?? '';
  return next;
}

/** Settings and API keys per account, in the same database file as the watches. */
export function openAccountStore(path = process.env.WATCH_DB_PATH || DATABASE) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS account_settings (
      owner_hash TEXT PRIMARY KEY,
      settings TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS account_keys (
      id TEXT PRIMARY KEY,
      owner_hash TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      label TEXT NOT NULL,
      hint TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      last_used_at INTEGER,
      revoked_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS account_keys_owner ON account_keys(owner_hash, revoked_at);
  `);

  const view = row => ({
    id: row.id, label: row.label, hint: row.hint, createdAt: iso(row.created_at), lastUsedAt: iso(row.last_used_at),
    ...(row.revoked_at === null ? {} : { revokedAt: iso(row.revoked_at) }),
  });

  function settings(owner) {
    const row = db.prepare('SELECT settings FROM account_settings WHERE owner_hash = ?').get(owner);
    return { ...DEFAULT_SETTINGS, ...(row ? JSON.parse(row.settings) : {}) };
  }

  function saveSettings(owner, input, now = Date.now()) {
    const next = checkSettings(settings(owner), input);
    db.prepare(`
      INSERT INTO account_settings (owner_hash, settings, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(owner_hash) DO UPDATE SET settings = excluded.settings, updated_at = excluded.updated_at
    `).run(owner, JSON.stringify(next), now);
    return next;
  }

  function keys(owner) {
    return db.prepare('SELECT * FROM account_keys WHERE owner_hash = ? AND revoked_at IS NULL ORDER BY created_at DESC, rowid DESC')
      .all(owner).map(view);
  }

  function createKey(owner, label, now = Date.now()) {
    const { active } = db.prepare('SELECT COUNT(*) AS active FROM account_keys WHERE owner_hash = ? AND revoked_at IS NULL').get(owner);
    if (active >= KEY_LIMIT) throw new PublicError(`Revoke a key before creating another: an account holds ${KEY_LIMIT} active keys.`, 409);
    const name = (typeof label === 'string' ? label.trim() : '').slice(0, LABEL_LENGTH) || 'API key';
    const secret = `ew_live_${randomBytes(32).toString('base64url')}`;
    const row = {
      id: randomUUID(), label: name, hint: `ew_live_…${secret.slice(-4)}`, created_at: now, last_used_at: null, revoked_at: null,
    };
    db.prepare('INSERT INTO account_keys (id, owner_hash, key_hash, label, hint, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(row.id, owner, hashCredential(secret), row.label, row.hint, now);
    return { key: view(row), secret };
  }

  function revokeKey(owner, id, now = Date.now()) {
    const row = db.prepare('SELECT * FROM account_keys WHERE id = ? AND owner_hash = ? AND revoked_at IS NULL').get(String(id), owner);
    if (!row) return null;
    db.prepare('UPDATE account_keys SET revoked_at = ? WHERE id = ?').run(now, row.id);
    return view({ ...row, revoked_at: now });
  }

  /** The owner hash behind an active key, or null. Records use to the minute to keep writes rare. */
  function ownerOfKey(key, now = Date.now()) {
    if (typeof key !== 'string' || !API_KEY.test(key)) return null;
    const row = db.prepare('SELECT id, owner_hash, last_used_at FROM account_keys WHERE key_hash = ? AND revoked_at IS NULL')
      .get(hashCredential(key));
    if (!row) return null;
    if (row.last_used_at === null || now - row.last_used_at >= USED_RESOLUTION_MS) {
      db.prepare('UPDATE account_keys SET last_used_at = ? WHERE id = ?').run(now, row.id);
    }
    return row.owner_hash;
  }

  return { settings, saveSettings, keys, createKey, revokeKey, ownerOfKey, close: () => db.close() };
}

/** Resolves an Authorization header to `{ owner, via }`: an API key first, otherwise a browser session. */
export function createAuthenticator({ verifyOwner, accounts }) {
  return async function authenticate(authorization) {
    if (typeof authorization !== 'string') return null;
    const key = authorization.match(/^Bearer (ew_live_[A-Za-z0-9_-]{43})$/)?.[1];
    if (key) {
      const owner = accounts.ownerOfKey(key);
      return owner ? { owner, via: 'key' } : null;
    }
    const account = await verifyOwner(authorization);
    return account ? { owner: accountOwner(account), via: 'session' } : null;
  };
}
