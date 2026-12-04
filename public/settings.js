import './shell.js';
import { api, currentSession, requireSession, signOut, walletOf } from './session.js';
import { codeBlock } from './home.js';
import { node } from './format.js';
import { agoText, BUILT_IN, readDefaults } from './settings-view.js';

/** `/app/settings`: plan defaults, API keys and the account. */
const el = id => document.getElementById(id);
const formatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
const fields = { size: el('set-size'), loss: el('set-loss'), share: el('set-share'), hours: el('set-hours'), webhook: el('set-webhook') };

async function call(path, options) {
  const response = await api(path, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? 'The request could not be completed.');
  return body;
}
const send = (path, method, payload = {}) => call(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });

function status(target, text, tone = '') {
  target.textContent = text;
  target.dataset.tone = tone;
}

/* ---------- Plan defaults ---------- */
function fill(settings) {
  fields.size.value = formatter.format(settings.defaultSizeUsd);
  fields.loss.value = String(settings.maxLossPct);
  fields.share.value = String(settings.participationPct);
  el('set-share-value').textContent = `${settings.participationPct}%`;
  fields.hours.value = String(settings.horizonHours);
  fields.webhook.value = settings.webhookUrl;
  for (const input of Object.values(fields)) input.removeAttribute('aria-invalid');
}

async function save(payload, done) {
  const button = el('settings-save');
  button.disabled = true;
  status(el('settings-status'), 'Saving…');
  try {
    fill((await send('/api/settings', 'PUT', payload)).settings);
    status(el('settings-status'), done, 'good');
  } catch (error) {
    status(el('settings-status'), error.message, 'block');
  } finally {
    button.disabled = false;
  }
}

fields.share.addEventListener('input', () => {
  el('set-share-value').textContent = `${fields.share.value}%`;
});
el('settings-form').addEventListener('submit', event => {
  event.preventDefault();
  for (const input of Object.values(fields)) input.removeAttribute('aria-invalid');
  const result = readDefaults({
    size: fields.size.value, loss: fields.loss.value, share: fields.share.value, hours: fields.hours.value, webhook: fields.webhook.value,
  });
  if (!result.ok) {
    fields[result.field].setAttribute('aria-invalid', 'true');
    fields[result.field].focus();
    status(el('settings-status'), result.error, 'block');
    return;
  }
  save(result.value, 'Saved. New plans start from these values.');
});
el('settings-reset').addEventListener('click', () => save({ ...BUILT_IN }, 'Built-in defaults restored.'));

/* ---------- API keys ---------- */
function keyRow(key) {
  const row = node('tr');
  const revoke = node('button', 'button quiet small', 'Revoke');
  revoke.type = 'button';
  let armed;
  revoke.addEventListener('click', async () => {
    if (!armed) {
      revoke.textContent = 'Confirm revoke';
      revoke.dataset.armed = 'true';
      armed = setTimeout(() => {
        armed = undefined;
        revoke.textContent = 'Revoke';
        delete revoke.dataset.armed;
      }, 4000);
      return;
    }
    clearTimeout(armed);
    revoke.disabled = true;
    try {
      await send(`/api/keys/${key.id}/revoke`, 'POST');
      status(el('keys-status'), `Revoked “${key.label}”. Requests with it now get 401.`, 'good');
      await loadKeys();
    } catch (error) {
      status(el('keys-status'), error.message, 'block');
      revoke.disabled = false;
    }
  });
  const action = node('td', 'key-action');
  action.append(revoke);
  row.append(node('td', '', key.label), node('td', 'key-hint', key.hint), node('td', '', agoText(key.createdAt)),
    node('td', '', agoText(key.lastUsedAt)), action);
  return row;
}

async function loadKeys() {
  const { keys, limit } = await call('/api/keys');
  el('keys-limit').textContent = `${keys.length} of ${limit} keys in use.`;
  el('key-create').disabled = keys.length >= limit;
  if (!keys.length) {
    const cell = node('td', 'table-empty', 'No keys yet. Create one for each bot so you can revoke them separately.');
    cell.colSpan = 5;
    const row = node('tr');
    row.append(cell);
    el('key-rows').replaceChildren(row);
  } else el('key-rows').replaceChildren(...keys.map(keyRow));
}

el('key-form').addEventListener('submit', async event => {
  event.preventDefault();
  const button = el('key-create');
  button.disabled = true;
  status(el('keys-status'), 'Creating key…');
  try {
    const { key, secret } = await send('/api/keys', 'POST', { label: el('key-label').value });
    el('key-secret').value = secret;
    el('key-secret-box').hidden = false;
    el('key-secret-box').focus();
    el('key-label').value = '';
    status(el('keys-status'), `Created “${key.label}”.`, 'good');
    await loadKeys();
  } catch (error) {
    status(el('keys-status'), error.message, 'block');
    button.disabled = false;
  }
});
el('key-copy').addEventListener('click', async () => {
  const field = el('key-secret');
  try {
    await navigator.clipboard.writeText(field.value);
    el('key-secret-note').textContent = 'Key copied. Store it now; it will not be shown again.';
  } catch {
    field.select();
    el('key-secret-note').textContent = 'Press Ctrl/Cmd+C to copy the selected key.';
  }
});

el('key-usage').append(codeBlock('Use a key', `export EXIT_WINDOW_KEY=ew_live_…
curl -s ${location.origin}/api/exit-plan \\
  -H "authorization: Bearer $EXIT_WINDOW_KEY" \\
  -H 'content-type: application/json' \\
  -d '{"mint":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","sizeUsd":5000}' | jq .verdict`, { caption: 'bash' }));

/* ---------- Account ---------- */
el('settings-sign-out').addEventListener('click', async event => {
  event.currentTarget.disabled = true;
  try {
    await signOut();
    location.assign('/');
  } catch (error) {
    event.currentTarget.disabled = false;
    status(el('settings-notice'), error.message, 'block');
    el('settings-notice').hidden = false;
  }
});

requireSession().then(async state => {
  if (state.mode === 'open') {
    fill(BUILT_IN);
    const notice = el('settings-notice');
    notice.textContent = 'Accounts are not configured on this server (no Supabase sign-in), so there is nowhere to save settings or keys. The app runs open with the built-in defaults.';
    notice.hidden = false;
    el('key-rows').querySelector('td').textContent = 'API keys need accounts.';
    el('settings-sign-out').hidden = true;
    return;
  }
  el('account-address').textContent = walletOf(currentSession()) || 'Solana account';
  try {
    fill((await call('/api/settings')).settings);
    el('settings-save').disabled = false;
    el('settings-reset').disabled = false;
  } catch (error) {
    status(el('settings-status'), error.message, 'block');
  }
  try {
    await loadKeys();
  } catch (error) {
    status(el('keys-status'), error.message, 'block');
  }
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
});
