import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { assessPoolSample, openPoolProofHistory } from '../lib/pool-proof.js';
import { HOUR, MARKETS, USDC } from '../public/markets.js';

const token = { ...MARKETS[0], price: 2, decimals: 6 };
const now = Date.UTC(2026, 11, 3, 15, 30);
const blockTime = new Date(now - 30_000).toISOString();
const hourEnd = now / 1000 - 1800;
const timeline = Array.from({ length: 672 }, (_, index) => hourEnd - (672 - index) * HOUR);
const main = { address: 'main', dex: 'Main', volumes: timeline.map(() => 4000) };
const alt = { address: 'alt', dex: 'Alternative', volumes: timeline.map(() => 100) };
const market = {
  token, timeline, pools: [main, alt], latestHourEnd: hourEnd,
  capturedAt: blockTime, provider: 'Test market',
};
const trade = (id, extra = {}) => ({
  tx_hash: id.repeat(88), from_token_address: USDC, to_token_address: token.mint,
  block_timestamp: blockTime, from_token_amount: '500',
  to_token_amount: '251.0100000000001', is_anomalous: false, ...extra,
});

test('samples direct non-anomalous buys and follows the same token amount across checks', async () => {
  let calls = 0;
  const dependencies = {
    loadMarket: async () => market,
    loadTrades: async pool => {
      calls++;
      return pool === main.address
        ? [trade('2'), trade('3', { from_token_address: token.mint, from_token_amount: '900' })]
        : [trade('4', { from_token_amount: '1000', is_anomalous: true }),
          trade('6', { from_token_amount: '750' })];
    },
    loadQuote: async (mint, raw) => {
      assert.equal(mint, token.mint);
      assert.equal(raw, '251010000');
      return { outputUsdc: 500, receivedAt: blockTime, venues: [] };
    },
  };
  const first = await assessPoolSample(token, null, now, dependencies);
  assert.equal(first.sample.tx, '6'.repeat(88));
  assert.equal(first.sample.pool, 'alt');
  assert.equal(first.sample.inputUsdc, 750);
  assert.equal(first.positionUsd, 502.02);
  assert.equal(first.assessment.status, 'pool_dependent');
  assert.equal(first.assessment.outageP10Usd, 120);
  assert.equal(first.quote.outputUsdc, 500);
  assert.equal(calls, 2);

  const next = await assessPoolSample(token, first.sample, now + 300_000, {
    ...dependencies, loadQuote: async () => { throw new Error('unavailable'); },
  });
  assert.deepEqual(next.sample, first.sample);
  assert.equal(next.quote, null);
  assert.equal(next.assessment.status, 'pool_dependent');
  assert.equal(calls, 2);
});

test('supersedes samples after 24 hours and reports missing or partial pool coverage', async () => {
  const previous = { selectedAt: new Date(now - 24 * 3600_000).toISOString() };
  const next = await assessPoolSample(token, previous, now, {
    loadMarket: async () => market,
    loadTrades: async pool => {
      if (pool === alt.address) throw new Error('limited');
      return [trade('2', { block_timestamp: new Date(now - 3700_000).toISOString() })];
    },
  });
  assert.equal(next.sample, null);
  assert.match(next.issue, /1 of 2/);
});

test('proof history survives restart and ignores duplicate checks in the same sampling window', t => {
  const path = mkdtempSync(join(tmpdir(), 'exit-proof-test-'));
  t.after(() => rmSync(path, { force: true, recursive: true }));
  const dbPath = join(path, 'history.sqlite');
  const row = { mint: token.mint, checkedAt: new Date(now).toISOString(), sample: { tx: '2'.repeat(88) } };
  const history = openPoolProofHistory(dbPath);
  history.record(row);
  history.record({ ...row, checkedAt: new Date(now + 2000).toISOString() });
  history.close();
  const reopened = openPoolProofHistory(dbPath);
  try {
    assert.deepEqual(reopened.latest(token.mint), row);
    assert.deepEqual(reopened.list([token.mint]), [row]);
  } finally {
    reopened.close();
  }
});

test('the scan loop reads the market through the loaders it is given', async () => {
  const { startPoolProof } = await import('../lib/pool-proof.js');
  const seen = [];
  const proof = startPoolProof({
    enabled: true, history: openPoolProofHistory(':memory:'),
    loaders: { loadMarket: async mint => { seen.push(mint); return null; } },
  });
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.deepEqual(seen, [MARKETS[0].mint]);
  assert.equal(proof.read().markets[0].issue, 'Market history is unavailable.');
});
