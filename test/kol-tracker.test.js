import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import test from 'node:test';
import { openAccountStore } from '../lib/accounts.js';
import { estimateLadderSavingsUsd, loadKolList, openKolStore, startKolTracker } from '../lib/kol-tracker.js';
import { openWatchStore } from '../lib/watch-store.js';
import { createApp } from '../server.js';

const W1 = 'AVAZvHLR2PcWpDf8BXY4rVxNHYRBytycHkcB5z5QNXYm';
const W2 = 'DNfuF1L62WWyW3pNakVkyGGFzVVhj4Yr52jSmdTyeBHm';
const MINT_JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const TX_1 = '5'.repeat(80);
const TX_2 = '6'.repeat(80);

test('curated public KOL list loads valid Solana wallet profiles', () => {
  const kols = loadKolList();
  assert.ok(kols.length >= 10);
  assert.ok(kols.some(k => k.wallet === W1 && k.handle === 'blknoiz06'));
  assert.ok(kols.some(k => k.wallet === W2 && k.handle === 'Ga__ke'));
});

test('kol store accumulates append-only snapshots and deduplicates on-chain trades', () => {
  const sampleKols = [
    { name: 'Ansem', handle: 'blknoiz06', wallet: W1, source: 'Kolscan' },
    { name: 'Gake', handle: 'Ga__ke', wallet: W2, source: 'Kolscan' },
  ];
  const store = openKolStore(':memory:', sampleKols);
  try {
    const firstReport = {
      window: { days: 30 },
      totals: {
        sells: 2,
        soldUsd: 15000,
        hiddenCostUsd: 320,
        hiddenCostPct: 2.1333,
        worst: { tx: TX_1, slippagePct: 3.1, hiddenCostUsd: 310 },
      },
      ladderComparison: [
        { mint: MINT_JUP, symbol: 'JUP', soldUsd: 15000, actualCostUsd: 320, ladderCostUsd: 95 },
      ],
      trades: [
        {
          at: '2026-12-01T10:00:00.000Z',
          tx: TX_1,
          pool: 'Et6HnP1111111111111111111111111111111111111',
          dex: 'raydium',
          token: { mint: MINT_JUP, symbol: 'JUP' },
          fillUsd: 10000,
          fillPriceUsd: 0.97,
          refPriceUsd: 1.0,
          slippagePct: 3.1,
          hiddenCostUsd: 310,
          anomalous: false,
        },
        {
          at: '2026-12-02T10:00:00.000Z',
          tx: TX_2,
          pool: 'Et6HnP1111111111111111111111111111111111111',
          dex: 'orca',
          token: { mint: MINT_JUP, symbol: null },
          fillUsd: 5000,
          fillPriceUsd: 0.998,
          refPriceUsd: null,
          slippagePct: null,
          hiddenCostUsd: null,
          anomalous: false,
        },
      ],
    };

    assert.equal(estimateLadderSavingsUsd(firstReport), 225);
    store.recordReport(W1, firstReport, { scannedAt: 1_700_000_000_000 });

    // Second scan later in time enriches TX_2 and appends a 2nd historical snapshot without duplicating trades.
    const secondReport = {
      ...firstReport,
      totals: {
        ...firstReport.totals,
        hiddenCostUsd: 335,
      },
      trades: [
        firstReport.trades[0],
        {
          ...firstReport.trades[1],
          token: { mint: MINT_JUP, symbol: 'JUP' },
          refPriceUsd: 1.003,
          slippagePct: 0.5,
          hiddenCostUsd: 25,
        },
      ],
    };
    store.recordReport(W1, secondReport, { scannedAt: 1_700_003_600_000 });

    const sum = store.summary();
    assert.equal(sum.totals.kolsTracked, 2);
    assert.equal(sum.totals.kolsScanned, 1);
    assert.equal(sum.totals.accumulatedSnapshots, 2);
    assert.equal(sum.totals.accumulatedTrades, 2);
    assert.equal(sum.totals.totalSoldUsd, 15000);
    assert.equal(sum.totals.totalHiddenCostUsd, 335);
    assert.equal(sum.totals.totalLadderSavingsUsd, 225);
    assert.equal(sum.recentBigSlips.length, 2);
    assert.equal(sum.recentBigSlips[0].tx, TX_1);
    assert.equal(sum.recentBigSlips[1].tokenSymbol, 'JUP');
    assert.equal(sum.recentBigSlips[1].hiddenCostUsd, 25);

    const w1History = store.history(W1);
    assert.equal(w1History.profile?.name, 'Ansem');
    assert.equal(w1History.snapshots.length, 2);
    assert.equal(w1History.trades.length, 2);
  } finally {
    store.close();
  }
});

test('KOL tracker endpoints stay publicly readable even when account sign-in is enabled', async () => {
  const kols = [{ name: 'Ansem', handle: 'blknoiz06', wallet: W1, source: 'Kolscan' }];
  const store = openKolStore(':memory:', kols);
  const tracker = startKolTracker({
    enabled: false,
    kols,
    store,
    buildReport: async () => ({
      window: { days: 30 },
      totals: { sells: 1, soldUsd: 4000, hiddenCostUsd: 80, hiddenCostPct: 2.0, worst: null },
      ladderComparison: [],
      trades: [],
    }),
  });
  await tracker.scanWallet(W1, 1_700_000_000_000);

  const app = createApp({
    watches: openWatchStore(':memory:'),
    accounts: openAccountStore(':memory:'),
    watchAuth: { config: { url: 'https://auth.example', publishableKey: 'pk' }, verifyOwner: async () => null },
    poolProof: { read: () => ({ enabled: false, rows: [] }) },
    kolTracker: tracker,
  });
  const server = createServer(app.handle);
  server.listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  try {
    const res = await fetch(`${base}/api/kol-tracker`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.totals.kolsScanned, 1);
    assert.equal(body.kols[0].soldUsd, 4000);

    const histRes = await fetch(`${base}/api/kol-tracker/history?wallet=${W1}`);
    assert.equal(histRes.status, 200);
    const histBody = await histRes.json();
    assert.equal(histBody.snapshots.length, 1);

    const pageRes = await fetch(`${base}/kols`);
    assert.equal(pageRes.status, 200);
    const html = await pageRes.text();
    assert.match(html, /og:title/);
    assert.match(html, /Solana KOL Exit/);
  } finally {
    await new Promise(r => server.close(r));
    app.close();
  }
});
