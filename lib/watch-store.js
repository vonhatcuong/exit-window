import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { chmodSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { planChanges, watchTransitions } from './watch-rules.js';

export const DATABASE = fileURLToPath(new URL('../.data/watches.sqlite', import.meta.url));
const OWNER_LIMIT = 5;
const IP_LIMIT = 10;
const SERVER_LIMIT = 50;
const IDLE_TTL_MS = 7 * 24 * 3600_000;
const EVENT_LIMIT = 30;
const WATCH_KEY = /^ew_watch_[A-Za-z0-9_-]{43}$/;

export const hashCredential = secret => createHash('sha256').update(secret).digest('hex');
const makeKey = () => `ew_watch_${randomBytes(32).toString('base64url')}`;
const iso = time => new Date(time).toISOString();

export function openWatchStore(path = process.env.WATCH_DB_PATH || DATABASE) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS exit_watches (
      id TEXT PRIMARY KEY,
      owner_hash TEXT NOT NULL,
      key_hash TEXT UNIQUE,
      mint TEXT NOT NULL,
      plan TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      next_check INTEGER NOT NULL,
      last_result TEXT,
      known_states TEXT NOT NULL DEFAULT '{}'
    );
    CREATE INDEX IF NOT EXISTS exit_watches_due ON exit_watches(active, next_check);
    CREATE INDEX IF NOT EXISTS exit_watches_owner ON exit_watches(owner_hash, mint, active);
    CREATE TABLE IF NOT EXISTS exit_watch_events (
      id INTEGER PRIMARY KEY,
      watch_id TEXT NOT NULL REFERENCES exit_watches(id) ON DELETE CASCADE,
      event TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS exit_watch_events_by_watch ON exit_watch_events(watch_id, id);
  `);
  const columns = new Set(db.prepare('PRAGMA table_info(exit_watches)').all().map(column => column.name));
  if (!columns.has('ip_hash')) db.exec('ALTER TABLE exit_watches ADD COLUMN ip_hash TEXT');
  if (!columns.has('touched_at')) {
    db.exec(`
      ALTER TABLE exit_watches ADD COLUMN touched_at INTEGER NOT NULL DEFAULT 0;
      UPDATE exit_watches SET touched_at = created_at WHERE touched_at = 0;
    `);
  }
  db.exec('CREATE INDEX IF NOT EXISTS exit_watches_ip ON exit_watches(ip_hash, active)');
  for (const column of ['webhook_url TEXT', 'webhook_secret TEXT', 'last_delivery_at INTEGER', 'last_status TEXT']) {
    if (!columns.has(column.split(' ')[0])) db.exec(`ALTER TABLE exit_watches ADD COLUMN ${column}`);
  }

  function view(row) {
    if (!row) return null;
    return {
      id: row.id,
      plan: JSON.parse(row.plan),
      active: Boolean(row.active),
      createdAt: iso(row.created_at),
      nextCheckAt: row.active ? iso(row.next_check) : null,
      lastCheck: row.last_result ? JSON.parse(row.last_result) : null,
      events: db.prepare('SELECT event FROM exit_watch_events WHERE watch_id = ? ORDER BY id DESC LIMIT 10')
        .all(row.id).map(item => JSON.parse(item.event)),
      webhook: row.webhook_url ? {
        url: row.webhook_url,
        lastDeliveryAt: row.last_delivery_at ? iso(row.last_delivery_at) : null,
        lastStatus: row.last_status ?? null,
      } : null,
    };
  }

  // The webhook secret is returned once at creation and kept in clear text: it is the HMAC key the worker signs with.
  function create(owner, plan, now = Date.now(), ip = null, webhookUrl = null) {
    const id = randomUUID();
    const key = makeKey();
    const secret = webhookUrl ? randomBytes(32).toString('hex') : null;
    const row = db.prepare(`
      INSERT INTO exit_watches (id, owner_hash, key_hash, mint, plan, created_at, next_check, touched_at, ip_hash, webhook_url, webhook_secret)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE (SELECT COUNT(*) FROM exit_watches WHERE active = 1 AND owner_hash = ?) < ?
        AND (SELECT COUNT(*) FROM exit_watches WHERE active = 1 AND ip_hash = ?) < ?
        AND (SELECT COUNT(*) FROM exit_watches WHERE active = 1) < ?
      RETURNING *
    `).get(id, owner, hashCredential(key), plan.mint, JSON.stringify(plan),
      now, now, now, ip, webhookUrl, secret, owner, OWNER_LIMIT, ip, IP_LIMIT, SERVER_LIMIT);
    if (!row) return null;
    return { watch: view(row), key, ...(secret ? { webhook: { url: webhookUrl, secret } } : {}) };
  }

  function webhookFor(owner, id) {
    const row = db.prepare('SELECT id, mint, webhook_url, webhook_secret FROM exit_watches WHERE id = ? AND owner_hash = ? AND active = 1').get(id, owner ?? '');
    return row?.webhook_url ? { id: row.id, mint: row.mint, url: row.webhook_url, secret: row.webhook_secret } : null;
  }

  function markDelivery(id, at, status) {
    db.prepare('UPDATE exit_watches SET last_delivery_at = ?, last_status = ? WHERE id = ?').run(at, status, id);
  }

  // Reading a plan counts as activity. Idle watches stop after IDLE_TTL_MS.
  function list(owner, mint, now = Date.now()) {
    if (!owner) return [];
    db.prepare('UPDATE exit_watches SET touched_at = ? WHERE owner_hash = ? AND mint = ? AND active = 1').run(now, owner, mint);
    return db.prepare(`
      SELECT * FROM exit_watches WHERE owner_hash = ? AND mint = ?
      ORDER BY active DESC, created_at DESC LIMIT 20
    `).all(owner, mint).map(view);
  }

  function hasWatches(owner) {
    return !!owner && !!db.prepare('SELECT 1 FROM exit_watches WHERE owner_hash = ? LIMIT 1').get(owner);
  }

  // Mints with active watches: most watches first, then the most recently watched.
  function watchedMints() {
    return db.prepare('SELECT mint FROM exit_watches WHERE active = 1 GROUP BY mint ORDER BY COUNT(*) DESC, MAX(created_at) DESC')
      .all().map(row => row.mint);
  }

  function transferOwner(previousOwner, owner) {
    return db.prepare('UPDATE exit_watches SET owner_hash = ? WHERE owner_hash = ?').run(owner, previousOwner).changes;
  }

  function lookup(key) {
    if (!WATCH_KEY.test(key ?? '')) return null;
    return view(db.prepare('SELECT * FROM exit_watches WHERE key_hash = ? AND active = 1').get(hashCredential(key)));
  }

  function rotate(owner, id, now = Date.now()) {
    if (!owner) return null;
    const key = makeKey();
    const row = db.prepare(`
      UPDATE exit_watches SET key_hash = ?, touched_at = ? WHERE id = ? AND owner_hash = ? AND active = 1 RETURNING *
    `).get(hashCredential(key), now, id, owner);
    return row ? { watch: view(row), key } : null;
  }

  function stop(owner, id) {
    if (!owner) return null;
    return view(db.prepare(`
      UPDATE exit_watches SET active = 0, key_hash = NULL WHERE id = ? AND owner_hash = ? RETURNING *
    `).get(id, owner));
  }

  function expireIdle(now = Date.now()) {
    return db.prepare('UPDATE exit_watches SET active = 0, key_hash = NULL WHERE active = 1 AND touched_at < ?')
      .run(now - IDLE_TTL_MS).changes;
  }

  function claim(now, cadenceMs) {
    const row = db.prepare(`
      UPDATE exit_watches SET next_check = ? WHERE id = (
        SELECT id FROM exit_watches WHERE active = 1 AND next_check <= ? ORDER BY next_check LIMIT 1
      ) RETURNING id, plan, next_check
    `).get(now + cadenceMs, now);
    return row ? { id: row.id, plan: JSON.parse(row.plan), nextCheck: row.next_check } : null;
  }

  // Returns the plan-field changes and the webhook target so the worker can notify without holding the transaction.
  function record(claimed, result) {
    let outcome = { changes: [], webhook: null };
    db.exec('BEGIN IMMEDIATE');
    try {
      const row = db.prepare('SELECT known_states, mint, webhook_url, webhook_secret FROM exit_watches WHERE id = ? AND active = 1 AND next_check = ?')
        .get(claimed.id, claimed.nextCheck);
      if (row) {
        const previous = JSON.parse(row.known_states);
        const { known, events } = watchTransitions(previous, result);
        const { state, changes } = planChanges(previous.plan ?? null, result.plan ?? null);
        known.plan = state;
        outcome = { changes, webhook: row.webhook_url ? { id: claimed.id, mint: row.mint, url: row.webhook_url, secret: row.webhook_secret } : null };
        db.prepare('UPDATE exit_watches SET last_result = ?, known_states = ? WHERE id = ?')
          .run(JSON.stringify(result), JSON.stringify(known), claimed.id);
        const insert = db.prepare('INSERT INTO exit_watch_events (watch_id, event) VALUES (?, ?)');
        for (const event of events) insert.run(claimed.id, JSON.stringify(event));
        if (events.length) {
          db.prepare(`
            DELETE FROM exit_watch_events WHERE watch_id = ? AND id NOT IN (
              SELECT id FROM exit_watch_events WHERE watch_id = ? ORDER BY id DESC LIMIT ?
            )
          `).run(claimed.id, claimed.id, EVENT_LIMIT);
        }
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    return outcome;
  }

  return { create, list, hasWatches, watchedMints, transferOwner, lookup, rotate, stop, expireIdle, claim, record, webhookFor, markDelivery, close: () => db.close() };
}
