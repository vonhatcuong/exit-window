import { chmodSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const TEN_MINUTES = 10 * 60_000;
const HOUR_MS = 3600_000;
const PLAN_BUCKET_MS = 15 * 60_000;
const KEEP_MS = 90 * 24 * HOUR_MS;
const TRADE_TEXT = ['tx_hash', 'kind', 'from_token_amount', 'to_token_amount', 'price_from_in_usd', 'price_to_in_usd', 'volume_in_usd'];
const TRADE_ADDRESSES = ['from_token_address', 'to_token_address', 'tx_from_address'];
const iso = time => time === null || time === undefined ? null : new Date(time).toISOString();

function defaultPath() {
  if (process.env.WATCH_DB_PATH === ':memory:') return ':memory:';
  if (process.env.WATCH_DB_PATH) return join(dirname(process.env.WATCH_DB_PATH), 'market-history.sqlite');
  return fileURLToPath(new URL('../.data/market-history.sqlite', import.meta.url));
}

// Market history: everything the server fetches or computes, kept so it can be read back and analysed later.
// Times are epoch milliseconds, except candle hours, which are unix seconds like the API's.
export function openHistoryStore(path = defaultPath()) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  if (path !== ':memory:') chmodSync(path, 0o600);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tokens (
      mint TEXT PRIMARY KEY, symbol TEXT, name TEXT, image TEXT, decimals INTEGER,
      tracked_reason TEXT, last_requested_at INTEGER, last_collected_at INTEGER, backfilled_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS token_prices (
      mint TEXT NOT NULL, bucket INTEGER NOT NULL, at INTEGER NOT NULL, price REAL,
      PRIMARY KEY (mint, bucket)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS pool_snapshots (
      mint TEXT NOT NULL, bucket INTEGER NOT NULL, rank INTEGER NOT NULL, pool TEXT NOT NULL, at INTEGER NOT NULL,
      dex TEXT, tvl REAL, reported_24h_volume REAL, created_at REAL,
      PRIMARY KEY (mint, bucket, rank)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS candles (
      pool TEXT NOT NULL, mint TEXT NOT NULL, hour INTEGER NOT NULL, volume REAL NOT NULL, close_usd REAL,
      PRIMARY KEY (pool, mint, hour)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS pool_state (
      pool TEXT PRIMARY KEY, candles_hour INTEGER, trades_from INTEGER, trades_to INTEGER
    );
    -- Pool, token and wallet addresses repeat on every trade, so a trade refers to them by number. Read trades through trade_rows.
    CREATE TABLE IF NOT EXISTS addresses (id INTEGER PRIMARY KEY, address TEXT NOT NULL UNIQUE);
    CREATE TABLE IF NOT EXISTS trades (
      id INTEGER PRIMARY KEY, pool_id INTEGER NOT NULL, at INTEGER NOT NULL, tx_hash TEXT NOT NULL, kind TEXT,
      from_id INTEGER, to_id INTEGER, from_token_amount TEXT, to_token_amount TEXT,
      price_from_in_usd TEXT, price_to_in_usd TEXT, volume_in_usd TEXT, usd REAL, wallet_id INTEGER, is_anomalous INTEGER
    );
    -- One swap is one transaction, direction and token amount. Its USD value is not part of the key:
    -- the provider re-prices a swap between fetches, which stored it twice.
    CREATE UNIQUE INDEX IF NOT EXISTS trades_swap ON trades(pool_id, tx_hash, from_id, from_token_amount);
    CREATE INDEX IF NOT EXISTS trades_by_pool ON trades(pool_id, at);
    CREATE VIEW IF NOT EXISTS trade_rows AS
      SELECT pools.address AS pool, trades.at, tx_hash, kind, sold.address AS from_token_address, bought.address AS to_token_address,
        from_token_amount, to_token_amount, price_from_in_usd, price_to_in_usd, volume_in_usd, usd,
        wallets.address AS tx_from_address, is_anomalous
      FROM trades
      JOIN addresses AS pools ON pools.id = trades.pool_id
      LEFT JOIN addresses AS sold ON sold.id = trades.from_id
      LEFT JOIN addresses AS bought ON bought.id = trades.to_id
      LEFT JOIN addresses AS wallets ON wallets.id = trades.wallet_id;
    CREATE TABLE IF NOT EXISTS token_snapshots (
      mint TEXT NOT NULL, kind TEXT NOT NULL, hour INTEGER NOT NULL, at INTEGER NOT NULL, value TEXT NOT NULL,
      PRIMARY KEY (mint, kind, hour)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS quotes (
      id INTEGER PRIMARY KEY, mint TEXT NOT NULL, at INTEGER NOT NULL, raw_amount TEXT NOT NULL, output_usdc REAL NOT NULL,
      venues TEXT NOT NULL, size_usd REAL, units REAL, mark REAL
    );
    CREATE INDEX IF NOT EXISTS quotes_by_mint ON quotes(mint, at);
    CREATE TABLE IF NOT EXISTS exit_plans (
      mint TEXT NOT NULL, size_usd REAL NOT NULL, max_loss_pct REAL NOT NULL, bucket INTEGER NOT NULL, at INTEGER NOT NULL,
      verdict TEXT, exit_score REAL, p10_usd REAL, plan TEXT NOT NULL,
      PRIMARY KEY (mint, size_usd, max_loss_pct, bucket)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS collector_calls (day TEXT PRIMARY KEY, calls INTEGER NOT NULL);
  `);

  function transaction(work) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  const upsertToken = db.prepare(`
    INSERT INTO tokens (mint, symbol, name, image, decimals) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(mint) DO UPDATE SET symbol = excluded.symbol, name = excluded.name, image = excluded.image, decimals = excluded.decimals
  `);
  const upsertPrice = db.prepare('INSERT OR REPLACE INTO token_prices (mint, bucket, at, price) VALUES (?, ?, ?, ?)');
  function saveToken(token, at) {
    transaction(() => {
      upsertToken.run(token.mint, token.symbol, token.name, token.image, token.decimals);
      upsertPrice.run(token.mint, Math.floor(at / TEN_MINUTES), at, token.price);
    });
  }

  const readToken = db.prepare(`
    SELECT tokens.mint, symbol, name, image, decimals, price, at FROM tokens
    JOIN token_prices ON token_prices.mint = tokens.mint
    WHERE tokens.mint = ? ORDER BY bucket DESC LIMIT 1
  `);
  function token(mint) {
    const row = readToken.get(mint);
    return row ? { mint: row.mint, symbol: row.symbol, name: row.name, image: row.image, decimals: row.decimals, price: row.price, pricedAt: row.at } : null;
  }

  const clearPools = db.prepare('DELETE FROM pool_snapshots WHERE mint = ? AND bucket = ?');
  const insertPool = db.prepare('INSERT INTO pool_snapshots (mint, bucket, rank, pool, at, dex, tvl, reported_24h_volume, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
  function savePools(mint, pools, at) {
    const bucket = Math.floor(at / TEN_MINUTES);
    transaction(() => {
      clearPools.run(mint, bucket);
      pools.forEach((pool, rank) => insertPool.run(mint, bucket, rank, pool.address, at, pool.dex, pool.tvl, pool.reported24hVolume, pool.createdAt));
    });
  }

  const readPools = db.prepare(`
    SELECT pool, at, dex, tvl, reported_24h_volume, created_at FROM pool_snapshots
    WHERE mint = ? AND bucket = (SELECT MAX(bucket) FROM pool_snapshots WHERE mint = ?) ORDER BY rank
  `);
  function pools(mint) {
    const rows = readPools.all(mint, mint);
    if (!rows.length) return null;
    return {
      at: rows[0].at,
      pools: rows.map(row => ({ address: row.pool, dex: row.dex, tvl: row.tvl, reported24hVolume: row.reported_24h_volume, createdAt: row.created_at })),
    };
  }

  const upsertCandle = db.prepare('INSERT OR REPLACE INTO candles (pool, mint, hour, volume, close_usd) VALUES (?, ?, ?, ?, ?)');
  const setCandlesHour = db.prepare(`
    INSERT INTO pool_state (pool, candles_hour) VALUES (?, ?) ON CONFLICT(pool) DO UPDATE SET candles_hour = excluded.candles_hour
  `);
  function saveCandles(pool, mint, candles, hour) {
    transaction(() => {
      for (const [time, candle] of candles) upsertCandle.run(pool, mint, time, candle.volume, candle.closeUsd);
      setCandlesHour.run(pool, hour);
    });
  }

  const readCandles = db.prepare('SELECT hour, volume, close_usd FROM candles WHERE pool = ? AND mint = ? AND hour >= ? ORDER BY hour');
  const candles = (pool, mint, fromHour) => new Map(readCandles.all(pool, mint, fromHour)
    .map(row => [row.hour, { volume: row.volume, closeUsd: row.close_usd }]));
  const readState = db.prepare('SELECT candles_hour, trades_from, trades_to FROM pool_state WHERE pool = ?');
  const candlesHour = pool => readState.get(pool)?.candles_hour ?? null;

  function coverage(pool) {
    const state = readState.get(pool);
    return state && state.trades_to !== null ? { from: state.trades_from, to: state.trades_to } : null;
  }

  const addAddress = db.prepare('INSERT OR IGNORE INTO addresses (address) VALUES (?)');
  const addressId = '(SELECT id FROM addresses WHERE address = ?)';
  const insertTrade = db.prepare(`
    INSERT OR IGNORE INTO trades (pool_id, at, ${TRADE_TEXT.join(', ')}, from_id, to_id, wallet_id, usd, is_anomalous)
    VALUES (${addressId}, ?, ${TRADE_TEXT.map(() => '?').join(', ')}, ${addressId}, ${addressId}, ${addressId}, ?, ?)
  `);
  const setCoverage = db.prepare(`
    INSERT INTO pool_state (pool, trades_from, trades_to) VALUES (?, ?, ?)
    ON CONFLICT(pool) DO UPDATE SET trades_from = excluded.trades_from, trades_to = excluded.trades_to
  `);
  // `covers` marks a fetch of the full feed between `from` and `to`; `exhausted` says it reached `from`.
  // A fetch that touches the stored range extends it. One that leaves a gap restarts it, so the gap is never claimed.
  function saveTrades(pool, rows, { from = null, to = null, exhausted = false, covers = false } = {}) {
    return transaction(() => {
      let inserted = 0;
      let oldest = Infinity;
      addAddress.run(pool);
      for (const row of rows) {
        const at = Date.parse(row?.block_timestamp);
        if (!Number.isFinite(at)) continue;
        oldest = Math.min(oldest, at);
        if (!row.tx_hash) continue;
        const usd = Number(row.volume_in_usd);
        const addresses = TRADE_ADDRESSES.map(field => row[field] ?? null);
        for (const address of addresses) if (address !== null) addAddress.run(address);
        inserted += insertTrade.run(pool, at, ...TRADE_TEXT.map(field => row[field] ?? null), ...addresses,
          Number.isFinite(usd) ? usd : null, row.is_anomalous === undefined ? null : Number(Boolean(row.is_anomalous))).changes;
      }
      if (covers) {
        const fetched = { from: exhausted ? from : Math.min(oldest, to), to };
        const stored = coverage(pool);
        const merged = stored && fetched.from <= stored.to && fetched.to >= stored.from
          ? { from: Math.min(stored.from, fetched.from), to: Math.max(stored.to, fetched.to) } : fetched;
        setCoverage.run(pool, merged.from, merged.to);
      }
      return inserted;
    });
  }

  const readTrades = db.prepare(`
    SELECT trades.at, ${TRADE_TEXT.join(', ')}, is_anomalous,
      sold.address AS from_token_address, bought.address AS to_token_address, wallets.address AS tx_from_address
    FROM trades
    LEFT JOIN addresses AS sold ON sold.id = trades.from_id
    LEFT JOIN addresses AS bought ON bought.id = trades.to_id
    LEFT JOIN addresses AS wallets ON wallets.id = trades.wallet_id
    WHERE pool_id = ${addressId} AND trades.at >= ? AND trades.at <= ? AND (? IS NULL OR usd > ?) ORDER BY trades.at DESC, trades.id
  `);
  // Rows in the shape the trade feed returns, newest first.
  function trades(pool, { from, to, minUsd = null }) {
    return readTrades.all(pool, from, to, minUsd, minUsd).map(row => {
      const trade = { block_timestamp: new Date(row.at).toISOString().replace('.000Z', 'Z') };
      for (const field of [...TRADE_TEXT, ...TRADE_ADDRESSES]) if (row[field] !== null) trade[field] = row[field];
      if (row.is_anomalous !== null) trade.is_anomalous = Boolean(row.is_anomalous);
      trade.pool_address = pool;
      return trade;
    });
  }

  const upsertSnapshot = db.prepare('INSERT OR REPLACE INTO token_snapshots (mint, kind, hour, at, value) VALUES (?, ?, ?, ?, ?)');
  const saveSnapshot = (mint, kind, value, at) => void upsertSnapshot.run(mint, kind, Math.floor(at / HOUR_MS), at, JSON.stringify(value));
  const readSnapshot = db.prepare('SELECT at, value FROM token_snapshots WHERE mint = ? AND kind = ? ORDER BY hour DESC LIMIT 1');
  function snapshot(mint, kind) {
    const row = readSnapshot.get(mint, kind);
    return row ? { at: row.at, value: JSON.parse(row.value) } : null;
  }

  const insertQuote = db.prepare('INSERT INTO quotes (mint, at, raw_amount, output_usdc, venues, size_usd, units, mark) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  function saveQuote({ mint, rawAmount, outputUsdc, receivedAt, venues = [], sizeUsd = null, units = null, mark = null }) {
    insertQuote.run(mint, Date.parse(receivedAt), String(rawAmount), outputUsdc, JSON.stringify(venues), sizeUsd, units, mark);
  }

  const insertPlan = db.prepare(`
    INSERT OR IGNORE INTO exit_plans (mint, size_usd, max_loss_pct, bucket, at, verdict, exit_score, p10_usd, plan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  // The insights blob is stored through its own tables and the action links are derived, so neither is repeated here.
  function savePlan(plan) {
    const at = Date.parse(plan.asOf);
    const { insights, actions, ...kept } = plan;
    insertPlan.run(plan.mint, plan.sizeUsd, plan.maxLossPct, Math.floor(at / PLAN_BUCKET_MS), at,
      plan.verdict ?? null, plan.exitScore?.value ?? null, plan.capacity?.p10Usd ?? null, JSON.stringify(kept));
  }

  const readPlans = db.prepare('SELECT at, size_usd, max_loss_pct, verdict, exit_score, p10_usd, plan FROM exit_plans WHERE mint = ? ORDER BY at');
  const plans = mint => readPlans.all(mint).map(row => ({
    at: row.at, sizeUsd: row.size_usd, maxLossPct: row.max_loss_pct, verdict: row.verdict,
    exitScore: row.exit_score, p10Usd: row.p10_usd, plan: JSON.parse(row.plan),
  }));

  const touch = db.prepare(`
    INSERT INTO tokens (mint, last_requested_at) VALUES (?, ?) ON CONFLICT(mint) DO UPDATE SET last_requested_at = excluded.last_requested_at
  `);
  const touchRequested = (mint, at) => void touch.run(mint, at);
  const readRequested = db.prepare('SELECT mint FROM tokens WHERE last_requested_at >= ? ORDER BY last_requested_at DESC');
  const requestedSince = at => readRequested.all(at).map(row => row.mint);

  const track = db.prepare(`
    INSERT INTO tokens (mint, tracked_reason) VALUES (?, ?) ON CONFLICT(mint) DO UPDATE SET tracked_reason = excluded.tracked_reason
  `);
  function setTracked(list) {
    transaction(() => {
      db.exec('UPDATE tokens SET tracked_reason = NULL');
      for (const { mint, reason } of list) track.run(mint, reason);
    });
  }
  const readTracked = db.prepare('SELECT mint, tracked_reason FROM tokens WHERE tracked_reason IS NOT NULL ORDER BY rowid');
  const tracked = () => readTracked.all().map(row => ({ mint: row.mint, reason: row.tracked_reason }));

  const stamp = column => db.prepare(`
    INSERT INTO tokens (mint, ${column}) VALUES (?, ?) ON CONFLICT(mint) DO UPDATE SET ${column} = excluded.${column}
  `);
  const collected = stamp('last_collected_at');
  const backfilled = stamp('backfilled_at');
  const markCollected = (mint, at) => void collected.run(mint, at);
  const markBackfilled = (mint, at) => void backfilled.run(mint, at);
  const readMeta = db.prepare('SELECT tracked_reason, last_collected_at, backfilled_at FROM tokens WHERE mint = ?');
  const backfilledAt = mint => readMeta.get(mint)?.backfilled_at ?? null;

  const bumpCalls = db.prepare('INSERT INTO collector_calls (day, calls) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET calls = calls + excluded.calls');
  const addCalls = (day, count) => void bumpCalls.run(day, count);
  const readCalls = db.prepare('SELECT calls FROM collector_calls WHERE day = ?');
  const callsOn = day => readCalls.get(day)?.calls ?? 0;

  function prune(now) {
    const cutoff = now - KEEP_MS;
    transaction(() => {
      db.prepare('DELETE FROM trades WHERE at < ?').run(cutoff);
      db.prepare('DELETE FROM token_snapshots WHERE at < ?').run(cutoff);
      db.prepare('UPDATE pool_state SET trades_from = ? WHERE trades_from < ?').run(cutoff, cutoff);
    });
  }

  const span = (sql, scale = 1) => {
    const statement = db.prepare(sql);
    return mint => {
      const row = statement.get(mint);
      return { rows: row.rows, first: row.rows ? iso(row.first * scale) : null, last: row.rows ? iso(row.last * scale) : null };
    };
  };
  const spans = {
    prices: span('SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM token_prices WHERE mint = ?'),
    pools: span('SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM pool_snapshots WHERE mint = ?'),
    candles: span('SELECT COUNT(*) AS rows, MIN(hour) AS first, MAX(hour) AS last FROM candles WHERE mint = ?', 1000),
    trades: span(`SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM trades
      WHERE pool_id IN (SELECT id FROM addresses WHERE address IN (SELECT DISTINCT pool FROM pool_snapshots WHERE mint = ?))`),
    snapshots: span('SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM token_snapshots WHERE mint = ?'),
    quotes: span('SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM quotes WHERE mint = ?'),
    plans: span('SELECT COUNT(*) AS rows, MIN(at) AS first, MAX(at) AS last FROM exit_plans WHERE mint = ?'),
  };
  // How much is stored for one token: row count and first and last timestamp per kind of data.
  function summary(mint) {
    const meta = readMeta.get(mint);
    return {
      mint, tracked: Boolean(meta?.tracked_reason), trackedReason: meta?.tracked_reason ?? null,
      lastCollectedAt: iso(meta?.last_collected_at),
      data: Object.fromEntries(Object.entries(spans).map(([kind, read]) => [kind, read(mint)])),
    };
  }

  return {
    saveToken, token, savePools, pools, saveCandles, candles, candlesHour, saveTrades, trades, coverage,
    saveSnapshot, snapshot, saveQuote, savePlan, plans, touchRequested, requestedSince, setTracked, tracked,
    markCollected, markBackfilled, backfilledAt, addCalls, callsOn, prune, summary, close: () => db.close(),
  };
}
