import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { assessExit } from '../public/decision.js';
import { sizeExit } from '../public/sizing.js';
import { MARKETS, MAX_POSITION_USD, MIN_POSITION_USD, USDC } from '../public/markets.js';
import { checkMint, getMarket, getQuote, PublicError } from './data.js';
import { getQuoteLadder } from './ladder.js';
import { getInsights } from './insights.js';
import { buildExitPlan, DEFAULT_MAX_LOSS_PCT, publicBaseUrl } from './exit-plan.js';
import { buildExecutionReport } from './execution-report.js';

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const token = z.string().trim().min(1).max(44).describe('A preset symbol (JUP, WIF, JitoSOL) or a Solana token mint.');
const positionUsd = z.number().min(MIN_POSITION_USD).max(MAX_POSITION_USD).describe('Marked position value in US dollars.');
const position = { token, positionUsd };
const scenario = {
  participationPct: z.number().min(1).max(20).describe('Percent of observed USD swap volume, from 1 to 20. Use 5 for five percent.'),
  horizonHours: z.union([z.literal(1), z.literal(6), z.literal(24), z.literal(72)]).describe('Target window length in hours.'),
};

function mintFor(token) {
  return MARKETS.find(market => market.symbol.toLowerCase() === token.toLowerCase())?.mint ?? checkMint(token);
}

function result(data) {
  return {
    structuredContent: data,
    content: [{ type: 'text', text: JSON.stringify(data) }],
  };
}

function marketEvidence(market) {
  const usesGeckoTerminal = market.provider === 'GeckoTerminal public API';
  return {
    network: 'solana',
    token: { mint: market.token.mint, symbol: market.token.symbol },
    quoteToken: { mint: USDC, symbol: 'USDC' },
    lookbackHours: market.timeline.length,
    sources: {
      attribution: usesGeckoTerminal ? 'On-chain data provided by GeckoTerminal' : 'On-chain data provided by CoinGecko API',
      providerUrl: usesGeckoTerminal ? 'https://www.geckoterminal.com/' : 'https://www.coingecko.com/en/api',
      pools: market.pools.map(pool => ({
        address: pool.address,
        dex: pool.dex,
        included: pool.volumes.some(Number.isFinite),
        url: `https://www.geckoterminal.com/solana/pools/${pool.address}`,
      })),
    },
  };
}

async function runTool(work) {
  try {
    return result(await work());
  } catch (error) {
    if (!(error instanceof PublicError)) console.error('MCP tool failed:', error.name);
    return {
      isError: true,
      content: [{
        type: 'text',
        text: error instanceof PublicError ? error.message : 'Unable to complete the tool request.',
      }],
    };
  }
}

export function createExitMcp({
  loadMarket = getMarket, loadQuote = getQuote, loadLadder = getQuoteLadder, loadInsights = getInsights, readWatch,
  loadExitPlan = buildExitPlan, loadExecutionReport = buildExecutionReport, loadProofRows = () => [], onRequest,
} = {}) {
  // Plan, insight and capacity tools tell the history collector which token the caller cares about.
  const requested = token => {
    const mint = mintFor(token);
    onRequest?.(mint);
    return mint;
  };
  const server = new McpServer({ name: 'exit-window', version: '1.5.0' }, {
    instructions: 'Use plan_exit first: one call returns the verdict, P10 capacity, Jupiter ladder, 24h flow, impact coefficient, timing windows, stampede level, Exit Score with per-factor contributions, blockers and confidence for a position size. Use assess_exit_position for volume capacity and size_exit_position for position sizing under an adverse-loss budget. Explain both scenarios and the source timestamp. Treat refresh_data and insufficient_data as unknown. Use quote_exit_route for a separate immediate estimate. Use token_exit_insights for recent sell pressure, large sells, token authorities, holder concentration and pool concentration; treat block warnings as exit blockers. Use wallet_execution_report to score a wallet\'s past sells against the same-minute pool price. All tools are read-only.',
  });

  if (readWatch) {
    server.registerTool('read_exit_watch', {
      title: 'Read your Exit Watch',
      description: 'Read the plan, latest check, trigger reasons, source timestamps, and recent alert or recovery events for the watch authorized by this connection.',
      annotations: { ...readOnly, openWorldHint: false },
    }, () => runTool(() => {
      const watch = readWatch();
      if (!watch) throw new PublicError('This watch key is inactive.', 401);
      return watch;
    }));
    return server;
  }

  server.registerTool('list_exit_markets', {
    title: 'List preset Solana markets',
    description: 'Return preset tokens and their Solana mints. Other tokens can be assessed by mint if direct USDC pools are available.',
    annotations: { ...readOnly, openWorldHint: false },
  }, () => result({ network: 'solana', quoteMint: USDC, markets: MARKETS }));

  server.registerTool('assess_exit_position', {
    title: 'Assess a Solana exit position',
    description: 'Compare 28-day historical baseline and largest-pool outage capacity at the selected horizon. Return a decision, the stress-tested P10 budget, observed fit rates, data freshness and auditable pool sources.',
    inputSchema: { ...position, ...scenario },
    annotations: readOnly,
  }, (input) => runTool(async () => {
    const market = await loadMarket(requested(input.token));
    const decision = assessExit(market, {
      size: input.positionUsd,
      share: input.participationPct / 100,
      hours: input.horizonHours,
    });
    return {
      ...decision,
      ...marketEvidence(market),
      interpretation: 'Capacity is a historical volume budget at the chosen participation rate. Actual fills depend on sell-side depth, price movement and execution costs.',
    };
  }));

  server.registerTool('size_exit_position', {
    title: 'Size a Solana position from a loss budget',
    description: 'Replay historical hourly exits, using observed closing price and a share of traded volume. Return the P10 position limits that meet the loss budget, the volume-only limits, sample coverage, and a representative outage replay.',
    inputSchema: {
      token, positionUsd: positionUsd.optional(), ...scenario,
      lossBudgetUsd: z.number().min(0).max(10_000_000).describe('Maximum modeled adverse price moves and costs in US dollars.'),
      costBps: z.number().min(0).max(500).describe('Assumed fees and price impact per sale, in basis points.'),
    },
    annotations: readOnly,
  }, input => runTool(async () => {
    const market = await loadMarket(requested(input.token));
    const sizing = sizeExit(market, {
      positionUsd: input.positionUsd, share: input.participationPct / 100, hours: input.horizonHours,
      lossBudgetUsd: input.lossBudgetUsd, costBps: input.costBps,
    });
    // The web export carries the hourly trace. Agents receive the matching summary.
    const { rows, ...replay } = sizing.replay ?? {};
    return {
      ...sizing,
      replay: sizing.replay ? replay : null,
      ...marketEvidence(market),
      interpretation: 'Hourly replay uses observed closes and assumed volume participation and costs. P10 summarizes overlapping historical windows. The cap is conditional on this model.',
    };
  }));

  server.registerTool('quote_exit_route', {
    title: 'Get an immediate Jupiter route quote',
    description: 'Estimate USDC output for selling the full position through Jupiter. The route can use liquidity outside the historical model.',
    inputSchema: position,
    annotations: readOnly,
  }, (input) => runTool(async () => {
    const mint = mintFor(input.token);
    const quote = await loadQuote(mint, input.positionUsd);
    return {
      ...quote,
      network: 'solana',
      mint,
      outputMint: USDC,
      source: 'Jupiter Swap V2',
      sourceUrl: 'https://developers.jup.ag/docs/swap/order-and-execute',
      readOnly: true,
    };
  }));

  server.registerTool('quote_exit_ladder', {
    title: 'Quote a Solana exit at several order sizes',
    description: 'Return estimated USDC output and route venues around the selected position size. Quote gaps compare price per token against a smaller reference order.',
    inputSchema: position,
    annotations: readOnly,
  }, input => runTool(() => loadLadder(mintFor(input.token), input.positionUsd)));

  server.registerTool('plan_exit', {
    title: 'Plan a Solana exit in one call',
    description: 'Compose the capacity decision, Jupiter slice ladder, 24-hour flow, realized impact coefficient, best UTC windows, stampede level and an explainable 0-100 Exit Score for a position. Returns verdict fits | tight | blocked, blockers, confidence and Blink links. Read-only.',
    inputSchema: {
      token, positionUsd,
      maxLossPct: z.number().min(0.5).max(20).optional().describe(`Maximum acceptable price impact in percent, 0.5 to 20. Default ${DEFAULT_MAX_LOSS_PCT}.`),
    },
    annotations: readOnly,
  }, input => runTool(() => loadExitPlan(requested(input.token), {
    sizeUsd: input.positionUsd, maxLossPct: input.maxLossPct ?? DEFAULT_MAX_LOSS_PCT, baseUrl: publicBaseUrl(),
  }, { loadMarket, loadLadder, loadInsights, loadProofRows })));

  server.registerTool('wallet_execution_report', {
    title: 'Score a wallet\'s past sells',
    description: 'Read a Solana wallet\'s recent sells (CoinGecko Analyst wallet trades), price each against the close of the same minute in the pool it filled in, and total the hidden cost. Compares with an Exit Window ladder at today\'s Jupiter quotes for tokens with three or more sells. Read-only.',
    inputSchema: {
      wallet: z.string().trim().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/).describe('Solana wallet address.'),
      token: token.optional().describe('Optional token filter: preset symbol or mint.'),
      days: z.number().int().min(1).max(90).optional().describe('Window in days, default 30.'),
    },
    annotations: readOnly,
  }, input => runTool(() => loadExecutionReport(input.wallet, { mint: input.token ? mintFor(input.token) : null, days: input.days ?? 30 })));

  server.registerTool('token_exit_insights', {
    title: 'Read exit risk insights for a Solana token',
    description: 'Return recent buy and sell flow with the exact covered window, the largest recent sells, token authorities and holder concentration from CoinGecko token info, pool volume concentration, and transparent warnings. Block warnings mean the exit should not be relied on.',
    inputSchema: { token },
    annotations: readOnly,
  }, input => runTool(async () => {
    const mint = requested(input.token);
    const insights = await loadInsights(mint);
    const usesGeckoTerminal = insights.provider === 'GeckoTerminal public API';
    return {
      ...insights,
      network: 'solana',
      mint,
      sources: {
        attribution: usesGeckoTerminal ? 'On-chain data provided by GeckoTerminal' : 'On-chain data provided by CoinGecko API',
        providerUrl: usesGeckoTerminal ? 'https://www.geckoterminal.com/' : 'https://www.coingecko.com/en/api',
        endpoints: ['pools/{address}/trades', 'tokens/{address}/info', 'tokens/{address}/top_holders (Analyst plan)'],
      },
      interpretation: 'Flow covers only the window every tracked pool feed proves complete. Warnings are rule-based and listed with their thresholds in the README.',
    };
  }));

  return server;
}
