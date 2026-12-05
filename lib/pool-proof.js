import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { assessExit } from '../public/decision.js';
import { FEATURED_MARKETS, MAX_POSITION_USD, MIN_POSITION_USD, USDC } from '../public/markets.js';
import { getMarket, getPoolTrades, getQuoteForTokenAmount } from './data.js';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const CHECK_MS = 5 * 60_000;
const HORIZON_HOURS = 24;
const PARTICIPATION = 0.05;
const TX_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;

function toRawAmount(amount, decimals) {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(amount);
  if (!match || !Number.isInteger(decimals) || decimals < 0 || decimals > 18) return null;
  const [, whole, fraction = ''] = match;
  const digits = fraction.padEnd(decimals, '0').slice(0, decimals);
  const raw = BigInt(whole + digits) + BigInt(Number(fraction[decimals]) >= 5);
  return raw > 0n && raw <= (2n ** 64n - 1n) ? String(raw) : null;
}

async function findSample(market, now, loadTrades) {
  const pools = market.pools.filter(pool => !pool.error);
  if (!pools.length) return { sample: null, issue: 'Market pool data is unavailable.' };
  const feeds = await Promise.allSettled(pools.map(pool => loadTrades(pool.address)));
  const candidates = [];
  let available = 0;
  for (const [index, feed] of feeds.entries()) {
    if (feed.status === 'rejected') continue;
    available++;
    for (const trade of feed.value) {
      if (!trade || trade.is_anomalous || trade.from_token_address !== USDC ||
          trade.to_token_address !== market.token.mint || !TX_PATTERN.test(trade.tx_hash)) continue;
      const age = now - Date.parse(trade.block_timestamp);
      const inputUsdc = Number(trade.from_token_amount);
      if (!(age >= 0 && age <= HOUR_MS && inputUsdc >= MIN_POSITION_USD && inputUsdc <= MAX_POSITION_USD)) continue;
      const rawAmount = toRawAmount(trade.to_token_amount, market.token.decimals);
      if (rawAmount === null) continue;
      const pool = pools[index];
      candidates.push({
        tx: trade.tx_hash, tradedAt: trade.block_timestamp, rawAmount, inputUsdc,
        units: Number(rawAmount) / 10 ** market.token.decimals, pool: pool.address, dex: pool.dex,
      });
    }
  }
  candidates.sort((a, b) => b.inputUsdc - a.inputUsdc || Date.parse(b.tradedAt) - Date.parse(a.tradedAt));
  const chosen = candidates[0];
  const coverage = `${available} of ${pools.length} pool feeds available.`;
  const rateLimited = feeds.some(feed => feed.status === 'rejected' && feed.reason?.status === 429);
  const issue = available ? 'No eligible purchase found in the recent trade feed.'
    : rateLimited ? 'Pool trade feeds are rate limited.' : 'Pool trade feeds are unavailable.';
  return {
    sample: chosen ? { ...chosen, selectedAt: new Date(now).toISOString(), feedsAvailable: available, feedsTotal: pools.length } : null,
    issue: chosen ? null : `${issue} ${coverage}`,
  };
}

export async function assessPoolSample(token, previous, now = Date.now(), {
  loadMarket = getMarket, loadTrades = getPoolTrades, loadQuote = getQuoteForTokenAmount,
} = {}) {
  let market;
  try {
    market = await loadMarket(token.mint);
  } catch {
    market = null;
  }
  const fresh = previous && now - Date.parse(previous.selectedAt) < DAY_MS;
  const selection = fresh ? { sample: previous, issue: null }
    : market ? await findSample(market, now, loadTrades)
      : { sample: null, issue: 'Market history is unavailable.' };
  const { sample, issue } = selection;
  const row = {
    mint: token.mint, symbol: token.symbol, image: market?.token?.image ?? token.image ?? null,
    checkedAt: new Date(now).toISOString(),
    sample, issue, positionUsd: null, assessment: null, quote: null,
  };
  if (!sample) return row;
  if (market?.token?.price > 0) {
    row.positionUsd = sample.units * market.token.price;
    const decision = assessExit(market, {
      size: row.positionUsd, share: PARTICIPATION, hours: HORIZON_HOURS,
    }, undefined, now);
    row.assessment = {
      status: decision.status, label: decision.label, reason: decision.reason,
      baselineP10Usd: decision.targetWindow.baselineP10Usd,
      outageP10Usd: decision.targetWindow.outageP10Usd,
      removedPool: decision.removedPool,
      candleAt: decision.source.latestCandleEnd, markAt: market.capturedAt,
      provider: decision.source.provider,
    };
  }
  try {
    row.quote = await loadQuote(token.mint, sample.rawAmount);
  } catch {
    row.quote = null;
  }
  return row;
}

function defaultDbPath() {
  if (process.env.WATCH_DB_PATH === ':memory:') return ':memory:';
  if (process.env.WATCH_DB_PATH) return join(dirname(process.env.WATCH_DB_PATH), 'pool-proof.sqlite');
  return fileURLToPath(new URL('../.data/pool-proof.sqlite', import.meta.url));
}

export function openPoolProofHistory(path = defaultDbPath()) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS pool_proof_checks (
      mint TEXT NOT NULL,
      window INTEGER NOT NULL,
      checked_at INTEGER NOT NULL,
      row_json TEXT NOT NULL,
      PRIMARY KEY (mint, window)
    );
    CREATE INDEX IF NOT EXISTS pool_proof_by_time ON pool_proof_checks(checked_at DESC);
  `);
  const insert = db.prepare('INSERT OR IGNORE INTO pool_proof_checks VALUES (?, ?, ?, ?)');
  const recent = db.prepare('SELECT row_json FROM pool_proof_checks WHERE mint = ? ORDER BY window DESC LIMIT 1');
  const prune = db.prepare('DELETE FROM pool_proof_checks WHERE checked_at < ?');
  return {
    record(row) {
      const at = Date.parse(row.checkedAt);
      insert.run(row.mint, Math.floor(at / CHECK_MS), at, JSON.stringify(row));
      prune.run(at - 3 * DAY_MS);
    },
    latest(mint) {
      const row = recent.get(mint);
      return row ? JSON.parse(row.row_json) : null;
    },
    list(mints) {
      if (!mints.length) return [];
      const binds = mints.map(() => '?').join(', ');
      return db.prepare(`SELECT row_json FROM pool_proof_checks WHERE mint IN (${binds}) ORDER BY checked_at DESC LIMIT 240`)
        .all(...mints).map(row => JSON.parse(row.row_json));
    },
    close: () => db.close(),
  };
}

const ASCII_SYMBOL = /^[\x20-\x7E]{1,20}$/;

// `loaders` are { loadMarket, loadTrades, loadQuote }; the server passes the ones that read through the history store.
export function startPoolProof({
  enabled = process.env.POOL_PROOF_ENABLED === '1',
  loaders = {},
  history = enabled ? openPoolProofHistory() : null,
  tokens = FEATURED_MARKETS,
  loadDiscover = null,
} = {}) {
  const scans = new Map();
  let activeTokens = [...tokens];

  async function refreshActiveTokens() {
    if (typeof loadDiscover !== 'function') return activeTokens;
    try {
      const discovered = await loadDiscover();
      const baseMints = new Set(tokens.map(t => t.mint));
      const seenSymbols = new Set(tokens.map(t => t.symbol.toLowerCase()));
      const extras = [];
      for (const item of discovered?.tokens ?? []) {
        if (!item?.mint || !item?.symbol || baseMints.has(item.mint)) continue;
        if (!ASCII_SYMBOL.test(item.symbol) || (item.tvlUsd ?? 0) > 10_000_000_000) continue;
        const symLower = item.symbol.toLowerCase();
        if (seenSymbols.has(symLower)) continue;
        seenSymbols.add(symLower);
        extras.push({
          symbol: item.symbol, name: item.name ?? item.symbol, mint: item.mint,
          image: item.image ?? null, dynamic: true,
        });
        if (extras.length >= 2) break;
      }
      activeTokens = [...tokens, ...extras];
    } catch {
      // Keep base featured tokens if discovery is temporarily unavailable.
    }
    return activeTokens;
  }

  async function run() {
    const startedAt = Date.now();
    const list = await refreshActiveTokens();
    const spacingMs = list.length > 1 ? Math.min(20_000, Math.floor((CHECK_MS - 30_000) / list.length)) : 0;
    for (const [index, token] of list.entries()) {
      if (index) await delay(spacingMs, undefined, { ref: false });
      try {
        const existing = history.latest(token.mint);
        if (existing && Math.floor(Date.parse(existing.checkedAt) / CHECK_MS) === Math.floor(Date.now() / CHECK_MS)) {
          scans.set(token.mint, existing);
          continue;
        }
        const row = await assessPoolSample(token, existing?.sample, Date.now(), loaders);
        if (row.sample) history.record(row);
        scans.set(token.mint, row);
      } catch (error) {
        scans.set(token.mint, { issue: 'Latest pool scan could not be completed.' });
        console.error('Pool proof scan failed:', error);
      }
    }
    setTimeout(run, Math.max(CHECK_MS - (Date.now() - startedAt), 0)).unref();
  }
  if (history) void run();
  return {
    read: () => ({
      enabled, checkEveryMinutes: CHECK_MS / 60_000,
      horizonHours: HORIZON_HOURS, participationPct: PARTICIPATION * 100,
      markets: activeTokens.map(token => ({
        ...token, issue: scans.get(token.mint)?.issue ?? null,
        checkedAt: scans.get(token.mint)?.checkedAt ?? null,
      })),
      rows: history?.list(activeTokens.map(token => token.mint)) ?? [],
    }),
  };
}
