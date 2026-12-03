import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PublicError } from '../lib/data.js';
import { buildInsights, getInsights } from '../lib/insights.js';
import { HOUR, MARKETS } from '../public/markets.js';

const fixture = name => JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), 'utf8'));
const jup = MARKETS[0];
const now = Date.parse('2026-12-03T15:57:00Z');
const zerofi = 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW';
const meteora = 'HfgjZDmexhFVD28Vkb1NbQwWeXP3uDcVTLPjSGHmRHhL';
const feeds = {
  [zerofi]: fixture('jup-pool-trades').data.map(trade => trade.attributes),
  [meteora]: fixture('jup-pool-trades-meteora').data.map(trade => trade.attributes),
};
const info = fixture('jup-token-info').data.attributes;

function marketFixture() {
  const latestHourEnd = Math.floor(now / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: 120 }, (_, index) => latestHourEnd - (120 - index) * HOUR);
  return {
    token: jup, provider: 'GeckoTerminal public API', capturedAt: new Date(now).toISOString(), latestHourEnd, timeline,
    hourlyMarks: timeline.map(() => ({ closeUsd: 1, pool: zerofi })),
    pools: [
      { address: zerofi, dex: 'ZeroFi', volumes: timeline.map(() => 8_000), error: null },
      { address: meteora, dex: 'Meteora', volumes: timeline.map(() => 2_000), error: null },
    ],
  };
}

const deps = () => ({
  now,
  loadMarket: async () => marketFixture(),
  loadTrades: async address => feeds[address],
  loadTokenInfo: async () => info,
  loadTopHolders: async () => { throw new PublicError('Top holders require the CoinGecko Analyst plan.', 403); },
});

test('flow uses only the window every tracked feed covers, drops anomalous trades and ranks large sells', async () => {
  let holderCalls = 0;
  const insights = await buildInsights(jup.mint, {
    ...deps(),
    loadTrades: async address => address === zerofi
      ? [...feeds[zerofi], { ...feeds[zerofi][0], is_anomalous: true, volume_in_usd: '999999' }]
      : feeds[address],
    loadTopHolders: async () => { holderCalls++; return []; },
  });
  assert.equal(insights.provider, 'GeckoTerminal public API');
  assert.equal(insights.capturedAt, new Date(now).toISOString());
  const flow = insights.flow24h;
  assert.equal(flow.windowStart, '2026-12-03T15:37:17.000Z');
  assert.equal(flow.windowEnd, new Date(now).toISOString());
  assert.equal(flow.trades, 58);
  assert.equal(flow.anomalousExcluded, 1);
  assert.ok(Math.abs(flow.buyUsd - 578.63) < 0.01);
  assert.ok(Math.abs(flow.sellUsd - 21427.50) < 0.01);
  assert.ok(Math.abs(flow.sellShare - 0.9737) < 0.0001);
  assert.equal(insights.largeSells.length, 5);
  assert.ok(Math.abs(insights.largeSells[0].usd - 9084.86) < 0.01);
  assert.equal(insights.largeSells[0].at, '2026-12-03T15:55:38.000Z');
  assert.match(insights.largeSells[0].tx, /^3M3LVdpaLwte/);
  assert.deepEqual([insights.largeSells[0].pool, insights.largeSells[0].dex], [zerofi, 'ZeroFi']);
  assert.ok(insights.largeSells.every((sell, index) => index === 0 || sell.usd <= insights.largeSells[index - 1].usd));

  assert.deepEqual(insights.token, {
    gtScore: 89.6103896103896, holders: 825267, mintAuthority: false, freezeAuthority: false, top10HolderPct: 64.6396,
  });
  assert.equal(holderCalls, 0);
  assert.ok(Math.abs(insights.concentration.largestPoolShare - 0.8) < 1e-9);
  assert.ok(Math.abs(insights.concentration.hhi - 0.68) < 1e-9);
  assert.ok(Math.abs(insights.sellSideParticipationHint.value - 1 / flow.sellShare) < 0.01);
  assert.match(insights.sellSideParticipationHint.text, /sell/i);

  const codes = insights.warnings.map(warning => warning.code);
  assert.ok(codes.includes('sell_share_high'));
  assert.ok(codes.includes('top10_holders_high'));
  assert.ok(codes.includes('single_pool_dominant'));
  assert.ok(codes.includes('flow_window_short'));
  assert.ok(!codes.includes('mint_authority_active'));
  assert.ok(insights.warnings.every(warning => ['info', 'warn', 'block'].includes(warning.severity) && warning.text.endsWith('.')));
  assert.deepEqual(insights.reasons, {});
});

test('authorities and honeypot flags block, and top holders fall back to the Analyst endpoint', async () => {
  const insights = await buildInsights(jup.mint, {
    ...deps(),
    loadTokenInfo: async () => ({ ...info, mint_authority: 'yes', freeze_authority: 'yes', is_honeypot: true, holders: { count: 10 } }),
    loadTopHolders: async () => Array.from({ length: 10 }, (_, index) => ({ rank: index + 1, percentage: '2.5' })),
  });
  const blocks = insights.warnings.filter(warning => warning.severity === 'block').map(warning => warning.code).sort();
  assert.deepEqual(blocks, ['freeze_authority_active', 'honeypot_flagged', 'mint_authority_active']);
  assert.equal(insights.token.top10HolderPct, 25);
  assert.equal(insights.token.mintAuthority, true);
  assert.ok(!insights.warnings.some(warning => warning.code === 'top10_holders_high'));
});

test('missing feeds, plan-gated token info and absent markets degrade to null groups with reasons', async () => {
  const partial = await buildInsights(jup.mint, {
    ...deps(),
    loadTrades: async address => { if (address === zerofi) throw new PublicError('upstream error', 502); return feeds[address]; },
    loadTokenInfo: async () => { throw new PublicError('rejected', 403); },
  });
  assert.equal(partial.flow24h.windowStart, '2026-12-03T13:52:54.000Z');
  assert.ok(partial.warnings.some(warning => warning.code === 'feed_partial'));
  assert.equal(partial.token, null);
  assert.match(partial.reasons.token, /plan|key/i);

  const dark = await buildInsights(jup.mint, {
    ...deps(),
    loadTrades: async () => { throw new PublicError('limited', 429); },
    loadTokenInfo: async () => { throw new PublicError('missing', 404); },
  });
  assert.equal(dark.flow24h, null);
  assert.equal(dark.largeSells, null);
  assert.equal(dark.sellSideParticipationHint, null);
  assert.ok(dark.warnings.some(warning => warning.code === 'feed_unavailable' && warning.severity === 'info'));
  assert.match(dark.reasons.flow24h, /feed/i);
  assert.match(dark.reasons.token, /token info/i);
  assert.ok(dark.concentration);

  await assert.rejects(buildInsights(jup.mint, { ...deps(), loadMarket: async () => { throw new PublicError('No pools.', 422); } }), /No pools/);
  const unavailable = await getInsights(jup.mint, { ...deps(), loadMarket: async () => { throw new PublicError('No pools.', 422); } });
  assert.equal(unavailable.flow24h, null);
  assert.equal(unavailable.concentration, null);
  assert.equal(unavailable.reasons.concentration, 'No pools.');
  assert.ok(unavailable.warnings.some(warning => warning.code === 'feed_unavailable'));
  await assert.rejects(getInsights('not-a-mint'), /Solana token mint/);
});

test('feeds longer than a day are capped to the last 24 hours', async () => {
  const dayAgo = new Date(now - 24 * 3600_000 - 60_000).toISOString();
  const stale = { ...feeds[zerofi][0], block_timestamp: dayAgo, volume_in_usd: '500000' };
  const insights = await buildInsights(jup.mint, {
    ...deps(),
    loadTrades: async address => address === zerofi ? [...feeds[zerofi], stale] : [...feeds[meteora], stale],
  });
  assert.equal(insights.flow24h.windowStart, new Date(now - 24 * 3600_000).toISOString());
  assert.equal(insights.flow24h.trades, feeds[zerofi].length + feeds[meteora].length);
  assert.ok(!insights.warnings.some(warning => warning.code === 'flow_window_short'));
});

test('discovery keeps tokens over $50k TVL whose largest pool carries more than 70% of volume', async () => {
  const { rankDominantPools, discoverLongTail } = await import('../lib/insights.js');
  const page = fixture('megafilter-solana');
  const ranked = rankDominantPools([page]);
  assert.deepEqual(ranked.map(token => token.symbol), ['WIF']);
  assert.equal(ranked[0].poolCount, 2);
  assert.ok(ranked[0].largestPoolShare > 0.7 && ranked[0].largestPoolShare < 0.8);
  assert.equal(ranked[0].largestPool.dex, 'ZeroFi');
  assert.equal(ranked[0].pools, undefined);
  let pages = 0;
  const result = await discoverLongTail({ loadPage: async () => { pages++; return page; }, pages: 2 });
  assert.equal(pages, 2);
  assert.equal(result.network, 'solana');
  assert.equal(result.tokens[0].mint, 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm');
  assert.equal(result.criteria.minTvlUsd, 50_000);
});

test('a rate-limited feed stops further feed requests and such insights are only cached briefly', async () => {
  const requested = [];
  let clock = now;
  const limited = {
    ...deps(),
    clock: () => clock,
    loadTrades: async address => {
      requested.push(address);
      throw new PublicError('GeckoTerminal public API is rate limited.', 429, { retryAfter: 0 });
    },
  };
  const wif = MARKETS[1].mint;
  const first = await getInsights(wif, limited);
  assert.equal(first.flow24h, null);
  assert.deepEqual(requested, [zerofi]);
  await getInsights(wif, limited);
  assert.deepEqual(requested, [zerofi]);
  clock += 61_000;
  await getInsights(wif, limited);
  assert.deepEqual(requested, [zerofi, zerofi]);
  const other = await buildInsights(jup.mint, {
    ...deps(),
    loadTrades: async address => { if (address === zerofi) throw new PublicError('down', 502); return feeds[address]; },
  });
  assert.equal(other.flow24h.windowStart, '2026-12-03T13:52:54.000Z');
});
