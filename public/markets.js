export const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const MARKETS = [
  { symbol: 'JUP', name: 'Jupiter', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN' },
  { symbol: 'WIF', name: 'dogwifhat', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm' },
  { symbol: 'JitoSOL', name: 'Jito Staked SOL', mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn' },
];
export const HORIZONS = [1, 6, 24, 72];
export const HISTORY_HOURS = 28 * 24;
export const HOUR = 3600;
export const MIN_POSITION_USD = 100;
export const MAX_POSITION_USD = 10_000_000;
export const SOLANA_MINT_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function marketPath(mint) {
  return `/markets/${mint}`;
}

export function marketMint(pathname) {
  const mint = pathname.match(/^\/markets\/([1-9A-HJ-NP-Za-km-z]{32,44})\/?$/)?.[1] ?? null;
  return mint === USDC ? null : mint;
}
