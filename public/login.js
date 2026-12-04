import './shell.js';
import { ready, safeNext } from './session.js';
import { signInWithSolana } from './wallet-sign-in.js';

/** The sign-in page. `?next=` names the app page to return to; anything outside `/app` falls back to `/app`. */
const el = id => document.getElementById(id);
const next = safeNext(new URLSearchParams(location.search).get('next'));
const button = el('login-button');
const label = el('login-label');
const error = el('login-error');

function fail(message) {
  error.textContent = message;
  error.hidden = false;
}

function describeNext() {
  if (next === '/app') return;
  const target = el('login-next');
  target.textContent = `After signing in you return to ${next.split(/[?#]/)[0]}.`;
  target.hidden = false;
}

ready().then(state => {
  if (state.mode === 'open') {
    label.textContent = 'Open the app';
    el('login-lead').textContent = 'Accounts are not configured on this server, so the app is open without signing in.';
    button.disabled = false;
    button.addEventListener('click', () => location.assign(next));
    return;
  }
  if (state.mode === 'elsewhere') {
    location.replace(new URL(location.pathname + location.search, state.config.siteUrl).href);
    return;
  }
  if (state.session) {
    location.replace(next);
    return;
  }
  describeNext();
  el('login-help').hidden = Boolean(window.phantom?.solana ?? window.solana);
  label.textContent = 'Sign in with Solana';
  button.disabled = false;
  button.addEventListener('click', async () => {
    error.hidden = true;
    button.disabled = true;
    button.dataset.busy = 'true';
    label.textContent = 'Waiting for your wallet…';
    try {
      await signInWithSolana(state.auth);
      location.replace(next);
    } catch (problem) {
      fail(problem.message);
      el('login-help').hidden = Boolean(window.phantom?.solana ?? window.solana);
      button.disabled = false;
      delete button.dataset.busy;
      label.textContent = 'Sign in with Solana';
    }
  });
}, problem => {
  label.textContent = 'Sign-in unavailable';
  fail(problem.message);
});
