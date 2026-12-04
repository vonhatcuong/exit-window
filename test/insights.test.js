import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PublicError, uniqueTrades } from '../lib/data.js';
import { buildInsights, getInsights, largeTradeFloor } from '../lib/insights.js';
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
  assert.deepEqual(Object.keys(insights.reasons).sort(), ['holdersTrend', 'impact', 'stampede', 'topTraders']);
  assert.match(insights.reasons.topTraders, /Analyst key/);
  assert.equal(insights.topTraders, null);
  assert.equal(insights.impact, null);
  assert.equal(insights.flow24h.coverage.complete, false);
  assert.equal(insights.flow24h.buckets.length, 24);
  assert.equal(insights.largeSells[0].trader.length > 30, true);
  assert.deepEqual(insights.attribution, { text: 'Data by GeckoTerminal', url: 'https://www.geckoterminal.com/' });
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

const range = fixture('jup-trades-range');
const rangeNow = Date.parse(range.meta.to);
const analystDeps = () => ({
  ...deps(),
  now: rangeNow,
  analyst: true,
  loadMarket: async () => ({ ...marketFixture(), provider: 'CoinGecko API · Pro' }),
  loadTradesRange: async (address, { maxPages }) => {
    const pages = range.pools[address].slice(0, maxPages);
    return { trades: pages.flatMap(page => page.data.map(row => ({ ...row.attributes, pool_address: address }))), pages: pages.length, exhausted: !pages.at(-1).meta.next_cursor };
  },
  loadTopTraders: async () => fixture('jup-top-traders').data.attributes.traders,
  loadHoldersChart: async () => fixture('jup-holders-chart').data.attributes.token_holders_list,
});

test('with the Analyst key, flow comes from trades/range with hourly buckets, honest coverage, top traders, holders and impact', async () => {
  const insights = await buildInsights(jup.mint, analystDeps());
  assert.equal(insights.provider, 'CoinGecko API · Pro');
  assert.deepEqual(insights.attribution, { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' });
  const flow = insights.flow24h;
  // ZeroFi only has one of eight pages in the fixture, so the window is pinned to its oldest trade.
  assert.equal(flow.coverage.complete, false);
  assert.equal(flow.coverage.pools, 2);
  assert.match(flow.coverage.note, /^Fetched the last [\d,]+ trades, covering \d\d:\d\d–\d\d:\d\d UTC\.$/);
  assert.equal(flow.windowStart, '2026-12-04T01:00:04.000Z');
  assert.equal(flow.buckets.length, 24);
  assert.ok(flow.buckets.every((bucket, index) => index === 0 || Date.parse(bucket.hourStart) - Date.parse(flow.buckets[index - 1].hourStart) === 3600_000));
  assert.equal(flow.buckets.reduce((sum, bucket) => sum + bucket.trades, 0), flow.trades);
  assert.equal(flow.coverage.tradesFetched, flow.trades);
  assert.ok(insights.largeSells.every(sell => sell.trader && sell.tx && sell.pool));
  assert.equal(insights.topTraders.scope, 'all-time');
  assert.equal(insights.topTraders.items.length, 10);
  assert.equal(insights.topTraders.items[0].address, 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf');
  assert.equal(insights.topTraders.items[0].botLike, true);
  assert.ok(insights.topTraders.sellDominance.top1 > 0 && insights.topTraders.sellDominance.top1 <= insights.topTraders.sellDominance.top3);
  assert.equal(insights.holdersTrend.days, 7);
  assert.ok(insights.holdersTrend.points.length <= 50);
  assert.equal(insights.holdersTrend.current, 825259);
  assert.equal(insights.holdersTrend.direction, 'flat');
  assert.equal(insights.impact, null);
  assert.match(insights.reasons.impact, /net-selling minutes/);
  assert.equal(insights.stampede, null);
  assert.match(insights.reasons.stampede, /flow buckets/);
  const codes = insights.warnings.map(warning => warning.code);
  assert.ok(codes.includes('FLOW_COVERAGE_PARTIAL'));
  assert.ok(!codes.includes('flow_window_short'));
  assert.ok(!codes.includes('SELL_DOMINANCE_HIGH') && !codes.includes('HOLDERS_FALLING'));

  const meteora = 'HfgjZDmexhFVD28Vkb1NbQwWeXP3uDcVTLPjSGHmRHhL';
  const complete = await buildInsights(jup.mint, {
    ...analystDeps(),
    loadMarket: async () => ({ ...marketFixture(), provider: 'CoinGecko API · Pro', pools: marketFixture().pools.filter(pool => pool.address === meteora) }),
  });
  assert.equal(complete.flow24h.coverage.complete, true);
  assert.equal(complete.flow24h.coverage.note, null);
  assert.equal(complete.flow24h.windowStart, new Date(rangeNow - 24 * 3600_000).toISOString());
  assert.ok(complete.impact.lambdaPctPerKUsd > 0);
  assert.equal(complete.impact.capacityForBudgetUsd, null);
  assert.ok(['calm', 'elevated', 'stampede'].includes(complete.stampede.level));
  assert.ok(!complete.warnings.some(warning => warning.code === 'FLOW_COVERAGE_PARTIAL'));
});

test('a dropped Analyst call is retried once, and a client error is not', async () => {
  const base = analystDeps();
  let traders = 0;
  let holders = 0;
  const insights = await buildInsights(jup.mint, {
    ...base, retryDelayMs: 0,
    loadTopTraders: async mint => {
      if (++traders === 1) throw new PublicError('CoinGecko API · Pro could not be reached. Try again shortly.');
      return base.loadTopTraders(mint);
    },
    loadHoldersChart: async () => {
      holders++;
      throw new PublicError('CoinGecko has no holder chart for this token.', 404);
    },
  });
  assert.equal(traders, 2);
  assert.equal(insights.topTraders.items.length, 10);
  assert.equal(insights.reasons.topTraders, undefined);
  assert.equal(holders, 1);
  assert.equal(insights.holdersTrend, null);
  assert.match(insights.reasons.holdersTrend, /no holder chart/);
});

test('large trades come from a size-floored range call that reaches the full day, and repeated swap rows count once', async () => {
  const calls = [];
  const base = analystDeps();
  const insights = await buildInsights(jup.mint, {
    ...base,
    loadTradesRange: async (address, options) => {
      calls.push(options);
      const feed = await base.loadTradesRange(address, options);
      // The floored call is exhausted: few trades clear the floor, so one page covers the day.
      return options.minUsd ? { ...feed, trades: feed.trades.filter(trade => Number(trade.volume_in_usd) >= options.minUsd), exhausted: true } : feed;
    },
  });
  const floor = largeTradeFloor(marketFixture());
  assert.ok(floor >= 250 && floor <= 5000);
  assert.equal(Number(floor.toPrecision(2)), floor);
  assert.deepEqual([...new Set(calls.map(call => call.minUsd))].sort(), [floor, null].sort());
  assert.ok(calls.filter(call => call.minUsd).every(call => call.maxPages === 3));
  const large = insights.largeFlow24h;
  assert.equal(large.minUsd, floor);
  assert.equal(large.complete, true);
  assert.equal(large.buckets.length, 24);
  assert.equal(large.buckets.reduce((sum, bucket) => sum + bucket.trades, 0), large.trades);
  assert.ok(large.trades > 0 && large.trades < insights.flow24h.trades);
  assert.deepEqual(insights.largeSellsWindow, { windowStart: large.windowStart, windowEnd: large.windowEnd, complete: true, minUsd: floor });
  assert.ok(insights.largeSells.every(sell => sell.usd >= floor));
  // The full feed is partial here, so the flow card gets buckets finer than an hour or none at all.
  const detail = insights.flow24h.detail;
  assert.ok(detail === null || (detail.bucketMinutes < 60 && detail.buckets.reduce((sum, bucket) => sum + bucket.trades, 0) === insights.flow24h.trades));

  const row = (id, tx, usd, from = 'JUP') => ({ id, attributes: { tx_hash: tx, from_token_address: from, volume_in_usd: usd } });
  const seen = new Set();
  assert.equal(uniqueTrades([row('a', 'tx1', '214.28'), row('b', 'tx1', '214.28'), row('c', 'tx1', '99.1'), row('d', 'tx1', '214.28', 'USDC'), { id: 'e' }], seen).length, 3);
  assert.equal(uniqueTrades([row('f', 'tx1', '214.28')], seen).length, 0);
});

test('dominant sellers, falling holders and failed Analyst calls produce the new warnings and reasons', async () => {
  const traders = fixture('jup-top-traders').data.attributes.traders;
  const falling = fixture('jup-holders-chart').data.attributes.token_holders_list.map(([at, count], index, all) => [at, index === all.length - 1 ? Math.round(count * 0.9) : count]);
  const insights = await buildInsights(jup.mint, {
    ...analystDeps(),
    loadTopTraders: async () => traders.map((trader, index) => ({ ...trader, total_sell_usd: index === 0 ? '9000000' : '100000' })),
    loadHoldersChart: async () => falling,
  });
  const codes = insights.warnings.map(warning => warning.code);
  assert.ok(codes.includes('SELL_DOMINANCE_HIGH'));
  assert.ok(codes.includes('HOLDERS_FALLING'));
  assert.ok(insights.topTraders.sellDominance.top1 > 0.9);
  assert.equal(insights.holdersTrend.direction, 'down');
  assert.ok(insights.holdersTrend.changePct <= -5);
  assert.equal(insights.stampede, null);

  const failed = await buildInsights(jup.mint, {
    ...analystDeps(),
    loadTopTraders: async () => { throw new PublicError('Top traders are rate limited.', 429); },
    loadHoldersChart: async () => { throw new PublicError('Holder chart unavailable.', 502); },
    loadTradesRange: async () => { throw new PublicError('Range feed down.', 502); },
  });
  assert.equal(failed.topTraders, null);
  assert.equal(failed.holdersTrend, null);
  assert.equal(failed.flow24h, null);
  assert.match(failed.reasons.topTraders, /rate limited/);
  assert.match(failed.reasons.holdersTrend, /unavailable/);
  assert.match(failed.reasons.flow24h, /Range feed down/);
  assert.match(failed.reasons.impact, /unavailable/);
});
