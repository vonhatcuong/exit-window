import { once } from 'node:events';
import { createServer } from 'node:http';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createExitMcp } from '../lib/mcp.js';
import { handleMcp } from '../lib/mcp-http.js';
import { assessExit, compareExitScenarios } from '../public/decision.js';
import { HOUR, MARKETS } from '../public/markets.js';

const input = { size: 1500, share: 0.05, hours: 6 };
const jup = MARKETS.find(market => market.symbol === 'JUP');

function marketFixture() {
  const latestHourEnd = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  const timeline = Array.from({ length: 120 }, (_, index) => latestHourEnd - (120 - index) * HOUR);
  return {
    token: jup,
    provider: 'GeckoTerminal public API',
    capturedAt: new Date().toISOString(),
    latestHourEnd,
    timeline,
    hourlyMarks: timeline.map(() => ({ closeUsd: 1, pool: 'largest' })),
    pools: [
      { address: 'largest', dex: 'Orca', volumes: timeline.map(() => 8_000) },
      { address: 'smaller', dex: 'Meteora', volumes: timeline.map(() => 2_000) },
    ],
  };
}

test('decision sizes a position against baseline and outage evidence', () => {
  const market = marketFixture();
  const decision = assessExit(market, input);
  assert.equal(decision.status, 'pool_dependent');
  assert.equal(decision.targetWindow.baselineP10Usd, 3000);
  assert.equal(decision.targetWindow.outageP10Usd, 600);
  assert.equal(decision.stressedBudgetUsd, 600);
  assert.equal(decision.shortfallUsd, 900);
  assert.equal(decision.earliestStressFitHours, 24);
  assert.equal(decision.removedPool.volumeShare, 0.8);
  assert.equal(assessExit(market, { ...input, hours: 24 }).status, 'fits_under_stress');
  assert.equal(assessExit(market, { ...input, size: 3500 }).status, 'reduce_size_or_extend_window');
});

test('decision withholds a budget for stale snapshots and missing pools', () => {
  const market = marketFixture();
  const snapshot = assessExit({ ...market, isSnapshot: true }, input);
  assert.equal(snapshot.status, 'refresh_data');
  assert.equal(snapshot.stressedBudgetUsd, null);
  assert.equal(snapshot.earliestStressFitHours, null);
  assert.equal(assessExit({ ...market, latestHourEnd: market.latestHourEnd - 7 * HOUR }, input).status, 'refresh_data');
  market.pools[0].volumes.fill(null);
  const missing = assessExit(market, input);
  assert.equal(missing.status, 'insufficient_data');
  assert.equal(missing.stressedBudgetUsd, null);
  assert.equal(missing.source.missingPools, 1);
});

test('baseline and outage use matching observation periods', () => {
  const market = marketFixture();
  market.pools[0].volumes[50] = null;
  const { baseline, outage } = compareExitScenarios(market, input);
  for (const [i, base] of baseline.horizons.entries()) {
    const stress = outage.horizons[i];
    assert.equal(base.coverage, stress.coverage);
    assert.equal(base.samples, stress.samples);
    assert.ok(stress.series.every((point, index) => {
      const other = base.series[index];
      return other.value === null ? point.value === null : point.value <= other.value;
    }));
  }
});

test('MCP exposes read-only tools with structured answers and validated arguments', async t => {
  const calls = [];
  const server = createExitMcp({
    loadMarket: async mint => {
      calls.push(['market', mint]);
      return marketFixture();
    },
    loadQuote: async (mint, size) => {
      calls.push(['quote', mint, size]);
      return { outputUsdc: 1488.12, receivedAt: new Date().toISOString(), venues: ['Orca'], units: 12, mark: 125 };
    },
    loadLadder: async (mint, size) => {
      calls.push(['ladder', mint, size]);
      return { mint, positionUsd: size, samples: [] };
    },
    loadInsights: async mint => {
      calls.push(['insights', mint]);
      return { flow24h: { sellShare: 0.7 }, warnings: [{ code: 'sell_share_high', severity: 'warn', text: 'Sells dominate.' }] };
    },
    loadExitPlan: async (mint, options) => {
      calls.push(['plan', mint, options.sizeUsd, options.maxLossPct]);
      return { mint, verdict: 'fits', exitScore: { value: 80, band: 'open' } };
    },
    loadExecutionReport: async (wallet, options) => {
      calls.push(['report', wallet, options.mint, options.days]);
      return { wallet, trades: [], totals: { sells: 0 } };
    },
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'exit-window-test', version: '1.0.0' });
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'assess_exit_position', 'list_exit_markets', 'plan_exit', 'quote_exit_ladder', 'quote_exit_route', 'size_exit_position', 'token_exit_insights', 'wallet_execution_report',
  ]);
  assert.ok(tools.every(tool => tool.annotations.readOnlyHint));

  const market = await client.callTool({ name: 'list_exit_markets' });
  assert.ok(market.structuredContent.markets.some(token => token.symbol === 'JUP'));
  const decision = await client.callTool({
    name: 'assess_exit_position',
    arguments: { token: 'jup', positionUsd: 1500, participationPct: 5, horizonHours: 6 },
  });
  assert.equal(decision.structuredContent.status, 'pool_dependent');
  assert.equal(decision.structuredContent.sources.pools.length, 2);
  assert.deepEqual(JSON.parse(decision.content[0].text), decision.structuredContent);
  const quote = await client.callTool({
    name: 'quote_exit_route',
    arguments: { token: jup.mint, positionUsd: 1500 },
  });
  assert.equal(quote.structuredContent.outputUsdc, 1488.12);
  assert.equal(quote.structuredContent.readOnly, true);
  const ladder = await client.callTool({ name: 'quote_exit_ladder', arguments: { token: 'JUP', positionUsd: 1500 } });
  assert.deepEqual(ladder.structuredContent, { mint: jup.mint, positionUsd: 1500, samples: [] });
  const sizing = await client.callTool({
    name: 'size_exit_position',
    arguments: { token: 'JUP', lossBudgetUsd: 1, costBps: 100, participationPct: 5, horizonHours: 6 },
  });
  assert.equal(sizing.structuredContent.status, 'ready');
  assert.equal(sizing.structuredContent.outage.p10SizeUsd, 100);
  assert.equal(sizing.structuredContent.replay.rows, undefined);
  assert.equal(sizing.structuredContent.input.positionUsd, null);
  const invalid = await client.callTool({
    name: 'assess_exit_position',
    arguments: { token: 'JUP', positionUsd: 1500, participationPct: 5, horizonHours: 12 },
  });
  assert.equal(invalid.isError, true);
  const insights = await client.callTool({ name: 'token_exit_insights', arguments: { token: 'JUP' } });
  assert.equal(insights.structuredContent.flow24h.sellShare, 0.7);
  assert.equal(insights.structuredContent.warnings[0].code, 'sell_share_high');
  assert.equal(insights.structuredContent.network, 'solana');
  assert.match(insights.structuredContent.sources.attribution, /GeckoTerminal|CoinGecko/);
  const plan = await client.callTool({ name: 'plan_exit', arguments: { token: 'JUP', positionUsd: 5000 } });
  assert.equal(plan.structuredContent.verdict, 'fits');
  const custom = await client.callTool({ name: 'plan_exit', arguments: { token: jup.mint, positionUsd: 2500, maxLossPct: 1.5 } });
  assert.equal(custom.structuredContent.exitScore.band, 'open');
  assert.equal((await client.callTool({ name: 'plan_exit', arguments: { token: 'JUP', positionUsd: 5000, maxLossPct: 90 } })).isError, true);
  const wallet = 'HJET2UTj71Maj2vW2hPr5DSD3hXLeEFXrHUTJ92Ukrv5';
  const report = await client.callTool({ name: 'wallet_execution_report', arguments: { wallet, token: 'JUP', days: 7 } });
  assert.equal(report.structuredContent.wallet, wallet);
  assert.equal((await client.callTool({ name: 'wallet_execution_report', arguments: { wallet: 'bad wallet' } })).isError, true);
  assert.deepEqual(calls, [
    ['market', jup.mint], ['quote', jup.mint, 1500], ['ladder', jup.mint, 1500], ['market', jup.mint], ['insights', jup.mint],
    ['plan', jup.mint, 5000, 3], ['plan', jup.mint, 2500, 1.5], ['report', wallet, jup.mint, 7],
  ]);
});

test('Streamable HTTP requires the configured bearer and rejects browser origins', async t => {
  const priorToken = process.env.MCP_BEARER_TOKEN;
  process.env.MCP_BEARER_TOKEN = 'local-test-secret';
  const server = createServer((request, response) => handleMcp(request, response));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = new URL(`http://127.0.0.1:${server.address().port}/mcp`);
  const client = new Client({ name: 'exit-window-http-test', version: '1.0.0' });
  t.after(async () => {
    await client.close();
    await new Promise(resolve => server.close(resolve));
    if (priorToken === undefined) delete process.env.MCP_BEARER_TOKEN;
    else process.env.MCP_BEARER_TOKEN = priorToken;
  });

  assert.equal((await fetch(url, { method: 'POST' })).status, 401);
  assert.equal((await fetch(url, {
    method: 'POST',
    headers: { origin: 'https://example.com', authorization: 'Bearer local-test-secret' },
  })).status, 403);

  await client.connect(new StreamableHTTPClientTransport(url, {
    requestInit: { headers: { authorization: 'Bearer local-test-secret' } },
  }));
  const result = await client.callTool({ name: 'list_exit_markets' });
  assert.equal(result.structuredContent.network, 'solana');
  assert.ok(result.structuredContent.markets.length);
});
