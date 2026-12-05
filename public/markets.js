export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const MARKETS = [
  {
    symbol: 'JUP',
    name: 'Jupiter',
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    image: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489',
  },
  {
    symbol: 'WIF',
    name: 'dogwifhat',
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    image: 'https://coin-images.coingecko.com/coins/images/33566/large/dogwifhat.jpg?1702499428',
  },
  {
    symbol: 'JitoSOL',
    name: 'Jito Staked SOL',
    mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn',
    image: 'https://coin-images.coingecko.com/coins/images/28046/large/JitoSOL_Token_Logo_Green.png?1779807693',
  },
];
export const FEATURED_MARKETS = [
  ...MARKETS,
  {
    symbol: 'BONK',
    name: 'Bonk',
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    image: 'https://coin-images.coingecko.com/coins/images/28600/large/bonk.jpg?1696527587',
  },
  {
    symbol: 'RAY',
    name: 'Raydium',
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    image: 'https://coin-images.coingecko.com/coins/images/13928/large/PSigc4ie_400x400.jpg?1696513668',
  },
  {
    symbol: 'PENGU',
    name: 'Pudgy Penguins',
    mint: '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv',
    image: 'https://coin-images.coingecko.com/coins/images/52622/large/PUDGY_PENGUINS_PENGU_PFP.png?1733809110',
  },
  {
    symbol: 'WBTC',
    name: 'Wrapped BTC',
    mint: '3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh',
    image: 'https://coin-images.coingecko.com/coins/images/23004/large/WBTC_wh_small.png?1696522299',
  },
  {
    symbol: 'WETH',
    name: 'Wrapped ETH',
    mint: '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    image: 'https://coin-images.coingecko.com/coins/images/22990/large/ETH_wh_small.png?1696522286',
  },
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
