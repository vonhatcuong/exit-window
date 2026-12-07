import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { FEATURED_MARKETS, MARKETS, SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import {
  getMarket,
  getMinuteCloses,
  getPoolTrades,
  getQuoteForTokenAmount,
  getTokenMetadataBatch,
  getTrendingSolanaTokens,
} from './data.js';
import { discoverLongTail } from './insights.js';
import { timingProfile } from './exit-model.js';
import { capacityOf, recommendedSliceUsd } from './exit-plan.js';
import {
  getTopWalletHolders,
  getWalletSwapsHelius,
  heliusApiKey,
  heliusRpcUrl,
  parseHeliusSellFromTx,
  WSOL_MINT,
} from './helius.js';
import { loadKolList } from './kol-tracker.js';

const HOUR_MS = 3600_000;
const DAY_MS = 24 * HOUR_MS;
const DEFAULT_INTERVAL_MS = 10 * 60_000;
const INITIAL_DELAY_MS = 3_500;
const MIN_SUGGESTION_USD = 5_000;
const MAX_SUGGESTION_USD = 25_000_000;
const MIN_BIG_SELL_USD = 500;
const MAX_QUOTE_CHUNK_USD = 250_000;
const MAX_TOKENS_PER_CYCLE = 10;
const HOLDERS_PER_TOKEN = 4;

const round = (value, places = 2) => (Number.isFinite(value) ? Number(value.toFixed(places)) : 0);
const safeNum = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function defaultDbPath() {
  if (process.env.WHALE_RADAR_DB_PATH) return process.env.WHALE_RADAR_DB_PATH;
  if (process.env.WATCH_DB_PATH === ':memory:') return ':memory:';
  if (process.env.WATCH_DB_PATH) return join(dirname(process.env.WATCH_DB_PATH), 'whale-radar.sqlite');
  return fileURLToPath(new URL('../.data/whale-radar.sqlite', import.meta.url));
}

function bestHoursLabel(market) {
  try {
    const profile = timingProfile(market);
    return profile?.bestHours?.label ?? null;
  } catch {
    return null;
  }
}

/**
 * Persistent SQLite store for proactively discovered big exits and at-risk holder suggestions.
 */
export function openWhaleRadarStore(path = defaultDbPath()) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS big_sells (
      tx TEXT NOT NULL,
      mint TEXT NOT NULL,
      wallet TEXT,
      symbol TEXT,
      token_name TEXT,
      image TEXT,
      pool TEXT,
      dex TEXT,
      traded_at INTEGER NOT NULL,
      fill_usd REAL NOT NULL,
      fill_price_usd REAL,
      ref_price_usd REAL,
      ref_source TEXT,
      slippage_pct REAL,
      hidden_cost_usd REAL,
      est_ladder_cost_usd REAL,
      est_savings_usd REAL,
      source TEXT NOT NULL,
      first_seen_at INTEGER NOT NULL,
      PRIMARY KEY (tx, mint)
    );
    CREATE INDEX IF NOT EXISTS big_sells_time ON big_sells(traded_at DESC);
    CREATE INDEX IF NOT EXISTS big_sells_mint ON big_sells(mint, traded_at DESC);

    CREATE TABLE IF NOT EXISTS exit_suggestions (
      wallet TEXT NOT NULL,
      mint TEXT NOT NULL,
      symbol TEXT,
      token_name TEXT,
      image TEXT,
      token_amount REAL NOT NULL,
      position_usd REAL NOT NULL,
      safe_24h_usd REAL,
      safe_single_order_usd REAL,
      overhang_ratio REAL,
      recommended_slices INTEGER NOT NULL,
      slice_usd REAL NOT NULL,
      best_hours TEXT,
      est_dump_slip_pct REAL,
      est_dump_cost_usd REAL,
      est_split_cost_usd REAL,
      est_savings_usd REAL,
      risk_level TEXT NOT NULL,
      verdict TEXT NOT NULL,
      scanned_at INTEGER NOT NULL,
      PRIMARY KEY (wallet, mint)
    );
    CREATE INDEX IF NOT EXISTS exit_suggestions_savings ON exit_suggestions(est_savings_usd DESC, position_usd DESC);
    CREATE INDEX IF NOT EXISTS exit_suggestions_mint ON exit_suggestions(mint, position_usd DESC);
  `);

  const upsertBigSellStmt = db.prepare(`
    INSERT INTO big_sells (
      tx, mint, wallet, symbol, token_name, image, pool, dex, traded_at,
      fill_usd, fill_price_usd, ref_price_usd, ref_source, slippage_pct,
      hidden_cost_usd, est_ladder_cost_usd, est_savings_usd, source, first_seen_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(tx, mint) DO UPDATE SET
      wallet = COALESCE(excluded.wallet, big_sells.wallet),
      symbol = COALESCE(excluded.symbol, big_sells.symbol),
      token_name = COALESCE(excluded.token_name, big_sells.token_name),
      image = COALESCE(excluded.image, big_sells.image),
      pool = COALESCE(excluded.pool, big_sells.pool),
      dex = COALESCE(excluded.dex, big_sells.dex),
      ref_price_usd = COALESCE(excluded.ref_price_usd, big_sells.ref_price_usd),
      ref_source = COALESCE(excluded.ref_source, big_sells.ref_source),
      slippage_pct = COALESCE(excluded.slippage_pct, big_sells.slippage_pct),
      hidden_cost_usd = COALESCE(excluded.hidden_cost_usd, big_sells.hidden_cost_usd),
      est_ladder_cost_usd = COALESCE(excluded.est_ladder_cost_usd, big_sells.est_ladder_cost_usd),
      est_savings_usd = COALESCE(excluded.est_savings_usd, big_sells.est_savings_usd)
  `);

  const upsertSuggestionStmt = db.prepare(`
    INSERT INTO exit_suggestions (
      wallet, mint, symbol, token_name, image, token_amount, position_usd,
      safe_24h_usd, safe_single_order_usd, overhang_ratio, recommended_slices,
      slice_usd, best_hours, est_dump_slip_pct, est_dump_cost_usd,
      est_split_cost_usd, est_savings_usd, risk_level, verdict, scanned_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(wallet, mint) DO UPDATE SET
      symbol = COALESCE(excluded.symbol, exit_suggestions.symbol),
      token_name = COALESCE(excluded.token_name, exit_suggestions.token_name),
      image = COALESCE(excluded.image, exit_suggestions.image),
      token_amount = excluded.token_amount,
      position_usd = excluded.position_usd,
      safe_24h_usd = COALESCE(excluded.safe_24h_usd, exit_suggestions.safe_24h_usd),
      safe_single_order_usd = excluded.safe_single_order_usd,
      overhang_ratio = excluded.overhang_ratio,
      recommended_slices = excluded.recommended_slices,
      slice_usd = excluded.slice_usd,
      best_hours = COALESCE(excluded.best_hours, exit_suggestions.best_hours),
      est_dump_slip_pct = excluded.est_dump_slip_pct,
      est_dump_cost_usd = excluded.est_dump_cost_usd,
      est_split_cost_usd = excluded.est_split_cost_usd,
      est_savings_usd = excluded.est_savings_usd,
      risk_level = excluded.risk_level,
      verdict = excluded.verdict,
      scanned_at = excluded.scanned_at
  `);

  function upsertBigSell(row, now = Date.now()) {
    if (!row?.tx || !row?.mint || !(row.fillUsd > 0)) return false;
    const tradedMs = typeof row.tradedAt === 'number' ? row.tradedAt : Date.parse(row.tradedAt);
    upsertBigSellStmt.run(
      row.tx,
      row.mint,
      row.wallet ?? null,
      row.symbol ?? null,
      row.tokenName ?? null,
      row.image ?? null,
      row.pool ?? null,
      row.dex ?? null,
      Number.isFinite(tradedMs) ? tradedMs : now,
      round(row.fillUsd, 2),
      safeNum(row.fillPriceUsd),
      safeNum(row.refPriceUsd),
      row.refSource ?? null,
      safeNum(row.slippagePct),
      safeNum(row.hiddenCostUsd),
      safeNum(row.estLadderCostUsd),
      safeNum(row.estSavingsUsd),
      row.source ?? 'helius',
      now,
    );
    return true;
  }

  function upsertSuggestion(row, now = Date.now()) {
    if (!row?.wallet || !row?.mint || !(row.positionUsd > 0)) return false;
    upsertSuggestionStmt.run(
      row.wallet,
      row.mint,
      row.symbol ?? null,
      row.tokenName ?? null,
      row.image ?? null,
      round(row.tokenAmount, 6),
      round(row.positionUsd, 2),
      safeNum(row.safe24hUsd),
      safeNum(row.safeSingleOrderUsd),
      safeNum(row.overhangRatio),
      Math.max(1, Math.round(row.recommendedSlices ?? 4)),
      round(row.sliceUsd, 2),
      row.bestHours ?? null,
      safeNum(row.estDumpSlipPct),
      safeNum(row.estDumpCostUsd),
      safeNum(row.estSplitCostUsd),
      safeNum(row.estSavingsUsd),
      row.riskLevel ?? 'moderate',
      row.verdict ?? 'split',
      typeof row.scannedAt === 'number' ? row.scannedAt : now,
    );
    return true;
  }

  function read({ mint = null, minUsd = 0, limit = 50, env = process.env } = {}) {
    const validMint = mint && SOLANA_MINT_PATTERN.test(mint) ? mint : null;
    const floorUsd = Number.isFinite(Number(minUsd)) && Number(minUsd) > 0 ? Number(minUsd) : 0;
    const cap = Math.min(Math.max(1, Number(limit) || 50), 100);

    const sellWhere = [];
    const sellParams = [];
    if (validMint) {
      sellWhere.push('mint = ?');
      sellParams.push(validMint);
    }
    if (floorUsd > 0) {
      sellWhere.push('fill_usd >= ?');
      sellParams.push(floorUsd);
    }
    const sellClause = sellWhere.length ? `WHERE ${sellWhere.join(' AND ')}` : '';

    const suggWhere = [];
    const suggParams = [];
    if (validMint) {
      suggWhere.push('mint = ?');
      suggParams.push(validMint);
    }
    if (floorUsd > 0) {
      suggWhere.push('position_usd >= ?');
      suggParams.push(floorUsd);
    }
    const suggClause = suggWhere.length ? `WHERE ${suggWhere.join(' AND ')}` : '';

    const sellRows = db.prepare(`
      SELECT * FROM big_sells ${sellClause}
      ORDER BY traded_at DESC
      LIMIT ?
    `).all(...sellParams, cap);

    const suggRows = db.prepare(`
      SELECT * FROM exit_suggestions ${suggClause}
      ORDER BY COALESCE(est_savings_usd, 0) DESC, position_usd DESC
      LIMIT ?
    `).all(...suggParams, cap);

    const sellTotals = db.prepare(`
      SELECT COUNT(*) AS cnt,
        COALESCE(SUM(fill_usd), 0) AS sold_usd,
        COALESCE(SUM(hidden_cost_usd), 0) AS slip_usd,
        COALESCE(SUM(est_savings_usd), 0) AS savings_usd,
        MAX(first_seen_at) AS latest_at
      FROM big_sells ${sellClause}
    `).get(...sellParams);

    const suggTotals = db.prepare(`
      SELECT COUNT(*) AS cnt,
        SUM(CASE WHEN risk_level = 'critical' THEN 1 ELSE 0 END) AS critical_cnt,
        COALESCE(SUM(position_usd), 0) AS pos_usd,
        COALESCE(SUM(est_savings_usd), 0) AS savings_usd,
        MAX(scanned_at) AS latest_at
      FROM exit_suggestions ${suggClause}
    `).get(...suggParams);

    const latestMs = Math.max(Number(sellTotals?.latest_at ?? 0), Number(suggTotals?.latest_at ?? 0));

    return {
      updatedAt: latestMs > 0 ? new Date(latestMs).toISOString() : null,
      heliusEnabled: Boolean(heliusApiKey(env) || heliusRpcUrl(env)),
      totals: {
        bigSellsCount: Number(sellTotals?.cnt ?? 0),
        totalBigSoldUsd: round(Number(sellTotals?.sold_usd ?? 0), 2),
        totalRealizedSlipUsd: round(Number(sellTotals?.slip_usd ?? 0), 2),
        totalAvoidableSlipUsd: round(Number(sellTotals?.savings_usd ?? 0), 2),
        suggestionsCount: Number(suggTotals?.cnt ?? 0),
        criticalCount: Number(suggTotals?.critical_cnt ?? 0),
        totalOverhangUsd: round(Number(suggTotals?.pos_usd ?? 0), 2),
        totalPotentialSavingsUsd: round(Number(suggTotals?.savings_usd ?? 0), 2),
      },
      suggestions: suggRows.map(r => ({
        wallet: r.wallet,
        mint: r.mint,
        symbol: r.symbol,
        tokenName: r.token_name,
        image: r.image,
        tokenAmount: r.token_amount,
        positionUsd: r.position_usd,
        safe24hUsd: r.safe_24h_usd,
        safeSingleOrderUsd: r.safe_single_order_usd,
        overhangRatio: r.overhang_ratio,
        recommendedSlices: r.recommended_slices,
        sliceUsd: r.slice_usd,
        bestHours: r.best_hours,
        estDumpSlipPct: r.est_dump_slip_pct,
        estDumpCostUsd: r.est_dump_cost_usd,
        estSplitCostUsd: r.est_split_cost_usd,
        estSavingsUsd: r.est_savings_usd,
        riskLevel: r.risk_level,
        verdict: r.verdict,
        scannedAt: new Date(r.scanned_at).toISOString(),
      })),
      bigSells: sellRows.map(r => ({
        tx: r.tx,
        mint: r.mint,
        wallet: r.wallet,
        symbol: r.symbol,
        tokenName: r.token_name,
        image: r.image,
        pool: r.pool,
        dex: r.dex,
        tradedAt: new Date(r.traded_at).toISOString(),
        fillUsd: r.fill_usd,
        fillPriceUsd: r.fill_price_usd,
        refPriceUsd: r.ref_price_usd,
        refSource: r.ref_source,
        slippagePct: r.slippage_pct,
        hiddenCostUsd: r.hidden_cost_usd,
        estLadderCostUsd: r.est_ladder_cost_usd,
        estSavingsUsd: r.est_savings_usd,
        source: r.source,
      })),
    };
  }

  function listCandidateWallets(limit = 16) {
    return db.prepare(`
      SELECT DISTINCT wallet FROM exit_suggestions
      ORDER BY position_usd DESC
      LIMIT ?
    `).all(limit).map(r => r.wallet);
  }

  function close() {
    db.close();
  }

  return { upsertBigSell, upsertSuggestion, read, listCandidateWallets, close };
}

/**
 * Proactive Whale Radar background service:
 * 1) Scans real top wallet holders via Helius RPC + Jupiter quotes -> exit_suggestions
 * 2) Scans recent SWAPs (Helius Enhanced API + pool trade feeds) -> big_sells with realized slippage & 4-slice savings
 */
export function startWhaleRadar({
  enabled = true,
  dbPath = defaultDbPath(),
  intervalMs = DEFAULT_INTERVAL_MS,
  initialDelayMs = INITIAL_DELAY_MS,
  loadHolders = getTopWalletHolders,
  loadWalletSwaps = getWalletSwapsHelius,
  loadQuote = getQuoteForTokenAmount,
  loadMeta = getTokenMetadataBatch,
  loadMarketSafe = getMarket,
  loadMinuteCloses = getMinuteCloses,
  loadPoolTrades = getPoolTrades,
  loadTrending = getTrendingSolanaTokens,
  loadDiscover = discoverLongTail,
  kols = null,
  env = process.env,
  now = Date.now,
} = {}) {
  const store = openWhaleRadarStore(dbPath);
  const kolProfiles = kols ?? (() => {
    try { return loadKolList(); } catch { return []; }
  })();

  let timer = null;
  let running = null;
  let closed = false;
  let solPriceCache = { usd: 0, at: 0 };
  const liveQuoteUnitCache = new Map();

  async function resolveSolPriceUsd() {
    const t = now();
    if (solPriceCache.usd > 0 && t - solPriceCache.at < 5 * 60_000) return solPriceCache.usd;
    try {
      const q = await loadQuote(WSOL_MINT, '1000000000'); // 1 SOL in lamports
      if (q?.outputUsdc > 1) {
        solPriceCache = { usd: q.outputUsdc, at: t };
        return q.outputUsdc;
      }
    } catch { /* fallback below */ }
    try {
      const meta = await loadMeta([WSOL_MINT]);
      const p = meta.get(WSOL_MINT)?.priceUsd;
      if (p > 0) {
        solPriceCache = { usd: p, at: t };
        return p;
      }
    } catch { /* ignore */ }
    return solPriceCache.usd || 150;
  }

  async function resolveMarkPrice(mint, decimals, metaPriceUsd = null) {
    if (metaPriceUsd > 0) return metaPriceUsd;
    const hit = liveQuoteUnitCache.get(mint);
    if (hit && now() - hit.at < 3 * 60_000) return hit.priceUsd;
    if (!Number.isInteger(decimals) || decimals < 0 || decimals > 12 || mint === USDC) return null;

    // Probe a tiny clean unit count on Jupiter to derive USD price without CoinGecko.
    for (const scale of [1, 100, 10_000, 1_000_000]) {
      const raw = BigInt(scale) * (10n ** BigInt(decimals));
      try {
        const q = await loadQuote(mint, raw.toString());
        if (q?.outputUsdc >= 0.5) {
          const unitPrice = q.outputUsdc / scale;
          liveQuoteUnitCache.set(mint, { priceUsd: unitPrice, at: now() });
          return unitPrice;
        }
      } catch {
        break;
      }
    }
    return null;
  }

  async function measureDumpVsSplit({ mint, decimals, tokenAmount, markPriceUsd, sliceUsd }) {
    if (!Number.isInteger(decimals) || !(tokenAmount > 0) || !(markPriceUsd > 0)) return null;
    const targetUsd = tokenAmount * markPriceUsd;
    // Cap raw Jupiter probe at $250K so ultra-large treasury bags still return a real convexity curve, then scale cost linearly.
    const probeUsd = Math.min(targetUsd, MAX_QUOTE_CHUNK_USD);
    const probeTokens = probeUsd / markPriceUsd;
    const dumpRaw = Math.max(1, Math.floor(probeTokens * 10 ** decimals));
    const sliceProbeUsd = Math.max(100, Math.min(sliceUsd, probeUsd / 2));
    const sliceTokens = sliceProbeUsd / markPriceUsd;
    const sliceRaw = Math.max(1, Math.floor(sliceTokens * 10 ** decimals));

    try {
      const [dumpQuote, sliceQuote] = await Promise.all([
        loadQuote(mint, String(dumpRaw)),
        loadQuote(mint, String(sliceRaw)),
      ]);
      const dumpSlipPct = Math.max(0, ((probeUsd - dumpQuote.outputUsdc) / probeUsd) * 100);
      const splitSlipPct = Math.max(0, ((sliceProbeUsd - sliceQuote.outputUsdc) / sliceProbeUsd) * 100);
      const scale = targetUsd / probeUsd;
      const dumpCost = Math.max(0, (probeUsd - dumpQuote.outputUsdc) * scale);
      const splitCost = Math.max(0, ((sliceProbeUsd - sliceQuote.outputUsdc) * (probeUsd / sliceProbeUsd)) * scale);
      const savingsUsd = Math.max(0, dumpCost - splitCost);
      return {
        dumpSlipPct: round(dumpSlipPct, 3),
        dumpCostUsd: round(dumpCost, 2),
        splitCostUsd: round(splitCost, 2),
        savingsUsd: round(savingsUsd, 2),
      };
    } catch {
      return null;
    }
  }

  async function gatherTargetMarkets() {
    const map = new Map();
    for (const m of MARKETS) {
      map.set(m.mint, { mint: m.mint, symbol: m.symbol, name: m.name, image: m.image ?? null, decimals: null, pools: [] });
    }
    try {
      const [trending, discover] = await Promise.allSettled([loadTrending(), loadDiscover()]);
      if (trending.status === 'fulfilled') {
        for (const t of trending.value ?? []) {
          if (t?.mint && !map.has(t.mint)) {
            map.set(t.mint, { mint: t.mint, symbol: t.symbol, name: t.name, image: t.image ?? null, decimals: null, pools: [] });
          }
        }
      }
      if (discover.status === 'fulfilled') {
        for (const t of discover.value?.tokens ?? []) {
          if (t?.mint && !map.has(t.mint)) {
            map.set(t.mint, { mint: t.mint, symbol: t.symbol, name: t.name, image: t.image ?? null, decimals: null, pools: t.pools ?? [] });
          }
        }
      }
    } catch { /* opportunistic only */ }
    return [...map.values()].slice(0, MAX_TOKENS_PER_CYCLE);
  }

  async function scanTokenHolders(targets, metaMap) {
    const discoveredPools = new Map();
    for (const t of targets) {
      if (closed) break;
      const meta = metaMap.get(t.mint) ?? null;
      let market = null;
      let cap = null;
      let hoursLabel = null;
      const poolAddrs = new Set((t.pools ?? []).map(p => p.address).filter(Boolean));
      try {
        market = await loadMarketSafe(t.mint);
        for (const p of market?.pools ?? []) if (p?.address) poolAddrs.add(p.address);
        cap = capacityOf(market, 50_000);
        hoursLabel = bestHoursLabel(market);
      } catch { /* resilient when CoinGecko public is rate limited */ }

      if (poolAddrs.size) discoveredPools.set(t.mint, [...poolAddrs]);

      let holders = [];
      try {
        holders = await loadHolders(t.mint, { excludeAddresses: [...poolAddrs] });
      } catch {
        continue;
      }
      if (!holders.length) continue;

      const decimals = meta?.decimals ?? holders[0]?.decimals ?? null;
      const markPriceUsd = await resolveMarkPrice(t.mint, decimals, market?.priceUsd ?? meta?.priceUsd);
      if (!(markPriceUsd > 0)) continue;

      let added = 0;
      for (const h of holders) {
        if (closed || added >= HOLDERS_PER_TOKEN) break;
        const posUsd = h.uiAmount * markPriceUsd;
        if (posUsd < MIN_SUGGESTION_USD || posUsd > MAX_SUGGESTION_USD) continue;

        const safe24hUsd = cap?.p10Usd ?? null;
        const safeSingle = recommendedSliceUsd(posUsd, cap ?? { hourlyP10Usd: Math.min(2500, posUsd * 0.25) });
        const slices = Math.min(24, Math.max(2, Math.ceil(posUsd / Math.max(500, safeSingle))));
        const sliceUsd = posUsd / slices;
        const overhangRatio = safe24hUsd && safe24hUsd > 0 ? round(posUsd / safe24hUsd, 2) : null;

        const impact = await measureDumpVsSplit({
          mint: t.mint,
          decimals: h.decimals ?? decimals,
          tokenAmount: h.uiAmount,
          markPriceUsd,
          sliceUsd,
        });

        const dumpSlip = impact?.dumpSlipPct ?? null;
        const riskLevel = (overhangRatio !== null && overhangRatio >= 2) || (dumpSlip !== null && dumpSlip >= 3) || posUsd >= 250_000
          ? 'critical'
          : (overhangRatio !== null && overhangRatio >= 0.8) || (dumpSlip !== null && dumpSlip >= 1) || posUsd >= 50_000
            ? 'high'
            : 'moderate';

        store.upsertSuggestion({
          wallet: h.wallet,
          mint: t.mint,
          symbol: market?.symbol ?? meta?.symbol ?? t.symbol ?? null,
          tokenName: market?.name ?? meta?.name ?? t.name ?? null,
          image: market?.image ?? meta?.image ?? t.image ?? null,
          tokenAmount: h.uiAmount,
          positionUsd: posUsd,
          safe24hUsd,
          safeSingleOrderUsd: safeSingle,
          overhangRatio,
          recommendedSlices: slices,
          sliceUsd,
          bestHours: hoursLabel ?? '14–17 UTC',
          estDumpSlipPct: impact?.dumpSlipPct ?? null,
          estDumpCostUsd: impact?.dumpCostUsd ?? null,
          estSplitCostUsd: impact?.splitCostUsd ?? null,
          estSavingsUsd: impact?.savingsUsd ?? null,
          riskLevel,
          verdict: slices > 1 ? 'split' : 'fits',
          scannedAt: now(),
        }, now());
        added++;
      }
      await delay(150);
    }
    return discoveredPools;
  }

  async function scoreAndStoreSell(sell, { solPriceUsd, metaMap, knownPool = null, source = 'helius' }) {
    if (!sell?.tx || !sell?.mint || !(sell.fillUsd >= MIN_BIG_SELL_USD)) return false;
    const meta = metaMap.get(sell.mint) ?? null;
    const tradedMs = Date.parse(sell.tradedAt);
    const minute = Math.floor(tradedMs / 60_000) * 60;

    let refPriceUsd = null;
    let refSource = null;

    if (knownPool) {
      try {
        const closes = await loadMinuteCloses(knownPool, sell.mint, tradedMs);
        for (let back = 1; back <= 15 && !(refPriceUsd > 0); back++) {
          refPriceUsd = closes.get(minute - back * 60) ?? null;
        }
        if (refPriceUsd > 0) refSource = 'pool-prior-minute-close';
      } catch { /* fall through */ }
    }

    // For very recent swaps (< 45 min), compare fill price vs live Jupiter/CoinGecko mark when pool closes are unavailable.
    if (!(refPriceUsd > 0) && Math.abs(now() - tradedMs) < 45 * 60_000) {
      const decimals = sell.decimals ?? meta?.decimals ?? null;
      const liveMark = await resolveMarkPrice(sell.mint, decimals, meta?.priceUsd);
      if (liveMark > 0) {
        refPriceUsd = liveMark;
        refSource = meta?.priceUsd > 0 ? 'coingecko-live-mark' : 'jupiter-live-mark';
      }
    }

    let slippagePct = null;
    let hiddenCostUsd = null;
    if (refPriceUsd > 0 && sell.fillPriceUsd > 0) {
      const rawPct = ((refPriceUsd - sell.fillPriceUsd) / refPriceUsd) * 100;
      // Ignore noisy reference mismatches (> 50%) caused by stale mark drift on older swaps.
      if (rawPct >= 0 && rawPct <= 50) {
        slippagePct = round(rawPct, 3);
        hiddenCostUsd = round((rawPct / 100) * sell.fillUsd, 2);
      }
    }

    // Measure 4-slice Jupiter quote savings on the sold amount when decimals are known.
    let estLadderCostUsd = null;
    let estSavingsUsd = null;
    const decimals = sell.decimals ?? meta?.decimals ?? null;
    if (Number.isInteger(decimals) && sell.amountSold > 0) {
      const mark = refPriceUsd ?? sell.fillPriceUsd;
      const cmp = await measureDumpVsSplit({
        mint: sell.mint,
        decimals,
        tokenAmount: sell.amountSold,
        markPriceUsd: mark,
        sliceUsd: Math.max(250, sell.fillUsd / 4),
      });
      if (cmp) {
        estLadderCostUsd = cmp.splitCostUsd;
        estSavingsUsd = cmp.savingsUsd;
      }
    }

    void solPriceUsd;
    return store.upsertBigSell({
      tx: sell.tx,
      mint: sell.mint,
      wallet: sell.wallet ?? null,
      symbol: meta?.symbol ?? null,
      tokenName: meta?.name ?? null,
      image: meta?.image ?? null,
      pool: knownPool ?? sell.pool ?? null,
      dex: sell.dex ?? null,
      tradedAt: sell.tradedAt,
      fillUsd: sell.fillUsd,
      fillPriceUsd: sell.fillPriceUsd,
      refPriceUsd,
      refSource,
      slippagePct,
      hiddenCostUsd,
      estLadderCostUsd,
      estSavingsUsd,
      source,
    }, now());
  }

  async function scanBigSells(discoveredPools, targets, metaMap) {
    const solPriceUsd = await resolveSolPriceUsd();
    const apiKey = heliusApiKey(env);

    // 1) Scan recent Helius SWAPs across curated active KOL wallets + newly discovered top holders.
    if (apiKey) {
      const wallets = [...new Set([
        ...kolProfiles.slice(0, 12).map(k => k.wallet),
        ...store.listCandidateWallets(10),
      ])];
      for (const wallet of wallets) {
        if (closed) break;
        try {
          const txs = await loadWalletSwaps(wallet, { apiKey, limit: 40 });
          const parsed = [];
          for (const tx of txs) {
            const sell = parseHeliusSellFromTx(tx, { wallet, solPriceUsd });
            if (sell && sell.fillUsd >= MIN_BIG_SELL_USD) parsed.push(sell);
          }
          if (parsed.length) {
            const extraMeta = await loadMeta(parsed.map(s => s.mint)).catch(() => new Map());
            for (const [k, v] of extraMeta.entries()) if (!metaMap.has(k)) metaMap.set(k, v);
          }
          for (const sell of parsed.slice(0, 8)) {
            const knownPool = discoveredPools.get(sell.mint)?.[0] ?? null;
            await scoreAndStoreSell(sell, { solPriceUsd, metaMap, knownPool, source: 'helius-swap' });
          }
        } catch { /* skip single wallet rate-limit/error */ }
        await delay(120);
      }

      // 2) Sweep recent SWAPs touching our tracked target token mints directly via Helius.
      for (const t of targets.slice(0, 6)) {
        if (closed) break;
        try {
          const txs = await loadWalletSwaps(t.mint, { apiKey, limit: 40 });
          for (const tx of txs) {
            const sell = parseHeliusSellFromTx(tx, { solPriceUsd });
            if (!sell || sell.mint !== t.mint || sell.fillUsd < MIN_BIG_SELL_USD) continue;
            const knownPool = discoveredPools.get(sell.mint)?.[0] ?? null;
            await scoreAndStoreSell(sell, { solPriceUsd, metaMap, knownPool, source: 'helius-mint' });
          }
        } catch { /* skip rate-limit/error */ }
        await delay(120);
      }
    }

    // 3) Sweep recent pool trades when CoinGecko/GeckoTerminal pool feeds allow it.
    for (const [mint, pools] of discoveredPools.entries()) {
      if (closed || !pools.length) break;
      try {
        const rawTrades = await loadPoolTrades(pools[0]);
        const bigTrades = rawTrades
          .filter(t => t?.kind === 'sell' && Number(t?.volume_in_usd) >= MIN_BIG_SELL_USD && t?.tx_hash)
          .slice(0, 5);
        for (const t of bigTrades) {
          const amountSold = Number(t.from_token_amount ?? 0);
          const fillUsd = Number(t.volume_in_usd);
          const fillPriceUsd = Number(t.price_from_in_usd) || (amountSold > 0 ? fillUsd / amountSold : null);
          await scoreAndStoreSell({
            tx: t.tx_hash,
            mint,
            wallet: t.tx_from_address ?? null,
            pool: pools[0],
            dex: null,
            tradedAt: t.block_timestamp,
            amountSold,
            fillUsd,
            fillPriceUsd,
          }, { solPriceUsd, metaMap, knownPool: pools[0], source: 'pool-trades' });
        }
      } catch { /* ignore 429 on public pool feeds */ }
      await delay(150);
    }
  }

  async function ingestWebhook(events) {
    const list = Array.isArray(events) ? events : [events];
    const solPriceUsd = await resolveSolPriceUsd();
    const parsed = [];
    for (const tx of list) {
      const sell = parseHeliusSellFromTx(tx, { solPriceUsd });
      if (sell && sell.fillUsd >= MIN_BIG_SELL_USD) parsed.push(sell);
    }
    if (!parsed.length) return { accepted: 0 };
    const metaMap = await loadMeta(parsed.map(s => s.mint)).catch(() => new Map());
    let accepted = 0;
    for (const sell of parsed) {
      const stored = await scoreAndStoreSell(sell, { solPriceUsd, metaMap, source: 'helius-webhook' });
      if (stored) accepted++;
    }
    return { accepted };
  }

  async function scanOnce() {
    if (closed) return;
    if (running) return running;
    running = (async () => {
      try {
        const targets = await gatherTargetMarkets();
        const metaMap = await loadMeta(targets.map(t => t.mint)).catch(() => new Map());
        const discoveredPools = await scanTokenHolders(targets, metaMap);
        await scanBigSells(discoveredPools, targets, metaMap);
      } finally {
        running = null;
      }
    })();
    return running;
  }

  if (enabled) {
    timer = setTimeout(() => {
      scanOnce().catch(err => console.error('Whale radar scan failed:', err?.message ?? err));
      timer = setInterval(() => {
        scanOnce().catch(err => console.error('Whale radar scan failed:', err?.message ?? err));
      }, intervalMs);
      timer.unref?.();
    }, initialDelayMs);
    timer.unref?.();
  }

  return {
    read: opts => store.read({ ...opts, env }),
    ingestWebhook,
    scanOnce,
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      store.close();
    },
  };
}
