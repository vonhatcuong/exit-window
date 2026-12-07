import { SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import { PublicError } from './data.js';

export const WSOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDT_MINT = 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB';
const SYSTEM_PROGRAM = '11111111111111111111111111111111';
const BASE_QUOTES = new Set([USDC, USDT_MINT, WSOL_MINT]);

// Known AMM authorities, CEX hot/cold custody wallets, and public router signers excluded from holder suggestions.
export const KNOWN_INFRA_WALLETS = new Set([
  '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1', // Raydium Authority V4
  'GpMZbSM2GgvTKHJirzeGfMFoaZ8UR2X7F4v8vHTvxFbL', // Raydium CPMM Authority
  'WLHv2UAZm6z4KyaaELi5pjdbJh6RESMva1Rnn8pJVVh',  // Raydium LaunchLab Authority
  '5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9', // Binance 2
  '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM', // Binance 3
  '2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf8dqmWGHG8S', // Binance Hot
  '5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD', // OKX
  'AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2', // Bybit
  'GJRs4FwHtemZ5ZE9x3FNvJ8TMwitKTh21yxdRPqn7npE', // Coinbase 1
  'H8sMJSCQxfKiFTCfDR3DUMLPwcRbM61LGFJ8N4dK3WjS', // Coinbase 2
  '2AQdpHJ2JpcEgPiATUXjQxA8QmafFegfQwSLWSprPicm', // Coinbase 3
  'u6PJ8DtQuPFnfmwHbGFULQ4u4EgjDiyYKjVEsynXq2w',  // Gate.io
  'BmFdpraQhkiDQE6SnfG5omcA1VwzqfXrwtNYBwWTymy6', // KuCoin
  'FWznbcNXWQuHTawe9RxvQ2LdCENssh12dsznf4RiouN5', // Kraken
  'ASTyfSima4LLAdDgoFGkgqoKowG1LZFDr9fAQrg7iaJZ', // MEXC
  'MfDuWeqSHEqTFVYZ7LoexgAK9dxk7cy4DFJWjWMGVWa', // Wintermute / MM bot
  'CAPn1yH4oSywsxGU456jWXsxbverification111111',
]);

/**
 * Resolve Helius API key from HELIUS_API_KEY or an api-key query param inside SOLANA_RPC_URL.
 */
export function heliusApiKey(env = process.env) {
  const direct = env.HELIUS_API_KEY?.trim();
  if (direct) return direct;
  const rpc = env.SOLANA_RPC_URL?.trim();
  if (!rpc) return null;
  try {
    const u = new URL(rpc);
    if (u.hostname.includes('helius-rpc.com')) {
      return u.searchParams.get('api-key')?.trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Resolve primary Solana JSON-RPC URL, upgrading automatically when HELIUS_API_KEY is present.
 */
export function heliusRpcUrl(env = process.env) {
  const explicit = env.SOLANA_RPC_URL?.trim();
  if (explicit) return explicit;
  const key = heliusApiKey(env);
  return key ? `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(key)}` : null;
}

export async function heliusRpcCall(rpcUrl, method, params, { fetchImpl = fetch } = {}) {
  let response;
  try {
    response = await fetchImpl(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new PublicError('Helius RPC could not be reached right now.', 502);
  }
  if (response.status === 429) {
    throw new PublicError('Helius RPC is rate limited right now. Try again shortly.', 429);
  }
  if (!response.ok) {
    throw new PublicError(`Helius RPC returned an error (${response.status}).`, 502);
  }
  const payload = await response.json().catch(() => null);
  if (!payload || payload.error) {
    throw new PublicError(payload?.error?.message || 'Helius RPC returned an invalid payload.', 502);
  }
  return payload.result;
}

/**
 * Filter candidate holder wallets against on-chain account owners and known AMM/CEX addresses.
 */
export function filterRealHolderWallets(candidates, ownerAccountInfos, excludeAddresses = []) {
  const excludeSet = new Set([...KNOWN_INFRA_WALLETS, ...excludeAddresses]);
  const out = [];
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (!c?.wallet || !SOLANA_MINT_PATTERN.test(c.wallet) || excludeSet.has(c.wallet)) continue;
    const info = ownerAccountInfos?.[i] ?? null;
    // Keep only non-executable SystemProgram EOAs (or uninitialized empty accounts not on exclude list).
    if (info) {
      const dataLen = Array.isArray(info.data) ? (info.data[0]?.length ?? 0) : 0;
      if (info.owner !== SYSTEM_PROGRAM || info.executable === true || dataLen > 0) continue;
    }
    out.push(c);
  }
  return out;
}

/**
 * Fetch top real user wallets holding `mint` by resolving getTokenLargestAccounts owners via Helius RPC.
 */
export async function getTopWalletHolders(mint, {
  rpcUrl = heliusRpcUrl(),
  limit = 20,
  excludeAddresses = [],
  loadRpc = heliusRpcCall,
} = {}) {
  if (!rpcUrl) return [];
  const largest = await loadRpc(rpcUrl, 'getTokenLargestAccounts', [mint, { commitment: 'confirmed' }]);
  const rawAccounts = (largest?.value ?? []).slice(0, Math.min(limit, 20));
  if (!rawAccounts.length) return [];

  const parsedInfos = await loadRpc(rpcUrl, 'getMultipleAccounts', [
    rawAccounts.map(a => a.address),
    { encoding: 'jsonParsed', commitment: 'confirmed' },
  ]);

  const byOwner = new Map();
  const tokenAccounts = parsedInfos?.value ?? [];
  for (let i = 0; i < rawAccounts.length; i++) {
    const owner = tokenAccounts[i]?.data?.parsed?.info?.owner;
    const uiAmount = Number(rawAccounts[i]?.uiAmount ?? 0);
    const decimals = Number.isInteger(rawAccounts[i]?.decimals) ? rawAccounts[i].decimals : 0;
    if (!owner || !SOLANA_MINT_PATTERN.test(owner) || !(uiAmount > 0)) continue;
    const prev = byOwner.get(owner);
    if (prev) prev.uiAmount += uiAmount;
    else byOwner.set(owner, { wallet: owner, uiAmount, decimals });
  }

  const candidates = [...byOwner.values()].sort((a, b) => b.uiAmount - a.uiAmount);
  if (!candidates.length) return [];

  const ownerRes = await loadRpc(rpcUrl, 'getMultipleAccounts', [
    candidates.map(c => c.wallet),
    { encoding: 'base64', commitment: 'confirmed' },
  ]);

  return filterRealHolderWallets(candidates, ownerRes?.value ?? [], excludeAddresses);
}

/**
 * Parse a realized token sell from a Helius Enhanced SWAP transaction.
 */
export function parseHeliusSellFromTx(tx, { wallet = null, solPriceUsd = 0 } = {}) {
  if (!tx || tx.transactionError) return null;
  const targetWallet = wallet || tx.feePayer;
  if (!targetWallet || !SOLANA_MINT_PATTERN.test(targetWallet)) return null;

  const netTokens = new Map();
  for (const t of tx.tokenTransfers ?? []) {
    const amt = Number(t?.tokenAmount ?? 0);
    if (!t?.mint || !(amt > 0)) continue;
    if (t.toUserAccount === targetWallet) netTokens.set(t.mint, (netTokens.get(t.mint) ?? 0) + amt);
    if (t.fromUserAccount === targetWallet) netTokens.set(t.mint, (netTokens.get(t.mint) ?? 0) - amt);
  }

  // Fallback to accountData.tokenBalanceChanges when tokenTransfers omits intermediate router hops.
  if (netTokens.size === 0 && Array.isArray(tx.accountData)) {
    for (const acc of tx.accountData) {
      for (const chg of acc?.tokenBalanceChanges ?? []) {
        if (chg?.userAccount !== targetWallet || !chg?.mint) continue;
        const decimals = Number(chg.rawTokenAmount?.decimals ?? 0);
        const raw = Number(chg.rawTokenAmount?.tokenAmount ?? 0);
        if (!Number.isFinite(raw)) continue;
        const uiDelta = raw / 10 ** decimals;
        if (uiDelta !== 0) netTokens.set(chg.mint, (netTokens.get(chg.mint) ?? 0) + uiDelta);
      }
    }
  }

  let soldMint = null;
  let amountSold = 0;
  for (const [mint, delta] of netTokens.entries()) {
    if (BASE_QUOTES.has(mint)) continue;
    if (delta < 0 && Math.abs(delta) > amountSold) {
      soldMint = mint;
      amountSold = Math.abs(delta);
    }
  }
  if (!soldMint || !(amountSold > 0)) return null;

  const usdcDelta = (netTokens.get(USDC) ?? 0) + (netTokens.get(USDT_MINT) ?? 0);
  const wsolDelta = netTokens.get(WSOL_MINT) ?? 0;

  let nativeSolDelta = 0;
  for (const nt of tx.nativeTransfers ?? []) {
    const sol = Number(nt?.amount ?? 0) / 1e9;
    if (!(sol > 0)) continue;
    if (nt.toUserAccount === targetWallet) nativeSolDelta += sol;
    if (nt.fromUserAccount === targetWallet) nativeSolDelta -= sol;
  }

  // Avoid double-counting wrapped vs unwrapped SOL inside a single Jupiter/Pump swap.
  const solInflow = Math.max(wsolDelta > 0 ? wsolDelta : 0, nativeSolDelta > 0 ? nativeSolDelta : 0);

  let fillUsd = 0;
  if (usdcDelta > 10) fillUsd = usdcDelta;
  else if (solInflow > 0 && solPriceUsd > 0) fillUsd = solInflow * solPriceUsd;
  else return null;

  if (!(fillUsd > 0)) return null;

  let decimals = null;
  for (const acc of tx.accountData ?? []) {
    for (const chg of acc?.tokenBalanceChanges ?? []) {
      if (chg?.mint === soldMint && Number.isInteger(chg?.rawTokenAmount?.decimals)) {
        decimals = chg.rawTokenAmount.decimals;
        break;
      }
    }
    if (decimals !== null) break;
  }

  const tsSec = Number(tx.timestamp);
  const tradedAt = Number.isFinite(tsSec) && tsSec > 0
    ? new Date(tsSec * 1000).toISOString()
    : new Date().toISOString();

  return {
    tx: tx.signature ?? null,
    wallet: targetWallet,
    mint: soldMint,
    decimals,
    amountSold,
    fillUsd: Math.round(fillUsd * 100) / 100,
    fillPriceUsd: fillUsd / amountSold,
    dex: tx.source ? String(tx.source).toLowerCase() : null,
    tradedAt,
  };
}

/**
 * Fetch enhanced SWAP transactions for a wallet address using Helius Enhanced Transactions API.
 */
export async function getWalletSwapsHelius(wallet, {
  apiKey = heliusApiKey(),
  limit = 25,
  fetchImpl = fetch,
} = {}) {
  if (!apiKey || !SOLANA_MINT_PATTERN.test(wallet ?? '')) return [];
  const url = `https://api-mainnet.helius-rpc.com/v0/addresses/${encodeURIComponent(wallet)}/transactions?api-key=${encodeURIComponent(apiKey)}&type=SWAP&limit=${Math.min(Math.max(1, limit), 100)}`;
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new PublicError('Helius transaction feed could not be reached.', 502);
  }
  if (response.status === 429) {
    throw new PublicError('Helius transaction API rate limited.', 429);
  }
  if (!response.ok) {
    throw new PublicError(`Helius transaction feed failed (${response.status}).`, 502);
  }
  const data = await response.json().catch(() => null);
  return Array.isArray(data) ? data : [];
}
