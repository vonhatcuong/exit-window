import assert from 'node:assert/strict';
import { test } from 'node:test';
import { historyLine } from '../public/history-line.js';

const now = Date.parse('2026-12-16T12:00:00Z');
const ago = ms => new Date(now - ms).toISOString();
const HOUR = 3_600_000;
const summary = ({ tracked = true, prices = 0, pricesFirst = null, trades = 0, tradesFirst = null, quotes = 0 }) => ({
  tracked,
  data: {
    prices: { rows: prices, first: pricesFirst, last: null },
    trades: { rows: trades, first: tradesFirst, last: null },
    quotes: { rows: quotes, first: null, last: null },
  },
});

test('a token with no stored price says its history starts now', () => {
  assert.equal(historyLine(summary({}), now), 'Not tracked yet — history starts now');
  assert.equal(historyLine(null, now), 'Not tracked yet — history starts now');
});

test('the span runs from the earliest stored price or trade, in days from 48 hours up', () => {
  assert.equal(historyLine(summary({
    prices: 1150, pricesFirst: ago(11 * 24 * HOUR), trades: 184_220, tradesFirst: ago(12 * 24 * HOUR + 5 * HOUR), quotes: 1150,
  }), now), 'History: 12 days · 184,220 trades · 1,150 quotes');
  assert.equal(historyLine(summary({ prices: 200, pricesFirst: ago(48 * HOUR), quotes: 9 }), now), 'History: 2 days · 0 trades · 9 quotes');
});

test('under 48 hours the span is in hours', () => {
  assert.equal(historyLine(summary({ prices: 4, pricesFirst: ago(40 * 60_000), trades: 35_700, tradesFirst: ago(24.6 * HOUR), quotes: 3 }), now),
    'History: 24 hours · 35,700 trades · 3 quotes');
  assert.equal(historyLine(summary({ prices: 3, pricesFirst: ago(1.5 * HOUR) }), now), 'History: 1 hour · 0 trades · 0 quotes');
});

test('a tracked token under an hour old says so', () => {
  assert.equal(historyLine(summary({ prices: 1, pricesFirst: ago(4 * 60_000), quotes: 3 }), now), 'History: under an hour · 0 trades · 3 quotes');
});

test('a token the collector does not track says its history starts now, whatever earlier requests stored', () => {
  assert.equal(historyLine(summary({ tracked: false, prices: 1, pricesFirst: ago(2000), trades: 2400, tradesFirst: ago(23 * HOUR) }), now),
    'Not tracked yet — history starts now');
  assert.equal(historyLine(summary({ tracked: false, prices: 2, pricesFirst: ago(12 * 24 * HOUR), trades: 4800, tradesFirst: ago(13 * 24 * HOUR) }), now),
    'Not tracked yet — history starts now');
});
