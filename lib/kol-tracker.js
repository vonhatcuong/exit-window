import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { SOLANA_MINT_PATTERN } from '../public/markets.js';
import { buildExecutionReport } from './execution-report.js';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const DEFAULT_INTERVAL_MS = 60 * 60_000;
const DEFAULT_SPACING_MS = 45_000;
const INITIAL_DELAY_MS = 8_000;
const WINDOW_DAYS = 30;
const KOLS_JSON_PATH = fileURLToPath(new URL('../data/kols.json', import.meta.url));

const round = (value, places = 2) => (Number.isFinite(value) ? Number(value.toFixed(places)) : 0);

function defaultDbPath() {
  if (process.env.KOL_DB_PATH) return process.env.KOL_DB_PATH;
  if (process.env.WATCH_DB_PATH === ':memory:') return ':memory:';
  if (process.env.WATCH_DB_PATH) return join(dirname(process.env.WATCH_DB_PATH), 'kol-tracker.sqlite');
  return fileURLToPath(new URL('../.data/kol-tracker.sqlite', import.meta.url));
}

export function loadKolList(path = KOLS_JSON_PATH) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    item => item && typeof item.name === 'string' && typeof item.handle === 'string' && SOLANA_MINT_PATTERN.test(item.wallet ?? ''),
  );
}

export function estimateLadderSavingsUsd(report) {
  const rows = Array.isArray(report?.ladderComparison) ? report.ladderComparison : [];
  let saved = 0;
  for (const row of rows) {
    if (typeof row?.actualCostUsd === 'number' && typeof row?.ladderCostUsd === 'number') {
      saved += Math.max(0, row.actualCostUsd - row.ladderCostUsd);
    }
  }
  return round(saved, 2);
}

/**
 * Persistent SQLite store for accumulated KOL wallet exit reports and sell-level execution metrics.
 * Both append-only scan snapshots (`kol_snapshots`) and deduplicated on-chain sells (`kol_trades`)
 * are preserved for historical analysis.
 */
export function openKolStore(path = defaultDbPath(), kols = loadKolList()) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS kol_profiles (
      wallet TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      handle TEXT NOT NULL,
      source TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1,
      added_at INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS kol_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      wallet TEXT NOT NULL,
      window_days INTEGER NOT NULL,
      scanned_at INTEGER NOT NULL,
      sells INTEGER NOT NULL DEFAULT 0,
      sold_usd REAL NOT NULL DEFAULT 0,
      hidden_cost_usd REAL NOT NULL DEFAULT 0,
      hidden_cost_pct REAL,
      est_ladder_savings_usd REAL NOT NULL DEFAULT 0,
      worst_tx TEXT,
      worst_slippage_pct REAL,
      worst_hidden_cost_usd REAL,
      report_json TEXT NOT NULL,
      issue TEXT
    );
    CREATE INDEX IF NOT EXISTS kol_snapshots_wallet ON kol_snapshots(wallet, scanned_at DESC);
    CREATE INDEX IF NOT EXISTS kol_snapshots_time ON kol_snapshots(scanned_at DESC);
    CREATE TABLE IF NOT EXISTS kol_trades (
      tx TEXT NOT NULL,
      wallet TEXT NOT NULL,
      token_mint TEXT NOT NULL,
      token_symbol TEXT,
      traded_at INTEGER NOT NULL,
      pool TEXT,
      dex TEXT,
      fill_usd REAL NOT NULL,
      fill_price_usd REAL,
      ref_price_usd REAL,
      slippage_pct REAL,
      hidden_cost_usd REAL,
      anomalous INTEGER NOT NULL DEFAULT 0,
      first_seen_at INTEGER NOT NULL,
      PRIMARY KEY (tx, wallet, token_mint)
    );
    CREATE INDEX IF NOT EXISTS kol_trades_wallet ON kol_trades(wallet, traded_at DESC);
    CREATE INDEX IF NOT EXISTS kol_trades_token ON kol_trades(token_mint, traded_at DESC);
    CREATE INDEX IF NOT EXISTS kol_trades_slip ON kol_trades(hidden_cost_usd DESC);
  `);

  const now = Date.now();
  const upsertProfile = db.prepare(`
    INSERT INTO kol_profiles (wallet, name, handle, source, active, added_at)
    VALUES (?, ?, ?, ?, 1, ?)
    ON CONFLICT(wallet) DO UPDATE SET
      name = excluded.name,
      handle = excluded.handle,
      source = excluded.source,
      active = 1
  `);
  const insertSnapshot = db.prepare(`
    INSERT INTO kol_snapshots (
      wallet, window_days, scanned_at, sells, sold_usd, hidden_cost_usd, hidden_cost_pct,
      est_ladder_savings_usd, worst_tx, worst_slippage_pct, worst_hidden_cost_usd, report_json, issue
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const upsertTrade = db.prepare(`
    INSERT INTO kol_trades (
      tx, wallet, token_mint, token_symbol, traded_at, pool, dex,
      fill_usd, fill_price_usd, ref_price_usd, slippage_pct, hidden_cost_usd, anomalous, first_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tx, wallet, token_mint) DO UPDATE SET
      token_symbol = COALESCE(excluded.token_symbol, kol_trades.token_symbol),
      ref_price_usd = COALESCE(excluded.ref_price_usd, kol_trades.ref_price_usd),
      slippage_pct = COALESCE(excluded.slippage_pct, kol_trades.slippage_pct),
      hidden_cost_usd = COALESCE(excluded.hidden_cost_usd, kol_trades.hidden_cost_usd)
  `);

  db.exec('BEGIN IMMEDIATE');
  try {
    const activeWallets = new Set();
    for (const kol of kols) {
      activeWallets.add(kol.wallet);
      upsertProfile.run(kol.wallet, kol.name, kol.handle, kol.source || 'Community', now);
    }
    if (activeWallets.size > 0) {
      const existing = db.prepare('SELECT wallet FROM kol_profiles').all();
      const deactivate = db.prepare('UPDATE kol_profiles SET active = 0 WHERE wallet = ?');
      for (const row of existing) {
        if (!activeWallets.has(row.wallet)) deactivate.run(row.wallet);
      }
    }
    db.exec('COMMIT');
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }

  const lastErrors = new Map();

  function recordReport(wallet, report, { windowDays = report?.window?.days ?? WINDOW_DAYS, scannedAt = Date.now(), issue = null } = {}) {
    const totals = report?.totals ?? {};
    const worst = totals.worst ?? null;
    const estSavings = estimateLadderSavingsUsd(report);
    const trades = Array.isArray(report?.trades) ? report.trades : [];

    db.exec('BEGIN IMMEDIATE');
    try {
      insertSnapshot.run(
        wallet,
        windowDays,
        scannedAt,
        totals.sells ?? 0,
        totals.soldUsd ?? 0,
        totals.hiddenCostUsd ?? 0,
        totals.hiddenCostPct ?? null,
        estSavings,
        worst?.tx ?? null,
        worst?.slippagePct ?? null,
        worst?.hiddenCostUsd ?? null,
        JSON.stringify(report ?? {}),
        issue,
      );
      for (const trade of trades) {
        if (!trade?.tx || !trade?.token?.mint) continue;
        const tradedAt = Date.parse(trade.at);
        if (!Number.isFinite(tradedAt)) continue;
        upsertTrade.run(
          trade.tx,
          wallet,
          trade.token.mint,
          trade.token.symbol ?? null,
          tradedAt,
          trade.pool ?? null,
          trade.dex ?? null,
          trade.fillUsd ?? 0,
          trade.fillPriceUsd ?? null,
          trade.refPriceUsd ?? null,
          trade.slippagePct ?? null,
          trade.hiddenCostUsd ?? null,
          trade.anomalous ? 1 : 0,
          scannedAt,
        );
      }
      db.exec('COMMIT');
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
    lastErrors.delete(wallet);
  }

  function recordError(wallet, message, scannedAt = Date.now()) {
    lastErrors.set(wallet, { message, at: scannedAt });
    const hasHealthy = db.prepare('SELECT 1 FROM kol_snapshots WHERE wallet = ? AND issue IS NULL LIMIT 1').get(wallet);
    if (!hasHealthy) {
      insertSnapshot.run(wallet, WINDOW_DAYS, scannedAt, 0, 0, 0, null, 0, null, null, null, '{}', message);
    }
  }

  function latestSnapshot(wallet) {
    const healthy = db.prepare(
      'SELECT * FROM kol_snapshots WHERE wallet = ? AND issue IS NULL ORDER BY scanned_at DESC, id DESC LIMIT 1',
    ).get(wallet);
    if (healthy) return healthy;
    return db.prepare('SELECT * FROM kol_snapshots WHERE wallet = ? ORDER BY scanned_at DESC, id DESC LIMIT 1').get(wallet) ?? null;
  }

  function summary() {
    const profiles = db.prepare('SELECT wallet, name, handle, source FROM kol_profiles WHERE active = 1 ORDER BY added_at ASC, name ASC').all();
    const kolRows = [];
    let totalSoldUsd = 0;
    let totalHiddenCostUsd = 0;
    let totalLadderSavingsUsd = 0;
    let scannedCount = 0;
    let latestScanAt = 0;
    let biggestSlip = null;

    for (const p of profiles) {
      const snap = latestSnapshot(p.wallet);
      const err = lastErrors.get(p.wallet);
      const isHealthy = Boolean(snap && !snap.issue);
      if (isHealthy) {
        scannedCount++;
        totalSoldUsd += snap.sold_usd ?? 0;
        totalHiddenCostUsd += snap.hidden_cost_usd ?? 0;
        totalLadderSavingsUsd += snap.est_ladder_savings_usd ?? 0;
        if (snap.scanned_at > latestScanAt) latestScanAt = snap.scanned_at;
        if (snap.worst_hidden_cost_usd > 0 && (!biggestSlip || snap.worst_hidden_cost_usd > biggestSlip.hiddenCostUsd)) {
          biggestSlip = {
            wallet: p.wallet,
            name: p.name,
            handle: p.handle,
            tx: snap.worst_tx,
            hiddenCostUsd: snap.worst_hidden_cost_usd,
            slippagePct: snap.worst_slippage_pct,
          };
        }
      }
      kolRows.push({
        name: p.name,
        handle: p.handle,
        wallet: p.wallet,
        source: p.source,
        scannedAt: snap ? new Date(snap.scanned_at).toISOString() : null,
        windowDays: snap?.window_days ?? WINDOW_DAYS,
        sells: snap?.sells ?? 0,
        soldUsd: round(snap?.sold_usd ?? 0, 2),
        hiddenCostUsd: round(snap?.hidden_cost_usd ?? 0, 2),
        hiddenCostPct: snap?.hidden_cost_pct ?? null,
        estLadderSavingsUsd: round(snap?.est_ladder_savings_usd ?? 0, 2),
        worst: snap?.worst_tx
          ? {
              tx: snap.worst_tx,
              slippagePct: snap.worst_slippage_pct,
              hiddenCostUsd: snap.worst_hidden_cost_usd,
            }
          : null,
        status: isHealthy ? 'ready' : snap?.issue || err ? 'error' : 'pending',
        issue: err?.message ?? snap?.issue ?? null,
      });
    }

    const recentBigSlips = db.prepare(`
      SELECT t.tx, t.wallet, p.name AS kol_name, p.handle AS kol_handle,
             t.token_mint, t.token_symbol, t.traded_at, t.pool, t.dex,
             t.fill_usd, t.slippage_pct, t.hidden_cost_usd
      FROM kol_trades t
      JOIN kol_profiles p ON p.wallet = t.wallet
      WHERE t.hidden_cost_usd IS NOT NULL AND t.hidden_cost_usd > 0
      ORDER BY t.hidden_cost_usd DESC, t.traded_at DESC
      LIMIT 15
    `).all().map(row => ({
      tx: row.tx,
      wallet: row.wallet,
      kolName: row.kol_name,
      kolHandle: row.kol_handle,
      tokenMint: row.token_mint,
      tokenSymbol: row.token_symbol,
      tradedAt: new Date(row.traded_at).toISOString(),
      pool: row.pool,
      dex: row.dex,
      fillUsd: round(row.fill_usd, 2),
      slippagePct: row.slippage_pct,
      hiddenCostUsd: round(row.hidden_cost_usd, 2),
    }));

    const tradeStats = db.prepare('SELECT COUNT(*) AS cnt FROM kol_trades').get();
    const snapStats = db.prepare('SELECT COUNT(*) AS cnt FROM kol_snapshots').get();

    return {
      updatedAt: latestScanAt ? new Date(latestScanAt).toISOString() : null,
      totals: {
        kolsTracked: profiles.length,
        kolsScanned: scannedCount,
        totalSoldUsd: round(totalSoldUsd, 2),
        totalHiddenCostUsd: round(totalHiddenCostUsd, 2),
        totalLadderSavingsUsd: round(totalLadderSavingsUsd, 2),
        accumulatedTrades: tradeStats?.cnt ?? 0,
        accumulatedSnapshots: snapStats?.cnt ?? 0,
        biggestSlip,
      },
      kols: kolRows,
      recentBigSlips,
    };
  }

  function history(wallet, { limit = 30, tradeLimit = 50 } = {}) {
    const profile = db.prepare('SELECT wallet, name, handle, source, added_at FROM kol_profiles WHERE wallet = ?').get(wallet) ?? null;
    const snapshots = db.prepare(`
      SELECT id, window_days, scanned_at, sells, sold_usd, hidden_cost_usd, hidden_cost_pct,
             est_ladder_savings_usd, worst_tx, worst_slippage_pct, worst_hidden_cost_usd, issue
      FROM kol_snapshots
      WHERE wallet = ?
      ORDER BY scanned_at DESC, id DESC
      LIMIT ?
    `).all(wallet, limit).map(s => ({
      id: s.id,
      windowDays: s.window_days,
      scannedAt: new Date(s.scanned_at).toISOString(),
      sells: s.sells,
      soldUsd: round(s.sold_usd, 2),
      hiddenCostUsd: round(s.hidden_cost_usd, 2),
      hiddenCostPct: s.hidden_cost_pct,
      estLadderSavingsUsd: round(s.est_ladder_savings_usd, 2),
      worstTx: s.worst_tx,
      worstSlippagePct: s.worst_slippage_pct,
      worstHiddenCostUsd: s.worst_hidden_cost_usd,
      issue: s.issue,
    }));
    const trades = db.prepare(`
      SELECT tx, token_mint, token_symbol, traded_at, pool, dex, fill_usd, fill_price_usd,
             ref_price_usd, slippage_pct, hidden_cost_usd, anomalous
      FROM kol_trades
      WHERE wallet = ?
      ORDER BY traded_at DESC
      LIMIT ?
    `).all(wallet, tradeLimit).map(t => ({
      tx: t.tx,
      tokenMint: t.token_mint,
      tokenSymbol: t.token_symbol,
      tradedAt: new Date(t.traded_at).toISOString(),
      pool: t.pool,
      dex: t.dex,
      fillUsd: round(t.fill_usd, 2),
      fillPriceUsd: t.fill_price_usd,
      refPriceUsd: t.ref_price_usd,
      slippagePct: t.slippage_pct,
      hiddenCostUsd: t.hidden_cost_usd,
      anomalous: Boolean(t.anomalous),
    }));
    return {
      wallet,
      profile: profile ? { ...profile, addedAt: new Date(profile.added_at).toISOString() } : null,
      snapshots,
      trades,
    };
  }

  return {
    recordReport,
    recordError,
    latestSnapshot,
    summary,
    history,
    close: () => db.close(),
  };
}

export function startKolTracker({
  enabled = process.env.KOL_TRACKER_ENABLED === '1' ||
    (process.env.KOL_TRACKER_ENABLED !== '0' && process.env.POOL_PROOF_ENABLED === '1'),
  kols = loadKolList(),
  store = enabled ? openKolStore(undefined, kols) : openKolStore(':memory:', kols),
  buildReport = (wallet, opts) => buildExecutionReport(wallet, opts),
  intervalMs = DEFAULT_INTERVAL_MS,
  spacingMs = DEFAULT_SPACING_MS,
  initialDelayMs = INITIAL_DELAY_MS,
} = {}) {
  let stopped = false;

  async function scanWallet(wallet, now = Date.now()) {
    try {
      const report = await buildReport(wallet, { days: WINDOW_DAYS, now });
      store.recordReport(wallet, report, { windowDays: WINDOW_DAYS, scannedAt: now });
      return { ok: true, report };
    } catch (error) {
      const msg = error?.message || 'KOL execution scan failed.';
      store.recordError(wallet, msg, now);
      return { ok: false, error: msg };
    }
  }

  async function run() {
    if (stopped) return;
    if (initialDelayMs > 0) await delay(initialDelayMs, undefined, { ref: false });
    while (!stopped) {
      const startedAt = Date.now();
      for (const [index, kol] of kols.entries()) {
        if (stopped) break;
        const latest = store.latestSnapshot(kol.wallet);
        if (latest && !latest.issue && Date.now() - latest.scanned_at < intervalMs - 5 * 60_000) {
          continue;
        }
        if (index > 0 && spacingMs > 0) {
          await delay(spacingMs, undefined, { ref: false });
        }
        if (stopped) break;
        await scanWallet(kol.wallet, Date.now());
      }
      if (stopped) break;
      const waitMs = Math.max(intervalMs - (Date.now() - startedAt), 60_000);
      await delay(waitMs, undefined, { ref: false });
    }
  }

  if (enabled) void run();

  return {
    read: () => ({
      enabled,
      checkEveryMinutes: Math.round(intervalMs / 60_000),
      ...store.summary(),
    }),
    history: (wallet, opts) => store.history(wallet, opts),
    scanWallet,
    close: () => {
      stopped = true;
      store.close();
    },
  };
}
