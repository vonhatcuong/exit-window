import { MIN_POSITION_USD, SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import { attributionFor, getMinuteCloses, getQuote, getTokenSymbols, getWalletTrades, providerLabel, PublicError } from './data.js';

const DAY_MS = 24 * 3600_000;
const MAX_TRADES = 200;
const MAX_CANDLE_REQUESTS = 40;
const MAX_LADDER_TOKENS = 5;
const LADDER_SLICES = 4;
const ARRIVAL_LOOKBACK_MINUTES = 15;
const STABLES = new Set([USDC, 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const round = (value, places = 6) => Number.isFinite(value) ? Number(value.toFixed(places)) : null;
const finite = value => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

export function checkWallet(address) {
  if (!SOLANA_MINT_PATTERN.test(address ?? '')) throw new PublicError('Enter a Solana wallet address (base58, 32–44 characters).', 400);
  return address;
}

export function checkDays(value) {
  if (value === undefined || value === null || value === '') return 30;
  const days = Number(value);
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new PublicError('Enter a window between 1 and 90 days.', 400);
  return days;
}

function sellOf(trade) {
  const at = Date.parse(trade?.block_timestamp);
  const fillUsd = finite(trade?.volume_in_usd);
  const fillPriceUsd = finite(trade?.price_from_in_usd);
  if (trade?.kind !== 'sell' || !Number.isFinite(at) || fillUsd === null || !(fillPriceUsd > 0)) return null;
  if (!SOLANA_MINT_PATTERN.test(trade.from_token_address ?? '') || STABLES.has(trade.from_token_address)) return null;
  return {
    at: new Date(at).toISOString(), tx: trade.tx_hash ?? null, pool: trade.pool_address ?? null, dex: trade.pool_dex ?? null,
    token: { mint: trade.from_token_address, symbol: null },
    tokenAmount: finite(trade.from_token_amount), fillUsd, fillPriceUsd,
    refPriceUsd: null, refSource: null, slippagePct: null, hiddenCostUsd: null, anomalous: trade.is_anomalous === true,
  };
}

async function scoreAgainstMinuteClose(sells, loadMinuteCloses) {
  let requests = 0;
  const chunks = new Set();
  let unscored = 0;
  for (const sell of sells) {
    const atMs = Date.parse(sell.at);
    const chunk = `${sell.pool}:${Math.floor(atMs / 60_000_000)}`;
    if (!sell.pool || (!chunks.has(chunk) && requests >= MAX_CANDLE_REQUESTS)) {
      unscored++;
      continue;
    }
    if (!chunks.has(chunk)) {
      chunks.add(chunk);
      requests++;
    }
    try {
      const closes = await loadMinuteCloses(sell.pool, sell.token.mint, atMs);
      const minute = Math.floor(atMs / 60_000) * 60;
      // Arrival price: the close of the latest minute before the sell's own minute, so a large sell cannot set its own reference.
      let ref = null;
      for (let back = 1; back <= ARRIVAL_LOOKBACK_MINUTES && !(ref > 0); back++) ref = closes.get(minute - back * 60);
      sell.refSource = ref > 0 ? 'pool-prior-minute-close' : 'pool-minute-close';
      if (!(ref > 0)) ref = closes.get(minute);
      if (!(ref > 0)) {
        sell.refSource = null;
        unscored++;
        continue;
      }
      sell.refPriceUsd = ref;
      sell.slippagePct = round((ref - sell.fillPriceUsd) / ref * 100, 4);
      sell.hiddenCostUsd = round(Math.max(0, sell.slippagePct / 100 * sell.fillUsd));
    } catch {
      unscored++;
    }
  }
  return { unscored, requests };
}

function groupByToken(sells) {
  const groups = new Map();
  for (const sell of sells) {
    const group = groups.get(sell.token.mint) ?? { mint: sell.token.mint, symbol: sell.token.symbol, sells: 0, soldUsd: 0, scoredUsd: 0, hiddenCostUsd: 0 };
    group.sells++;
    group.soldUsd += sell.fillUsd;
    if (sell.hiddenCostUsd !== null) {
      group.scoredUsd += sell.fillUsd;
      group.hiddenCostUsd += sell.hiddenCostUsd;
    }
    groups.set(sell.token.mint, group);
  }
  return [...groups.values()].sort((a, b) => b.soldUsd - a.soldUsd).map(({ scoredUsd, ...group }) => ({
    ...group, soldUsd: round(group.soldUsd), hiddenCostUsd: round(group.hiddenCostUsd),
    hiddenCostPct: scoredUsd > 0 ? round(group.hiddenCostUsd / scoredUsd * 100, 4) : null,
  }));
}

async function ladderComparisonOf(byToken, loadQuote) {
  const eligible = byToken.filter(group => group.sells >= 3).slice(0, MAX_LADDER_TOKENS);
  const rows = [];
  for (const group of eligible) {
    const sliceUsd = Math.round(group.soldUsd / LADDER_SLICES * 100) / 100;
    const row = { mint: group.mint, symbol: group.symbol, soldUsd: group.soldUsd, actualCostUsd: group.hiddenCostUsd, ladderCostUsd: null, note: null };
    if (sliceUsd < MIN_POSITION_USD) {
      row.note = `Sold total is below the $${MIN_POSITION_USD * LADDER_SLICES} needed to quote a ${LADDER_SLICES}-slice ladder.`;
    } else {
      try {
        const quote = await loadQuote(group.mint, sliceUsd);
        row.ladderCostUsd = round(Math.max(0, (sliceUsd - quote.outputUsdc) * LADDER_SLICES), 2);
        row.note = `Ladder of ${LADDER_SLICES} slices at today's Jupiter quotes.`;
      } catch (error) {
        row.note = error instanceof PublicError ? error.message : 'Jupiter quote unavailable.';
      }
    }
    rows.push(row);
  }
  return rows;
}

export async function buildExecutionReport(wallet, { mint = null, days = 30, now = Date.now() } = {}, {
  loadWalletTrades = getWalletTrades, loadMinuteCloses = getMinuteCloses, loadSymbols = getTokenSymbols, loadQuote = getQuote,
} = {}) {
  checkWallet(wallet);
  if (mint !== null && !SOLANA_MINT_PATTERN.test(mint)) throw new PublicError('Enter a Solana token mint to filter by.', 400);
  const from = now - days * DAY_MS;
  const window = { days, from: new Date(from).toISOString(), to: new Date(now).toISOString() };
  const reasons = { trades: null, ladderComparison: null };
  const base = { asOf: new Date(now).toISOString(), provider: providerLabel(), attribution: attributionFor(), wallet, mint, window };
  const raw = await loadWalletTrades(wallet, { mint, perPage: MAX_TRADES });
  const oldest = Math.min(...raw.map(trade => Date.parse(trade?.block_timestamp)).filter(Number.isFinite));
  const sells = raw.map(sellOf).filter(sell => sell && Date.parse(sell.at) >= from && Date.parse(sell.at) <= now)
    .sort((a, b) => b.at.localeCompare(a.at)).slice(0, MAX_TRADES);
  const complete = raw.length < MAX_TRADES || oldest <= from;
  const { unscored } = await scoreAgainstMinuteClose(sells, loadMinuteCloses);
  const symbols = await loadSymbols([...new Set(sells.map(sell => sell.token.mint))]);
  for (const sell of sells) sell.token.symbol = symbols.get(sell.token.mint)?.symbol ?? null;
  const scored = sells.filter(sell => sell.hiddenCostUsd !== null);
  const soldUsd = sells.reduce((sum, sell) => sum + sell.fillUsd, 0);
  const scoredUsd = scored.reduce((sum, sell) => sum + sell.fillUsd, 0);
  const hiddenCostUsd = scored.reduce((sum, sell) => sum + sell.hiddenCostUsd, 0);
  const worst = scored.reduce((top, sell) => top === null || sell.hiddenCostUsd > top.hiddenCostUsd ? sell : top, null);
  const byToken = groupByToken(sells);
  const notes = [];
  if (!complete) notes.push(`Only the latest ${MAX_TRADES} trades were read, so older sells inside the window are not included.`);
  if (unscored) notes.push(`${unscored} sell${unscored === 1 ? '' : 's'} had no minute candle or exceeded the ${MAX_CANDLE_REQUESTS}-pool candle budget and are unscored.`);
  if (!sells.length) reasons.trades = 'No sells by this wallet were found in the window.';
  let ladderComparison = [];
  if (byToken.some(group => group.sells >= 3)) ladderComparison = await ladderComparisonOf(byToken, loadQuote);
  else reasons.ladderComparison = 'The ladder comparison needs a token with at least three sells in the window.';
  return {
    ...base,
    coverage: { tradesFetched: raw.length, sellsScored: scored.length, complete: complete && !unscored, note: notes.length ? notes.join(' ') : null },
    trades: sells,
    totals: {
      sells: sells.length, soldUsd: round(soldUsd), hiddenCostUsd: round(hiddenCostUsd),
      hiddenCostPct: scoredUsd > 0 ? round(hiddenCostUsd / scoredUsd * 100, 4) : null,
      worst: worst ? { tx: worst.tx, slippagePct: worst.slippagePct, hiddenCostUsd: worst.hiddenCostUsd } : null,
    },
    byToken,
    ladderComparison,
    reasons,
  };
}
