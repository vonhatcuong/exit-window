import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { assessExit } from '../public/decision.js';
import { MARKETS, USDC } from '../public/markets.js';
import { checkMint, getMarket, getQuote, PublicError } from './data.js';

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: true };
const position = {
  token: z.string().trim().min(1).max(44).describe('A preset symbol (JUP, WIF, JitoSOL) or a Solana token mint.'),
  positionUsd: z.number().min(100).max(10_000_000).describe('Marked position value in US dollars.'),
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

export function createExitMcp({ loadMarket = getMarket, loadQuote = getQuote } = {}) {
  const server = new McpServer({ name: 'exit-window', version: '1.1.0' }, {
    instructions: 'Use assess_exit_position for decisions about a proposed Solana exit. Explain the result using both P10 budgets and the source timestamp. Treat refresh_data and insufficient_data as unknown. Use quote_exit_route only for a separate immediate estimate. All tools are read-only.',
  });

  server.registerTool('list_exit_markets', {
    title: 'List preset Solana markets',
    description: 'Return preset tokens and their Solana mints. Other tokens can be assessed by mint if direct USDC pools are available.',
    annotations: { ...readOnly, openWorldHint: false },
  }, () => result({ network: 'solana', quoteMint: USDC, markets: MARKETS }));

  server.registerTool('assess_exit_position', {
    title: 'Assess a Solana exit position',
    description: 'Compare 28-day historical baseline and largest-pool outage capacity at the selected horizon. Return a decision, the stress-tested P10 budget, observed fit rates, data freshness and auditable pool sources.',
    inputSchema: {
      ...position,
      participationPct: z.number().min(1).max(20).describe('Percent of observed USD swap volume, from 1 to 20. Use 5 for five percent.'),
      horizonHours: z.union([z.literal(1), z.literal(6), z.literal(24), z.literal(72)]).describe('Target window length in hours.'),
    },
    annotations: readOnly,
  }, (input) => runTool(async () => {
    const market = await loadMarket(mintFor(input.token));
    const decision = assessExit(market, {
      size: input.positionUsd,
      share: input.participationPct / 100,
      hours: input.horizonHours,
    });
    const usesGeckoTerminal = market.provider === 'GeckoTerminal public API';
    return {
      ...decision,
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
      interpretation: 'Capacity is a historical volume budget at the chosen participation rate. Actual fills depend on sell-side depth, price movement and execution costs.',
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

  return server;
}
