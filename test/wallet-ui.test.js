import assert from 'node:assert/strict';
import { test } from 'node:test';
import { executionReportView, slippageTone, walletFromSources, WALLET_PATTERN } from '../public/wallet-view.js';
import { executionReport } from '../public/dev-fixtures.js';

test('execution report view sums the fixture into the hero sentence, breakdown and comparison', () => {
  const view = executionReportView(executionReport);
  assert.equal(view.walletShort, 'HJET…4hJ6');
  assert.equal(view.empty, false);
  assert.equal(view.totals.sells, 12);
  assert.match(view.totals.sentence, /^Across 12 sells worth \$35,653\.40 in the last 30 days, fills landed \$1,060\.95 \(2\.98%\) below/);
  assert.equal(view.totals.tone, 'warn');
  assert.equal(view.totals.worst.slippagePct, 9.335);
  assert.equal(view.trades.rows.length, 12);
  assert.equal(view.trades.rows.filter(row => row.worst).length, 1);
  assert.equal(view.trades.rows[0].tone, 'block');
  assert.equal(view.trades.rows[1].tone, 'good');
  assert.equal(view.trades.rows[0].explorerUrl, `https://solscan.io/tx/${executionReport.trades[0].tx}`);
  assert.deepEqual(view.byToken.map(item => item.symbol), ['WOJ', 'WIF', 'JUP']);
  assert.equal(view.byToken[0].share, 1);
  assert.equal(view.comparison.items.length, 3);
  assert.equal(view.comparison.items[0].savedText, '$716.59 less (73%)');
  assert.equal(view.comparison.items[2].savedText, 'No quote');
  assert.ok(Math.abs(view.comparison.totalSavedUsd - 721.65) < 1e-9);
  assert.equal(view.window.days, 30);
  assert.equal(view.coverage.text, '12 sells scored from 143 trades');
  assert.equal(view.attribution.text, 'Data by CoinGecko');
});

test('execution report view handles an empty wallet, null sections and malformed totals', () => {
  const empty = executionReportView({ wallet: 'HJETrR2gYz7kN4mP6qS8tU1vW3xY5zA7bC9dE2fG4hJ6', window: { days: 7 }, trades: [], totals: { sells: 0 }, byToken: [], ladderComparison: null, reasons: { ladderComparison: 'No token had three sells.' } });
  assert.equal(empty.empty, true);
  assert.equal(empty.totals.sentence, 'No sells found for this wallet in the last 7 days.');
  assert.equal(empty.totals.tone, 'idle');
  assert.equal(empty.comparison.ok, false);
  assert.equal(empty.comparison.reason, 'No token had three sells.');
  const broken = executionReportView({ trades: null, totals: { soldUsd: 100, hiddenCostUsd: 2.5 }, reasons: { trades: 'Wallet trades endpoint unavailable.' } });
  assert.equal(broken.trades.ok, false);
  assert.equal(broken.trades.reason, 'Wallet trades endpoint unavailable.');
  assert.equal(broken.totals.hiddenCostPct, 2.5);
  assert.equal(broken.window.label, 'window unknown');
  assert.equal(broken.coverage, null);
  assert.equal(executionReportView(null), null);
  assert.equal(executionReportView({ trades: [{ token: { mint: 'abcdefghijklmnop' } }] }).trades.rows[0].symbol, 'abcd…mnop');
});

test('slippage tone and wallet prefill sources', () => {
  assert.equal(slippageTone(0.2), 'good');
  assert.equal(slippageTone(1), 'warn');
  assert.equal(slippageTone(5), 'block');
  assert.equal(slippageTone(null), '');
  assert.ok(WALLET_PATTERN.test('HJETrR2gYz7kN4mP6qS8tU1vW3xY5zA7bC9dE2fG4hJ6'));
  assert.ok(!WALLET_PATTERN.test('0xdeadbeef'));
  assert.deepEqual(walletFromSources({ search: '?wallet=HJETrR2gYz7kN4mP6qS8tU1vW3xY5zA7bC9dE2fG4hJ6' }), { address: 'HJETrR2gYz7kN4mP6qS8tU1vW3xY5zA7bC9dE2fG4hJ6', source: 'query' });
  const session = { user: { identities: [{ provider: 'web3', identity_data: { address: 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf' } }] } };
  assert.deepEqual(walletFromSources({ search: '?wallet=bad', session }), { address: 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf', source: 'session' });
  assert.deepEqual(walletFromSources({}), { address: '', source: null });
});
