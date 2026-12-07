import { FEATURED_MARKETS, SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import { getTokenMetadataBatch, PublicError } from './data.js';
import { heliusRpcUrl } from './helius.js';

export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';

const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const DEFAULT_SOLANA_RPC = 'https://api.mainnet-beta.solana.com';
const HOLDINGS_CACHE_TTL_MS = 90_000;
const MAX_METADATA_MINTS = 60;
const MAX_HOLDINGS_RETURNED = 20;
const ASCII_SYMBOL = /^[\x20-\x7E]{1,20}$/;

const holdingsCache = new Map();
const PRIORITY_MINTS = new Set([USDC, WSOL_MINT, USDT_MINT, ...FEATURED_MARKETS.map(m => m.mint)]);

const roundUsd = value => Math.round(value * 100) / 100;

async function solanaRpcCall(rpcUrl, method, params) {
  let response;
  try {
    response = await fetch(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new PublicError('Solana RPC could not be reached right now.', 502);
  }
  if (response.status === 429) {
    throw new PublicError('Solana RPC is rate limited right now. Try again in a minute.', 429);
  }
  if (!response.ok) {
    throw new PublicError(`Solana RPC returned an error (${response.status}).`, 502);
  }
  const payload = await response.json().catch(() => null);
  if (!payload || payload.error) {
    throw new PublicError(payload?.error?.message || 'Solana RPC returned an invalid response.', 502);
  }
  return payload.result;
}

function collectTokenAccounts(result, aggregated) {
  for (const item of result?.value ?? []) {
    const info = item?.account?.data?.parsed?.info;
    const mint = info?.mint;
    const tokenAmount = info?.tokenAmount;
    if (!mint || !SOLANA_MINT_PATTERN.test(mint) || !tokenAmount) continue;
    const amount = Number(tokenAmount.uiAmount);
    const decimals = Number.isInteger(tokenAmount.decimals) ? tokenAmount.decimals : 0;
    if (!Number.isFinite(amount) || amount <= 0) continue;
    // Skip zero-decimal singletons (likely NFTs / receipt tokens)
    if (decimals === 0 && amount <= 1) continue;
    const prev = aggregated.get(mint);
    if (prev) {
      prev.amount += amount;
      prev.decimals = Math.max(prev.decimals, decimals);
    } else {
      aggregated.set(mint, { mint, amount, decimals });
    }
  }
}

async function computeWalletHoldings(wallet, { rpcUrl, loadRpc, loadMetadata, now }) {
  const [balanceRes, splRes, token22Res] = await Promise.allSettled([
    loadRpc(rpcUrl, 'getBalance', [wallet, { commitment: 'confirmed' }]),
    loadRpc(rpcUrl, 'getTokenAccountsByOwner', [wallet, { programId: SPL_TOKEN_PROGRAM }, { encoding: 'jsonParsed' }]),
    loadRpc(rpcUrl, 'getTokenAccountsByOwner', [wallet, { programId: TOKEN_2022_PROGRAM }, { encoding: 'jsonParsed' }]),
  ]);

  if (balanceRes.status === 'rejected' && splRes.status === 'rejected') {
    throw splRes.reason instanceof PublicError
      ? splRes.reason
      : new PublicError('Could not load Solana wallet holdings right now.', 502);
  }

  const lamports = balanceRes.status === 'fulfilled' ? Number(balanceRes.value?.value ?? 0) : 0;
  const solBalance = Number.isFinite(lamports) && lamports > 0 ? lamports / 1e9 : 0;

  const tokenMap = new Map();
  if (splRes.status === 'fulfilled') collectTokenAccounts(splRes.value, tokenMap);
  if (token22Res.status === 'fulfilled') collectTokenAccounts(token22Res.value, tokenMap);
  const totalTokenAccounts = tokenMap.size;

  const rawEntries = [...tokenMap.values()];
  rawEntries.sort((a, b) => {
    const ap = PRIORITY_MINTS.has(a.mint) ? 1 : 0;
    const bp = PRIORITY_MINTS.has(b.mint) ? 1 : 0;
    if (ap !== bp) return bp - ap;
    const af = a.decimals >= 2 ? 1 : 0;
    const bf = b.decimals >= 2 ? 1 : 0;
    if (af !== bf) return bf - af;
    return b.amount - a.amount;
  });

  const candidateMints = new Set(rawEntries.slice(0, MAX_METADATA_MINTS - 1).map(e => e.mint));
  candidateMints.add(WSOL_MINT);
  const metaMap = await loadMetadata([...candidateMints]);

  const wsolMeta = metaMap.get(WSOL_MINT);
  const solPriceUsd = typeof wsolMeta?.priceUsd === 'number' && wsolMeta.priceUsd > 0 ? wsolMeta.priceUsd : null;
  const solUsd = solPriceUsd && solBalance > 0 ? roundUsd(solBalance * solPriceUsd) : 0;

  let usdcBalance = 0;
  const holdings = [];

  for (const entry of rawEntries) {
    if (entry.mint === USDC) {
      usdcBalance += entry.amount;
      continue;
    }
    const meta = metaMap.get(entry.mint);
    if (!meta || !(meta.priceUsd > 0)) continue;
    const symbol = meta.symbol?.trim() || entry.mint.slice(0, 6);
    if (!ASCII_SYMBOL.test(symbol)) continue;
    const valueUsd = roundUsd(entry.amount * meta.priceUsd);
    if (valueUsd < 1) continue;
    holdings.push({
      mint: entry.mint,
      symbol,
      name: meta.name || symbol,
      image: meta.image ?? null,
      amount: entry.amount,
      decimals: entry.decimals,
      priceUsd: meta.priceUsd,
      valueUsd,
      isNativeSol: entry.mint === WSOL_MINT,
    });
  }

  if (solBalance > 0 && solUsd >= 1) {
    const existingWsol = holdings.find(h => h.mint === WSOL_MINT);
    if (existingWsol) {
      existingWsol.amount += solBalance;
      existingWsol.valueUsd = roundUsd(existingWsol.valueUsd + solUsd);
      existingWsol.symbol = 'SOL';
      existingWsol.name = 'Solana';
      existingWsol.isNativeSol = true;
    } else {
      holdings.push({
        mint: WSOL_MINT,
        symbol: 'SOL',
        name: 'Solana',
        image: wsolMeta?.image ?? 'https://coin-images.coingecko.com/coins/images/4128/large/solana.png',
        amount: solBalance,
        decimals: 9,
        priceUsd: solPriceUsd,
        valueUsd: solUsd,
        isNativeSol: true,
      });
    }
  }

  holdings.sort((a, b) => b.valueUsd - a.valueUsd);
  const topHoldings = holdings.slice(0, MAX_HOLDINGS_RETURNED);
  const holdingsTotalUsd = topHoldings.reduce((sum, h) => sum + h.valueUsd, 0);

  return {
    wallet,
    asOf: new Date(now).toISOString(),
    totalUsd: roundUsd(holdingsTotalUsd + usdcBalance),
    solBalance: Number(solBalance.toFixed(4)),
    solUsd,
    usdcBalance: roundUsd(usdcBalance),
    totalTokenAccounts,
    holdings: topHoldings,
  };
}

export async function getWalletHoldings(wallet, {
  rpcUrl = heliusRpcUrl() || DEFAULT_SOLANA_RPC,
  loadRpc = null,
  loadMetadata = null,
  now = Date.now(),
} = {}) {
  if (!SOLANA_MINT_PATTERN.test(wallet ?? '')) {
    throw new PublicError('Enter a valid Solana wallet address.', 400);
  }
  const useCache = !loadRpc && !loadMetadata;
  if (useCache) {
    const hit = holdingsCache.get(wallet);
    if (hit && hit.expires > now) return hit.promise;
  }

  const work = computeWalletHoldings(wallet, {
    rpcUrl,
    loadRpc: loadRpc ?? solanaRpcCall,
    loadMetadata: loadMetadata ?? getTokenMetadataBatch,
    now,
  });

  if (useCache) {
    const entry = { expires: now + HOLDINGS_CACHE_TTL_MS, promise: work };
    work.catch(() => {
      if (holdingsCache.get(wallet) === entry) holdingsCache.delete(wallet);
    });
    holdingsCache.set(wallet, entry);
    if (holdingsCache.size > 100) holdingsCache.delete(holdingsCache.keys().next().value);
  }

  return work;
}
