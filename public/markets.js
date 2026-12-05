export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const MARKETS = [
  { symbol: 'JUP', name: 'Jupiter', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { symbol: 'WIF', name: 'dogwifhat', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { symbol: 'JitoSOL', name: 'Jito Staked SOL', mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn' },
];
export const FEATURED_MARKETS = [
  ...MARKETS,
  { symbol: 'BONK', name: 'Bonk', mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263' },
  { symbol: 'RAY', name: 'Raydium', mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R' },
  { symbol: 'PENGU', name: 'Pudgy Penguins', mint: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv' },
  { symbol: 'WBTC', name: 'Wrapped BTC', mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh' },
  { symbol: 'WETH', name: 'Wrapped ETH', mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs' },
];
export const HORIZONS = [1, 6, 24, 72];
export const HISTORY_HOURS = 28 * 24;
export const HOUR = 3600;
export const MIN_POSITION_USD = 100;
export const MAX_POSITION_USD = 10_000_000;
export const SOLANA_MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

/** One page per feature of a market; the first is the default view. */
export const FEATURES = ['overview', 'capacity', 'timing', 'impact', 'flow', 'execute', 'replay', 'watch'];

export function marketPath(mint, feature = FEATURES[0]) {
  return `/app/markets/${mint}${feature === FEATURES[0] ? '' : `/${feature}`}`;
}

/** `{ mint, feature }` for an app market URL, or null. */
export function marketRoute(pathname) {
  const match = pathname.match(/^\/app\/markets\/([1-9A-HJ-NP-Za-km-z]{32,44})(?:\/([a-z]+))?\/?$/);
  if (!match || match[1] === USDC) return null;
  const feature = match[2] ?? FEATURES[0];
  return FEATURES.includes(feature) && match[2] !== FEATURES[0] ? { mint: match[1], feature } : null;
}

export function marketMint(pathname) {
  return marketRoute(pathname)?.mint ?? null;
}

/** Where a pre-accounts link now lives: `/markets/:mint` and `/wallet` moved under `/app`. */
export function movedPath(pathname) {
  const mint = pathname.match(/^\/markets\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/)?.[1];
  if (mint) return marketPath(mint);
  return pathname === '/wallet' || pathname === '/wallet/' ? '/app/wallet' : null;
}
