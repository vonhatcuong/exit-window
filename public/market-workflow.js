import { marketPath } from './markets.js';
import { createWatchAuth, signInWithSolana } from './wallet-sign-in.js';

const el = id => document.getElementById(id);
const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2 });
const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumSignificantDigits: 5 });
const usdc = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const utc = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC',
});
const money = value => value == null ? '—' : usd.format(value);
const timestamp = value => value ? `${utc.format(new Date(value))} UTC` : '—';
const gap = value => value == null ? '—' : `${(value / 100).toFixed(2)}%`;
const quoteTime = value => value ? `${new Date(value).toISOString().slice(11, 19)} UTC` : '—';

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}

async function request(path, options) {
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Request could not be completed.');
  return result;
}

function post(path, payload = {}, headers = {}) {
  return request(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(payload),
  });
}

function watchInsight(label, value, description, state) {
  const card = node('div', undefined, 'watch-insight');
  card.dataset.state = state;
  card.append(node('span', label), node('strong', value), node('p', description, 'muted'));
  return card;
}

export function createMarketWorkflow() {
  let context = null;
  let ladderRequest;
  let watchRequest;
  let watchPayload = '';
  let watchSaving = false;
  let authReady;
  let auth;
  let signInPending;
  let session;
  let legacySite;
  let canImport = false;

  function watchHeaders() {
    return session ? { authorization: `Bearer ${session.access_token}` } : {};
  }

  function updateAccountButtons() {
    const menu = el('account-menu');
    const button = el('account-sign-in');
    const summary = el('account-summary');
    el('account-control').hidden = !auth && !legacySite;
    button.hidden = !!session;
    menu.hidden = !session;
    if (!session) menu.open = false;
    const user = session?.user;
    const address = user?.user_metadata?.address ??
      user?.identities?.find(identity => identity.provider === 'web3')?.identity_data?.address;
    const wallet = typeof address === 'string' && address.length >= 32 ? address : '';
    summary.textContent = wallet ? `${wallet.slice(0, 4)}…${wallet.slice(-4)}` : 'Account';
    if (wallet) summary.setAttribute('aria-label', `Connected wallet ${wallet}`);
    else summary.removeAttribute('aria-label');
    el('account-wallet').textContent = wallet || 'Solana account';
    el('import-watches').hidden = !session || !canImport;
    el('save-watch').textContent = legacySite ? 'Open Exit Window' : 'Start watching';
  }

  function signInAccount() {
    const button = el('account-sign-in');
    if (!signInPending) {
      button.disabled = true;
      button.textContent = 'Signing in…';
      signInPending = signInWithSolana(auth).then(setSession).finally(() => {
        signInPending = undefined;
        button.disabled = false;
        button.textContent = 'Sign in';
      });
    }
    return signInPending;
  }

  function setSession(next) {
    const changed = session?.user.id !== next?.user.id;
    session = next;
    updateAccountButtons();
    if (changed) {
      watchRequest?.abort();
      watchPayload = '';
      el('watch-list').replaceChildren();
      el('watch-key').value = '';
      el('watch-key-panel').hidden = true;
      setTimeout(() => refreshWatches(), 0);
    }
  }

  function prepareWatchAuth() {
    authReady ??= request('/api/auth/config').then(async config => {
      if (!config) return;
      if (config.siteUrl && config.siteUrl !== location.origin) {
        legacySite = config.siteUrl;
        updateAccountButtons();
        return;
      }
      canImport = config.canImport;
      auth = await createWatchAuth(config);
      const { data, error } = await auth.getSession();
      if (error) throw error;
      setSession(data.session);
      auth.onAuthStateChange((_event, next) => setSession(next));
    }).catch(error => {
      authReady = undefined;
      throw error;
    });
    return authReady;
  }


  function resetLadder() {
    ladderRequest?.abort();
    ladderRequest = undefined;
    el('ladder-results').hidden = true;
    el('ladder-status').textContent = context?.size === null ? 'Enter a position value to get quotes.' : '';
    el('load-ladder').textContent = 'Get Jupiter quotes';
    el('load-ladder').disabled = !context || context.size === null;
  }

  function clear() {
    context = null;
    resetLadder();
    watchRequest?.abort();
    watchPayload = '';
    el('ladder-panel').hidden = true;
    el('watch-panel').hidden = true;
    el('section-nav').hidden = true;
    el('market-overview').hidden = true;
    el('watch-status').textContent = '';
    el('watch-key').value = '';
    el('watch-key-panel').hidden = true;
    el('watch-list').replaceChildren();
  }

  function update({ market, size, share, decision }) {
    const mintChanged = context?.mint !== market.token.mint;
    if (mintChanged) clear();
    const positionChanged = mintChanged || context.size !== size;
    context = { mint: market.token.mint, symbol: market.token.symbol, size, share };
    if (positionChanged) resetLadder();

    const token = market.token;
    document.title = `${token.symbol} / USDC · Exit Window`;
    const source = decision?.source;
    const freshness = !source ? 'History unavailable' : source.fromSavedSnapshot ? 'Saved snapshot through'
      : source.needsRefresh ? 'Stale candles through' : source.missingPools ? 'Partial data through' : 'Candles through';
    const largest = decision?.removedPool;
    el('market-name').textContent = token.name && token.name !== token.symbol ? `${token.name} · ${token.symbol}` : token.symbol;
    const address = el('market-address');
    address.textContent = `${token.mint.slice(0, 7)}…${token.mint.slice(-5)}`;
    address.title = token.mint;
    address.href = `https://explorer.solana.com/address/${token.mint}`;
    el('market-emblem').textContent = token.symbol.slice(0, 4);
    const image = el('market-image');
    if (token.image && image.getAttribute('src') !== token.image) {
      image.src = token.image;
      image.hidden = false;
    } else if (!token.image) {
      image.hidden = true;
    }
    el('market-price').textContent = token.price > 0 ? price.format(token.price) : '—';
    el('market-concentration').textContent = largest?.volumeShare != null
      ? `${largest.dex} · ${Math.round(largest.volumeShare * 100)}%` : '—';
    el('market-freshness').textContent = freshness;
    const observed = el('market-candle-time');
    observed.textContent = timestamp(source?.latestCandleEnd);
    observed.parentElement.dataset.quality = !source || source.needsRefresh || source.missingPools ? 'limited' : 'current';
    el('share-market').textContent = 'Copy market link';
    el('section-nav').querySelector('[href="#sizing-panel"]').hidden = !decision;
    el('section-nav').hidden = false;
    el('market-overview').hidden = false;
    el('ladder-panel').hidden = false;
    el('watch-panel').hidden = false;
    el('save-watch').disabled = context.size === null || watchSaving;
    const window = decision?.targetWindow;
    const comparable = decision && decision.stressedBudgetUsd !== null;
    el('ladder-history-cards').hidden = !comparable;
    el('ladder-history').textContent = !decision ? 'Historical capacity is unavailable for this market.'
      : comparable ? '' : `${window.hours}h P10 · ${decision.reason}`;
    if (comparable) {
      el('ladder-base-label').textContent = `${window.hours}h baseline P10`;
      el('ladder-base').textContent = money(window.baselineP10Usd);
      el('ladder-outage-label').textContent = `${window.hours}h outage P10`;
      el('ladder-outage').textContent = money(window.outageP10Usd);
    }
    el('watch-caption').textContent = size === null ? 'Enter a position size to save a plan.'
      : `Monitor ${money(size)} of ${context.symbol} at ${(share * 100).toFixed(0)}% volume participation.`;
    if (mintChanged) refreshWatches(true);
  }

  async function refreshWatches(showError = false) {
    if (!context) return;
    watchRequest?.abort();
    const controller = new AbortController();
    watchRequest = controller;
    try {
      await prepareWatchAuth();
      if (controller.signal.aborted) return;
      const { watches } = await request(`/api/watches?${new URLSearchParams({ mint: context.mint })}`, {
        signal: controller.signal, headers: watchHeaders(),
      });
      if (controller.signal.aborted) return;
      const payload = JSON.stringify(watches);
      if (payload === watchPayload) return;
      watchPayload = payload;
      renderWatches(watches);
    } catch (error) {
      if (showError && !controller.signal.aborted) el('watch-status').textContent = error.message;
    }
  }

  function showKey(key) {
    el('watch-key').value = key;
    el('watch-key-panel').hidden = false;
  }

  function renderWatches(watches) {
    const labels = {
      pending: 'Pending check', alert: 'Alert', within_limits: 'Within limits',
      data_unavailable: 'Data unavailable', stopped: 'Stopped',
    };
    const cards = watches.map(watch => {
      const article = node('article', undefined, 'watch-entry');
      article.dataset.watchId = watch.id;
      const head = node('div', undefined, 'watch-entry-head');
      const state = watch.active ? watch.lastCheck?.status ?? 'pending' : 'stopped';
      const badge = node('span', labels[state], 'data-range watch-state');
      badge.dataset.status = state;
      head.append(node('h3', `${money(watch.plan.positionUsd)} in ${watch.plan.horizonHours}h`), badge);
      article.append(head);
      if (watch.lastCheck) {
        const check = watch.lastCheck;
        const cap = check.capacity;
        const quote = check.quote;
        const checks = node('div', undefined, 'watch-insights');
        checks.append(
          watchInsight('Outage P10', money(cap.p10Usd),
            `${cap.reason}${cap.removedPool ? ` ${cap.removedPool.dex} offline.` : ''}${cap.latestCandleEnd ? ` Candles through ${timestamp(cap.latestCandleEnd)}.` : ''}`, cap.status),
          watchInsight('Quote gap', quote.status === 'disabled' ? 'Capacity only' : gap(quote.gapBps),
            `${quote.thresholdBps != null ? `Limit ${gap(quote.thresholdBps)}. ` : ''}${quote.reason}${quote.referenceSizeUsd != null ? ` Compared with ${money(quote.referenceSizeUsd)}.` : ''}${quote.quoteAt ? ` Quoted ${quoteTime(quote.quoteAt)}.` : ''}`, quote.status),
        );
        article.append(checks, node('p', `Checked ${timestamp(check.checkedAt)}${watch.active ? ` · Next check ${timestamp(watch.nextCheckAt)}` : ''}`, 'muted workflow-note'));
      } else article.append(node('p', 'Waiting for the first check.', 'muted workflow-note'));
      if (watch.events.length) {
        const log = node('details', undefined, 'workflow-note');
        log.append(node('summary', `Recent alerts and recoveries (${watch.events.length})`));
        const list = node('ul', undefined, 'muted');
        list.append(...watch.events.map(event => node('li',
          `${timestamp(event.at)} · ${event.rule === 'capacity' ? 'Capacity' : 'Quote gap'} ${event.type === 'recovered' ? 'recovered' : 'crossed threshold'}. ${event.details.reason}`)));
        log.append(list);
        article.append(log);
      }
      if (watch.active) {
        const actions = node('div', undefined, 'watch-entry-actions');
        for (const [action, label] of [['key', 'Issue new MCP key'], ['stop', 'Stop watch']]) {
          const button = node('button', label, 'button quiet small');
          button.type = 'button';
          button.addEventListener('click', async () => {
            button.disabled = true;
            const owner = session?.user.id;
            try {
              const result = await post(`/api/watches/${watch.id}/${action}`, {}, watchHeaders());
              if (context?.mint !== watch.plan.mint || owner !== session?.user.id) return;
              if (result.key) showKey(result.key);
              else {
                el('watch-key').value = '';
                el('watch-key-panel').hidden = true;
              }
              el('watch-status').textContent = action === 'stop' ? 'Watch stopped.' : 'New MCP key issued.';
              await refreshWatches();
            } catch (error) {
              if (context?.mint === watch.plan.mint) el('watch-status').textContent = error.message;
            } finally {
              button.disabled = false;
            }
          });
          actions.append(button);
        }
        article.append(actions);
      }
      return article;
    });
    el('watch-list').replaceChildren(...cards);
  }

  el('share-market').addEventListener('click', async () => {
    if (!context) return;
    const url = new URL(marketPath(context.mint), window.location.origin);
    try {
      await navigator.clipboard.writeText(url.href);
      el('share-market').textContent = 'Market link copied';
    } catch {
      el('share-market').textContent = 'Copy the URL in your address bar';
    }
  });

  el('load-ladder').addEventListener('click', async () => {
    if (!context || context.size === null) return;
    const controller = new AbortController();
    ladderRequest = controller;
    const button = el('load-ladder');
    button.disabled = true;
    button.textContent = 'Getting quotes…';
    el('ladder-status').textContent = '';
    el('ladder-results').hidden = true;
    try {
      const result = await request(`/api/ladder?${new URLSearchParams({ mint: context.mint, size: context.size })}`,
        { signal: controller.signal });
      if (controller.signal.aborted) return;
      const rows = result.samples.map(sample => {
        const row = node('tr');
        row.dataset.target = String(sample.sizeUsd === result.positionUsd);
        const quote = sample.quote;
        const isReference = sample.sizeUsd === result.referenceSizeUsd;
        const gapCell = node('td', isReference && quote ? 'Reference' : gap(sample.gapBps));
        if (sample.gapBps > 0.01) gapCell.dataset.quality = 'worse';
        row.append(node('td', money(sample.sizeUsd)),
          node('td', quote ? usdc.format(quote.outputUsdc) : '—'),
          gapCell,
          node('td', quote ? quote.venues.join(', ') || 'Jupiter' : sample.error),
          node('td', quoteTime(quote?.receivedAt)));
        return row;
      });
      el('ladder-rows').replaceChildren(...rows);
      el('ladder-results').hidden = false;
      el('ladder-status').textContent = result.referenceSizeUsd === null
        ? 'Quote comparison starts above the $100 minimum.'
        : `Gap compares each quote’s USDC per token against the ${money(result.referenceSizeUsd)} order. Estimates can change as routes update.`;
    } catch (error) {
      if (!controller.signal.aborted) el('ladder-status').textContent = error.message;
    } finally {
      if (ladderRequest === controller) {
        ladderRequest = undefined;
        button.disabled = false;
        button.textContent = 'Refresh Jupiter quotes';
      }
    }
  });

  el('watch-form').addEventListener('submit', async event => {
    event.preventDefault();
    if (!context || context.size === null || watchSaving) return;
    const { mint, size, share } = context;
    const tolerance = el('watch-tolerance');
    const plan = {
      mint, positionUsd: size, participationPct: Math.round(share * 100),
      horizonHours: Number(el('watch-horizon').value),
      maxGapBps: tolerance.value ? Math.round(tolerance.valueAsNumber * 100) : null,
    };
    watchSaving = true;
    el('save-watch').disabled = true;
    el('watch-sign-out').disabled = true;
    try {
      await prepareWatchAuth();
      if (legacySite) {
        location.assign(new URL(marketPath(mint), legacySite).href);
        return;
      }
      if (auth && !session) {
        el('watch-status').textContent = 'Confirm sign-in in your wallet…';
        await signInAccount();
      }
      const owner = session?.user.id;
      el('watch-status').textContent = 'Saving watch…';
      const result = await post('/api/watches', plan, watchHeaders());
      if (context?.mint !== mint || owner !== session?.user.id) return;
      showKey(result.key);
      el('watch-status').textContent = 'Watch started. The first check runs in the background.';
      await refreshWatches();
    } catch (error) {
      if (context?.mint === mint) el('watch-status').textContent = error.message;
    } finally {
      watchSaving = false;
      el('save-watch').disabled = !context || context.size === null;
      el('watch-sign-out').disabled = false;
    }
  });

  el('account-sign-in').addEventListener('click', async () => {
    if (legacySite) {
      location.assign(new URL(location.pathname, legacySite).href);
      return;
    }
    el('account-status').textContent = '';
    try {
      await signInAccount();
      el('account-summary').focus();
    } catch (error) {
      el('account-status').textContent = error.message;
    }
  });

  const accountMenu = el('account-menu');
  accountMenu.addEventListener('toggle', () => {
    if (accountMenu.open) el('account-status').textContent = '';
  });
  document.addEventListener('pointerdown', event => {
    if (accountMenu.open && !accountMenu.contains(event.target)) accountMenu.open = false;
  });
  accountMenu.addEventListener('keydown', event => {
    if (event.key === 'Escape' && accountMenu.open) {
      accountMenu.open = false;
      el('account-summary').focus();
    }
  });

  el('watch-sign-out').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const { error } = await auth.signOut({ scope: 'local' });
      if (error) throw error;
      setSession(null);
      el('account-sign-in').focus();
    } catch (error) {
      accountMenu.open = false;
      el('account-status').textContent = error.message;
      el('account-summary').focus();
    } finally {
      button.disabled = false;
    }
  });

  el('import-watches').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    accountMenu.open = false;
    el('account-summary').focus();
    try {
      const { imported } = await post('/api/watches/import', {}, watchHeaders());
      canImport = false;
      updateAccountButtons();
      el('account-status').textContent = imported ? 'Browser watches imported.' : 'No browser watches to import.';
      await refreshWatches();
    } catch (error) {
      el('account-status').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });

  el('copy-watch-key').addEventListener('click', async () => {
    const key = el('watch-key');
    try {
      await navigator.clipboard.writeText(key.value);
      el('watch-status').textContent = 'MCP key copied.';
    } catch {
      key.select();
    }
  });
  el('market-image').addEventListener('error', event => { event.target.hidden = true; });
  prepareWatchAuth().catch(error => {
    el('account-control').hidden = false;
    el('account-status').textContent = error.message;
  });
  setInterval(() => {
    if (document.visibilityState === 'visible') refreshWatches();
  }, 10_000);

  return { clear, update };
}
