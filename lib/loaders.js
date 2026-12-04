import { getInsights } from './insights.js';
import { getQuoteLadder, quoteSampler } from './ladder.js';

// The loaders every entry point takes, built on one history-data instance so they all read through the store.
export function createLoaders(data, { insights = getInsights } = {}) {
  const loadMarket = data.getMarket;
  const loadTrades = data.getPoolTrades;
  const quote = quoteSampler(data.getQuote);
  return {
    loadMarket, loadTrades,
    loadQuote: data.getQuote,
    loadTokenQuote: data.getQuoteForTokenAmount,
    loadLadder: (mint, positionUsd, options = {}) => getQuoteLadder(mint, positionUsd, { ...options, quote }),
    loadInsights: mint => insights(mint, {
      loadMarket, loadTrades, loadTradesRange: data.getPoolTradesRange, loadTokenInfo: data.getTokenInfo,
      loadTopHolders: data.getTopHolders, loadTopTraders: data.getTopTraders, loadHoldersChart: data.getHoldersChart,
    }),
  };
}
