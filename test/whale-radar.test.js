import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import {
  filterRealHolderWallets,
  KNOWN_INFRA_WALLETS,
  parseHeliusSellFromTx,
  WSOL_MINT,
} from '../lib/helius.js';
import { openWhaleRadarStore, startWhaleRadar } from '../lib/whale-radar.js';
import { openWatchStore } from '../lib/watch-store.js';
import { MARKETS, USDC } from '../public/markets.js';

process.env.WATCH_DB_PATH = ':memory:';
const { createApp } = await import('../server.js');

const JUP_MINT = MARKETS[0].mint;
const TRADER_A = 'CyaE1VxvBrahnPWkqm5VsdCvyS2QmNht2UFrKJHga54o';
const TRADER_B = '4BdKaxN8G6ka4GYtQQWk4G4dZRUTX2vQH9GcXdBREFUk';
const RAYDIUM_AUTH = '5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1';
const PDA_VAULT = 'Et6HnPjetV8AzmxN111111111111111111111111111';

test('filterRealHolderWallets drops infra wallets, pool vaults, and program-owned accounts', () => {
  assert.ok(KNOWN_INFRA_WALLETS.has(RAYDIUM_AUTH));
  const candidates = [
    { wallet: TRADER_A, uiAmount: 500_000, decimals: 6 },
    { wallet: RAYDIUM_AUTH, uiAmount: 2_000_000, decimals: 6 },
    { wallet: PDA_VAULT, uiAmount: 900_000, decimals: 6 },
    { wallet: TRADER_B, uiAmount: 250_000, decimals: 6 },
  ];
  const ownerInfos = [
    { owner: '11111111111111111111111111111111', executable: false, data: ['', 'base64'] },
    { owner: '11111111111111111111111111111111', executable: false, data: ['', 'base64'] },
    { owner: '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8', executable: false, data: ['AQ==', 'base64'] },
    { owner: '11111111111111111111111111111111', executable: false, data: ['', 'base64'] },
  ];

  const kept = filterRealHolderWallets(candidates, ownerInfos, []);
  assert.deepEqual(kept.map(k => k.wallet), [TRADER_A, TRADER_B]);
});

test('parseHeliusSellFromTx extracts token sells to USDC or SOL without double counting unwrap', () => {
  const usdcSell = parseHeliusSellFromTx({
    signature: '5abc111111111111111111111111111111111111111111111111111111111111111111111111111111111111',
    timestamp: 1_765_000_000,
    source: 'JUPITER',
    feePayer: TRADER_A,
    tokenTransfers: [
      { fromUserAccount: TRADER_A, toUserAccount: 'Pool1', mint: JUP_MINT, tokenAmount: 100_000 },
      { fromUserAccount: 'Pool1', toUserAccount: TRADER_A, mint: USDC, tokenAmount: 19_200 },
    ],
  }, { wallet: TRADER_A, solPriceUsd: 200 });

  assert.equal(usdcSell?.mint, JUP_MINT);
  assert.equal(usdcSell?.fillUsd, 19_200);
  assert.equal(usdcSell?.dex, 'jupiter');

  // Unwrap scenario: both 50 WSOL and 50 native SOL move in the same tx -> count 50 SOL, not 100 SOL.
  const solSell = parseHeliusSellFromTx({
    signature: '5sol111111111111111111111111111111111111111111111111111111111111111111111111111111111111',
    timestamp: 1_765_000_100,
    source: 'PUMP_AMM',
    feePayer: TRADER_A,
    tokenTransfers: [
      { fromUserAccount: TRADER_A, toUserAccount: 'Pool2', mint: JUP_MINT, tokenAmount: 50_000 },
      { fromUserAccount: 'Pool2', toUserAccount: TRADER_A, mint: WSOL_MINT, tokenAmount: 50 },
    ],
    nativeTransfers: [
      { fromUserAccount: 'Pool2', toUserAccount: TRADER_A, amount: 50_000_000_000 },
    ],
  }, { wallet: TRADER_A, solPriceUsd: 200 });

  assert.equal(solSell?.fillUsd, 10_000);
  assert.equal(solSell?.dex, 'pump_amm');

  // Buying token (inflow positive) should return null
  const buyTx = parseHeliusSellFromTx({
    signature: '5buy111111111111111111111111111111111111111111111111111111111111111111111111111111111111',
    feePayer: TRADER_A,
    tokenTransfers: [
      { fromUserAccount: TRADER_A, toUserAccount: 'Pool1', mint: USDC, tokenAmount: 5_000 },
      { fromUserAccount: 'Pool1', toUserAccount: TRADER_A, mint: JUP_MINT, tokenAmount: 25_000 },
    ],
  }, { wallet: TRADER_A, solPriceUsd: 200 });
  assert.equal(buyTx, null);
});

test('whale-radar store and background worker compute exit suggestions and big sells', async () => {
  const fixedNow = Date.UTC(2026, 11, 6, 15, 0, 0);
  const radar = startWhaleRadar({
    enabled: false,
    dbPath: ':memory:',
    now: () => fixedNow,
    env: { HELIUS_API_KEY: 'test-key' },
    kols: [{ wallet: TRADER_A, name: 'TestKOL', handle: 'test', source: 'Kolscan' }],
    loadTrending: async () => [],
    loadDiscover: async () => ({ tokens: [] }),
    loadMeta: async () => new Map([
      [JUP_MINT, { symbol: 'JUP', name: 'Jupiter', image: null, decimals: 6, priceUsd: 0.2 }],
      [WSOL_MINT, { symbol: 'SOL', name: 'Solana', image: null, decimals: 9, priceUsd: 200 }],
    ]),
    loadMarketSafe: async () => { throw new Error('429'); },
    loadHolders: async mint => (mint === JUP_MINT ? [{ wallet: TRADER_B, uiAmount: 500_000, decimals: 6 }] : []),
    loadQuote: async (mint, rawAmount) => {
      if (mint === WSOL_MINT) return { outputUsdc: 200 };
      const tokens = Number(rawAmount) / 1e6;
      const notional = tokens * 0.2;
      // Nonlinear impact: large dumps lose 4%, small slices lose 0.4%
      const slip = notional > 20_000 ? 0.04 : 0.004;
      return { outputUsdc: notional * (1 - slip) };
    },
    loadWalletSwaps: async () => [{
      signature: '6sig111111111111111111111111111111111111111111111111111111111111111111111111111111111111',
      timestamp: Math.floor((fixedNow - 60_000) / 1000),
      source: 'RAYDIUM',
      feePayer: TRADER_A,
      tokenTransfers: [
        { fromUserAccount: TRADER_A, toUserAccount: 'PoolX', mint: JUP_MINT, tokenAmount: 200_000 },
        { fromUserAccount: 'PoolX', toUserAccount: TRADER_A, mint: USDC, tokenAmount: 38_000 },
      ],
    }],
  });

  try {
    await radar.scanOnce();
    const full = radar.read();
    assert.equal(full.totals.suggestionsCount, 1);
    assert.equal(full.suggestions[0].wallet, TRADER_B);
    assert.equal(full.suggestions[0].positionUsd, 100_000);
    assert.ok(full.suggestions[0].estSavingsUsd > 3_000);

    assert.equal(full.totals.bigSellsCount, 1);
    assert.equal(full.bigSells[0].fillUsd, 38_000);
    assert.ok(full.bigSells[0].hiddenCostUsd > 1_500);
    assert.ok(full.bigSells[0].estSavingsUsd > 1_000);

    const filtered = radar.read({ minUsd: 50_000 });
    assert.equal(filtered.suggestions.length, 1);
    assert.equal(filtered.bigSells.length, 0);
  } finally {
    radar.close();
  }
});

test('GET /api/whale-radar and POST /api/webhooks/helius serve and ingest live events', async () => {
  const prevSecret = process.env.HELIUS_WEBHOOK_SECRET;
  process.env.HELIUS_WEBHOOK_SECRET = 'wh-secret-123';

  const radar = startWhaleRadar({
    enabled: false,
    dbPath: ':memory:',
    loadMeta: async () => new Map([[JUP_MINT, { symbol: 'JUP', name: 'Jupiter', image: null, decimals: 6, priceUsd: 0.2 }]]),
    loadQuote: async (mint, rawAmount) => {
      if (mint === WSOL_MINT) return { outputUsdc: 200 };
      const notional = (Number(rawAmount) / 1e6) * 0.2;
      return { outputUsdc: notional * (notional > 5_000 ? 0.96 : 0.996) };
    },
  });

  const app = createApp({ watches: openWatchStore(':memory:'), whaleRadar: radar });
  const server = createServer(app.handle);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  try {
    const storeCheck = openWhaleRadarStore(':memory:');
    storeCheck.close();

    // Unauthorized webhook must be rejected
    const badRes = await fetch(`${baseUrl}/api/webhooks/helius`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '[]',
    });
    assert.equal(badRes.status, 401);

    // Valid webhook ingests a $12,000 sell
    const okRes = await fetch(`${baseUrl}/api/webhooks/helius`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer wh-secret-123',
      },
      body: JSON.stringify([{
        signature: '7hook11111111111111111111111111111111111111111111111111111111111111111111111111111111111',
        timestamp: Math.floor(Date.now() / 1000) - 30,
        source: 'ORCA',
        feePayer: TRADER_A,
        tokenTransfers: [
          { fromUserAccount: TRADER_A, toUserAccount: 'OrcaPool', mint: JUP_MINT, tokenAmount: 62_500 },
          { fromUserAccount: 'OrcaPool', toUserAccount: TRADER_A, mint: USDC, tokenAmount: 12_000 },
        ],
      }]),
    });
    assert.equal(okRes.status, 200);
    const ingestJson = await okRes.json();
    assert.equal(ingestJson.accepted, 1);

    const readRes = await fetch(`${baseUrl}/api/whale-radar?mint=${JUP_MINT}`);
    assert.equal(readRes.status, 200);
    const readJson = await readRes.json();
    assert.equal(readJson.bigSells.length, 1);
    assert.equal(readJson.bigSells[0].fillUsd, 12_000);
  } finally {
    if (prevSecret === undefined) delete process.env.HELIUS_WEBHOOK_SECRET;
    else process.env.HELIUS_WEBHOOK_SECRET = prevSecret;
    server.close();
    app.close();
  }
});
