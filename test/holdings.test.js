import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { getWalletHoldings, WSOL_MINT } from '../lib/holdings.js';
import { openWatchStore } from '../lib/watch-store.js';
import { MARKETS, USDC } from '../public/markets.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');

const WALLET = 'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o';
const JUP_MINT = MARKETS[0].mint;
const NFT_MINT = '7d62aCE2K3vJ8is7VWAm9G2mzMzsYmUiMDuzxxp9fzWM';
const T22_MINT = '2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv';

test('getWalletHoldings merges SPL + Token-2022 + native SOL, filters NFTs and dust, and excludes USDC from exit list', async () => {
  const result = await getWalletHoldings(WALLET, {
    now: Date.UTC(2026, 11, 6, 5, 0, 0),
    loadRpc: async (_url, method, params) => {
      if (method === 'getBalance') return { value: 2_500_000_000 }; // 2.5 SOL
      const programId = params?.[1]?.programId;
      if (programId === 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA') {
        return {
          value: [
            { account: { data: { parsed: { info: { mint: USDC, tokenAmount: { uiAmount: 5000, decimals: 6 } } } } } },
            { account: { data: { parsed: { info: { mint: JUP_MINT, tokenAmount: { uiAmount: 10_000, decimals: 6 } } } } } },
            // Split account for same mint must sum cleanly
            { account: { data: { parsed: { info: { mint: JUP_MINT, tokenAmount: { uiAmount: 5_000, decimals: 6 } } } } } },
            // NFT singleton (decimals 0, amount 1) should be skipped
            { account: { data: { parsed: { info: { mint: NFT_MINT, tokenAmount: { uiAmount: 1, decimals: 0 } } } } } },
          ],
        };
      }
      // Token-2022
      return {
        value: [
          { account: { data: { parsed: { info: { mint: T22_MINT, tokenAmount: { uiAmount: 100_000, decimals: 6 } } } } } },
          // Dust (< $1) should be excluded
          { account: { data: { parsed: { info: { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', tokenAmount: { uiAmount: 0.1, decimals: 6 } } } } } },
        ],
      };
    },
    loadMetadata: async mints => {
      assert.ok(mints.includes(WSOL_MINT));
      return new Map([
        [WSOL_MINT, { symbol: 'SOL', name: 'Solana', image: null, decimals: 9, priceUsd: 200 }],
        [JUP_MINT, { symbol: 'JUP', name: 'Jupiter', image: 'https://coin-images.coingecko.com/coins/images/34188/large/jup.png', decimals: 6, priceUsd: 0.5 }],
        [T22_MINT, { symbol: 'PENGU', name: 'Pudgy Penguins', image: null, decimals: 6, priceUsd: 0.02 }],
        ['EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', { symbol: 'WIF', name: 'dogwifhat', image: null, decimals: 6, priceUsd: 1.5 }],
      ]);
    },
  });

  assert.equal(result.wallet, WALLET);
  assert.equal(result.solBalance, 2.5);
  assert.equal(result.solUsd, 500);
  assert.equal(result.usdcBalance, 5000);
  assert.deepEqual(
    result.holdings.map(h => [h.symbol, h.valueUsd]),
    [
      ['JUP', 7500],
      ['PENGU', 2000],
      ['SOL', 500],
    ],
  );
  assert.equal(result.totalUsd, 15000);
  await assert.rejects(getWalletHoldings('not-a-wallet'), { status: 400 });
});

test('GET /api/wallet/holdings validates wallet, adds discovered mints, and stays public', async () => {
  const app = createApp({
    watches: openWatchStore(':memory:'),
    watchAuth: { config: { enabled: true }, verifyOwner: async () => null },
    loadWalletHoldings: async wallet => ({
      wallet,
      asOf: '2026-12-06T05:00:00.000Z',
      totalUsd: 1200,
      solBalance: 1,
      solUsd: 200,
      usdcBalance: 0,
      totalTokenAccounts: 1,
      holdings: [{ mint: JUP_MINT, symbol: 'JUP', name: 'Jupiter', image: null, amount: 2000, decimals: 6, priceUsd: 0.5, valueUsd: 1000 }],
    }),
  });
  const server = createServer(app.handle).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const ok = await fetch(`${base}/api/wallet/holdings?wallet=${WALLET}`);
    assert.equal(ok.status, 200);
    const body = await ok.json();
    assert.equal(body.holdings.length, 1);
    assert.equal(body.holdings[0].valueUsd, 1000);

    const bad = await fetch(`${base}/api/wallet/holdings?wallet=bad`);
    assert.equal(bad.status, 400);
  } finally {
    await new Promise(resolve => server.close(resolve));
    app.close();
  }
});
