import test from 'node:test';
import assert from 'node:assert/strict';
import { BUILT_IN, agoText, readDefaults } from '../public/settings-view.js';
import { loginPath, safeNext } from '../public/session.js';
import { DEFAULT_SETTINGS } from '../lib/accounts.js';

const form = { size: '5,000', loss: '3', share: '5', hours: '24', webhook: '' };

test('the settings form starts from the same defaults the server stores', () => {
  assert.deepEqual({ ...BUILT_IN }, { ...DEFAULT_SETTINGS });
  assert.deepEqual(readDefaults(form), { ok: true, value: { ...BUILT_IN } });
});

test('readDefaults accepts grouped amounts and names the field that is wrong', () => {
  assert.equal(readDefaults({ ...form, size: '1,250,000.50' }).value.defaultSizeUsd, 1_250_000.5);
  assert.equal(readDefaults({ ...form, webhook: ' https://bot.example.com/exit ' }).value.webhookUrl, 'https://bot.example.com/exit');
  for (const [field, value] of [
    ['size', '99'], ['size', '10000001'], ['size', '5,00'], ['size', ''],
    ['loss', ''], ['loss', '0.4'], ['loss', '21'],
    ['share', '0'], ['share', '2.5'], ['share', '21'],
    ['hours', '12'],
    ['webhook', 'http://bot.example.com/exit'], ['webhook', 'https://localhost'],
  ]) {
    const result = readDefaults({ ...form, [field]: value });
    assert.equal(result.ok, false, `${field}=${value}`);
    assert.equal(result.field, field);
    assert.ok(result.error.length > 10);
  }
});

test('agoText describes when a key was created or last used', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  assert.equal(agoText(null, now), 'never');
  assert.equal(agoText('not a date', now), 'never');
  assert.equal(agoText('2026-12-04T01:00:00Z', now), 'today');
  assert.equal(agoText('2026-12-03T11:00:00Z', now), 'yesterday');
  assert.equal(agoText('2026-11-24T12:00:00Z', now), '10 days ago');
  assert.equal(agoText('2026-09-01T12:00:00Z', now), 'Sep 1, 2026');
});

test('after sign-in a visitor only ever returns to a page of the app', () => {
  const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  for (const next of ['/app', '/app/settings#keys', `/app/markets/${mint}/flow`, `/app/wallet?address=${mint}&days=30`]) {
    assert.equal(safeNext(next), next);
  }
  for (const next of [null, undefined, '', '/', '/bots', '/application', 'https://evil.example/app', '//evil.example/app',
    '/app//evil.example', '/app\\evil.example', 'app', '/app/../login']) {
    assert.equal(safeNext(next), '/app', String(next));
  }
  assert.equal(loginPath('/app/settings'), '/login?next=%2Fapp%2Fsettings');
  assert.equal(loginPath('/bots'), '/login?next=%2Fapp');
});
