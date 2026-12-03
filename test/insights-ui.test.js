import assert from 'node:assert/strict';
import { test } from 'node:test';
import { insightsView } from '../public/insights.js';
import { findShowcase, quoteGap, summarizeProof } from '../public/live-proof-summary.js';
import { SAMPLE_INSIGHTS, SAMPLE_INSIGHTS_PARTIAL, SAMPLE_PROOF } from '../public/dev-fixtures.js';

test('insights view maps the full contract and sorts warnings by severity', () => {
  const view = insightsView(SAMPLE_INSIGHTS);
  assert.equal(view.flow.ok, true);
  assert.equal(view.flow.sellShare, 0.595);
  assert.match(view.sellShare.text, /^60% of volume Dec 2, 15:00 UTC – Dec 3, 15:00 UTC was sells$/);
  assert.equal(view.largeSells.items.length, 4);
  assert.equal(view.token.mintAuthority.text, 'Revoked');
  assert.equal(view.concentration.level, 'Concentrated');
  assert.deepEqual(view.warnings.map(item => item.severity), ['warn', 'info']);
  assert.equal(view.blockers, 0);
  assert.equal(view.hint.value, 3);
});

test('insights view keeps working when sections are null and carries the backend reason', () => {
  const view = insightsView(SAMPLE_INSIGHTS_PARTIAL);
  assert.equal(view.flow.ok, false);
  assert.match(view.flow.reason, /rate limited/);
  assert.equal(view.largeSells.ok, false);
  assert.equal(view.sellShare, null);
  assert.equal(view.hint, null);
  assert.equal(view.token.mintAuthority.text, 'Active');
  assert.equal(view.token.freezeAuthority.text, 'Unknown');
  assert.deepEqual(view.warnings.map(item => item.severity), ['block', 'block', 'warn']);
  assert.equal(view.blockers, 2);
});

test('insights view returns null for undefined and tolerates malformed fields', () => {
  assert.equal(insightsView(undefined), null);
  assert.equal(insightsView(null), null);
  const view = insightsView({ flow24h: { sellShare: 'n/a' }, largeSells: [{ usd: 'x' }, null], warnings: [{ severity: 'loud', text: 'odd' }, 'junk'] });
  assert.equal(view.flow.ok, true);
  assert.equal(view.flow.sellShare, null);
  assert.equal(view.sellShare, null);
  assert.equal(view.largeSells.items.length, 0);
  assert.deepEqual(view.warnings, [{ code: '', severity: 'info', text: 'odd' }]);
  assert.equal(view.token.ok, false);
});

test('live proof summary counts purchases, flagged checks and quotes that slipped below the mark', () => {
  const summary = summarizeProof(SAMPLE_PROOF);
  assert.equal(summary.enabled, true);
  assert.equal(summary.checks, 4);
  assert.equal(summary.purchases, 2);
  assert.equal(summary.assessed, 3);
  assert.equal(summary.flagged, 3);
  assert.equal(summary.quoted, 3);
  assert.equal(summary.slipped, 1);
  assert.equal(summary.since, '2026-12-03T15:40:17.283Z');
  assert.equal(summary.latest.length, 3);
  assert.equal(summary.latest[1].row, null);
  assert.ok(Math.abs(quoteGap(SAMPLE_PROOF.rows[0]) - (21222.983994 / 21358.095304892642 - 1)) < 1e-12);
  assert.equal(quoteGap(SAMPLE_PROOF.rows[3]), null);
});

test('live proof summary handles a disabled or empty payload', () => {
  assert.equal(summarizeProof({ enabled: false }).enabled, false);
  const empty = summarizeProof({ enabled: true, markets: [], rows: [] });
  assert.equal(empty.checks, 0);
  assert.equal(empty.since, null);
  assert.equal(summarizeProof(undefined).enabled, false);
});

test('showcase picks a pool-dependent check whose quote matched the mark within a 10 minute window', () => {
  const row = findShowcase(SAMPLE_PROOF.rows);
  assert.equal(row.symbol, 'JUP');
  assert.equal(row.checkedAt, '2026-12-03T15:50:17.283Z');
  assert.equal(findShowcase([]), null);
});
