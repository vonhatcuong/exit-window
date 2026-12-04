import { count, money, percent, points, shortAddress, stampUtc } from './format.js';

/**
 * Pure view model for `GET /api/execution-report` (docs/api-contract-v2.md §3). DOM-free so the
 * tests can import it. Every section degrades to `{ ok: false, reason }` on null or malformed input.
 */

const finite = value => typeof value === 'number' && Number.isFinite(value);
export const WALLET_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function slippageTone(pct) {
  if (!finite(pct)) return '';
  if (pct >= 5) return 'block';
  if (pct >= 1) return 'warn';
  return 'good';
}

export function executionReportView(report) {
  if (!report || typeof report !== 'object') return null;
  const reasons = report.reasons ?? {};
  const trades = Array.isArray(report.trades) ? report.trades.filter(item => item && typeof item === 'object') : null;
  const totals = report.totals && typeof report.totals === 'object' ? report.totals : null;
  const worstTx = totals?.worst?.tx ?? null;
  const window = report.window && typeof report.window === 'object' ? report.window : null;
  const coverage = report.coverage && typeof report.coverage === 'object' ? report.coverage : null;
  const sells = finite(totals?.sells) ? totals.sells : trades ? trades.length : 0;
  const soldUsd = finite(totals?.soldUsd) ? totals.soldUsd : null;
  const hiddenCostUsd = finite(totals?.hiddenCostUsd) ? totals.hiddenCostUsd : null;
  const hiddenCostPct = finite(totals?.hiddenCostPct) ? totals.hiddenCostPct : soldUsd && hiddenCostUsd !== null ? hiddenCostUsd / soldUsd * 100 : null;
  const days = finite(window?.days) ? window.days : null;
  const byToken = (Array.isArray(report.byToken) ? report.byToken : []).filter(item => item && finite(item.soldUsd));
  const maxTokenCost = Math.max(...byToken.map(item => finite(item.hiddenCostUsd) ? item.hiddenCostUsd : 0), 0);
  const comparison = Array.isArray(report.ladderComparison) ? report.ladderComparison.filter(item => item && typeof item === 'object') : null;
  return {
    wallet: typeof report.wallet === 'string' ? report.wallet : null,
    walletShort: shortAddress(report.wallet),
    mint: report.mint ?? null,
    asOf: report.asOf ?? null,
    provider: report.provider ?? null,
    attribution: report.attribution && typeof report.attribution.url === 'string' ? report.attribution : { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' },
    window: { days, from: window?.from ?? null, to: window?.to ?? null, label: window?.from && window?.to ? `${stampUtc(window.from)} – ${stampUtc(window.to)}` : days !== null ? `last ${days} days` : 'window unknown' },
    coverage: coverage ? {
      complete: coverage.complete === true, tradesFetched: finite(coverage.tradesFetched) ? coverage.tradesFetched : null,
      sellsScored: finite(coverage.sellsScored) ? coverage.sellsScored : null, note: coverage.note ?? null,
      text: `${finite(coverage.sellsScored) ? count(coverage.sellsScored) : '—'} sells scored from ${finite(coverage.tradesFetched) ? count(coverage.tradesFetched) : '—'} trades${coverage.complete === true ? '' : ' · partial'}`,
    } : null,
    empty: Boolean(trades) && trades.length === 0,
    totals: {
      sells, soldUsd, hiddenCostUsd, hiddenCostPct,
      tone: hiddenCostPct === null ? 'idle' : hiddenCostPct >= 1 ? 'warn' : 'good',
      worst: totals?.worst && finite(totals.worst.slippagePct) ? { tx: worstTx, slippagePct: totals.worst.slippagePct, hiddenCostUsd: finite(totals.worst.hiddenCostUsd) ? totals.worst.hiddenCostUsd : null } : null,
      sentence: sells === 0 ? `No sells found for this wallet in the ${days !== null ? `last ${days} days` : 'window'}.`
        : `Across ${count(sells)} sell${sells === 1 ? '' : 's'} worth ${money(soldUsd)} in the ${days !== null ? `last ${days} days` : 'window'}, fills landed ${money(hiddenCostUsd)} (${points(hiddenCostPct)}) below the minute reference price of the pool they filled in.`,
    },
    trades: trades ? {
      ok: true,
      rows: trades.map(item => ({
        at: item.at ?? null, tx: item.tx ?? null, pool: item.pool ?? null, dex: item.dex ?? null,
        symbol: item.token?.symbol ?? shortAddress(item.token?.mint), mint: item.token?.mint ?? null,
        tokenAmount: finite(item.tokenAmount) ? item.tokenAmount : null,
        fillUsd: finite(item.fillUsd) ? item.fillUsd : null,
        fillPriceUsd: finite(item.fillPriceUsd) ? item.fillPriceUsd : null,
        refPriceUsd: finite(item.refPriceUsd) ? item.refPriceUsd : null,
        refSource: item.refSource ?? null,
        slippagePct: finite(item.slippagePct) ? item.slippagePct : null,
        hiddenCostUsd: finite(item.hiddenCostUsd) ? item.hiddenCostUsd : null,
        anomalous: item.anomalous === true,
        tone: slippageTone(item.slippagePct),
        worst: Boolean(worstTx) && item.tx === worstTx,
        explorerUrl: item.tx ? `https://solscan.io/tx/${item.tx}` : null,
      })),
    } : { ok: false, reason: typeof reasons.trades === 'string' ? reasons.trades : null },
    byToken: byToken.map(item => ({
      mint: item.mint ?? null, symbol: item.symbol ?? shortAddress(item.mint), sells: finite(item.sells) ? item.sells : null,
      soldUsd: item.soldUsd, hiddenCostUsd: finite(item.hiddenCostUsd) ? item.hiddenCostUsd : null,
      hiddenCostPct: finite(item.hiddenCostPct) ? item.hiddenCostPct : null,
      share: maxTokenCost > 0 && finite(item.hiddenCostUsd) ? item.hiddenCostUsd / maxTokenCost : 0,
      tone: slippageTone(item.hiddenCostPct),
    })).sort((a, b) => (b.hiddenCostUsd ?? 0) - (a.hiddenCostUsd ?? 0)),
    comparison: comparison ? {
      ok: true,
      items: comparison.map(item => {
        const actual = finite(item.actualCostUsd) ? item.actualCostUsd : null;
        const ladder = finite(item.ladderCostUsd) ? item.ladderCostUsd : null;
        const scale = Math.max(actual ?? 0, ladder ?? 0, 1e-9);
        const saved = actual !== null && ladder !== null ? actual - ladder : null;
        return {
          mint: item.mint ?? null, symbol: item.symbol ?? shortAddress(item.mint), soldUsd: finite(item.soldUsd) ? item.soldUsd : null,
          actualCostUsd: actual, ladderCostUsd: ladder, actualShare: actual === null ? 0 : actual / scale, ladderShare: ladder === null ? 0 : ladder / scale,
          savedUsd: saved, savedShare: saved !== null && actual ? saved / actual : null,
          savedText: saved === null ? 'No quote' : saved > 0 ? `${money(saved)} less (${percent(saved / actual)})` : saved < 0 ? `${money(-saved)} more` : 'Same cost',
          note: typeof item.note === 'string' ? item.note : '',
        };
      }),
      totalSavedUsd: comparison.reduce((sum, item) => finite(item.actualCostUsd) && finite(item.ladderCostUsd) ? sum + item.actualCostUsd - item.ladderCostUsd : sum, 0),
    } : { ok: false, reason: typeof reasons.ladderComparison === 'string' ? reasons.ladderComparison : null },
  };
}

/** Reads the wallet address from `?wallet=` or a Supabase web3 session, in that order. */
export function walletFromSources({ search = '', session = null } = {}) {
  const fromQuery = new URLSearchParams(search).get('wallet')?.trim() ?? '';
  if (WALLET_PATTERN.test(fromQuery)) return { address: fromQuery, source: 'query' };
  const user = session?.user;
  const address = user?.user_metadata?.address ?? user?.identities?.find(identity => identity.provider === 'web3')?.identity_data?.address;
  if (typeof address === 'string' && WALLET_PATTERN.test(address)) return { address, source: 'session' };
  return { address: '', source: null };
}
