import { MIN_POSITION_USD, SOLANA_MINT_PATTERN } from '../public/markets.js';
import { checkMint, getJupiterOrder, getMarket, PublicError, roundPositionUsd } from './data.js';
import { capacityOf } from './exit-plan.js';
import { getInsights } from './insights.js';

// Solana Actions spec headers, sent on every /actions* response.
export const ACTION_HEADERS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
  'access-control-allow-headers': 'Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids',
  'access-control-expose-headers': 'X-Action-Version, X-Blockchain-Ids',
  'x-action-version': '2.4',
  'x-blockchain-ids': 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
};
export const ACTIONS_RULES = { rules: [{ pathPattern: '/actions/exit*', apiPath: '/actions/exit*' }] };
const MAX_ACTION_USD = 50_000;
const SLICE_MULTIPLE = 4;
const money = value => `$${Math.round(value).toLocaleString('en-US')}`;

async function sliceContext(mint, { loadMarket, loadInsights }) {
  checkMint(mint);
  const [market, insights] = await Promise.all([loadMarket(mint), loadInsights(mint)]);
  if (market.isSnapshot) throw new PublicError('Live market data is unavailable, so this sell is paused. Try again in a minute.', 503);
  const block = (insights?.warnings ?? []).find(warning => warning.severity === 'block');
  if (block) throw new PublicError(`Exit Window refuses this market: ${block.text}`, 400);
  const capacity = capacityOf(market, MAX_ACTION_USD);
  const recommended = Math.min(MAX_ACTION_USD, Math.max(MIN_POSITION_USD, roundPositionUsd(Math.max(capacity.hourlyP10OutageUsd ?? capacity.hourlyP10Usd ?? 500, MIN_POSITION_USD))));
  return { market, insights, capacity, recommended, capUsd: Math.min(MAX_ACTION_USD, recommended * SLICE_MULTIPLE) };
}

function checkUsd(value, context) {
  if (value === null || value === undefined || value === '') return context.recommended;
  const usd = Number(value);
  if (!Number.isFinite(usd) || usd < MIN_POSITION_USD) throw new PublicError(`Enter at least ${money(MIN_POSITION_USD)} to sell.`, 400);
  if (usd > context.capUsd) {
    throw new PublicError(`Exit Window caps one Blink at ${money(context.capUsd)} for this market (${SLICE_MULTIPLE}× the recommended slice, at most ${money(MAX_ACTION_USD)}).`, 400);
  }
  return Math.round(usd * 100) / 100;
}

export async function actionMetadata(mint, usdParam, { baseUrl, loadMarket = getMarket, loadInsights = getInsights } = {}) {
  const context = await sliceContext(mint, { loadMarket, loadInsights });
  const usd = checkUsd(usdParam, context);
  const { symbol } = context.market.token;
  const { hourlyP10OutageUsd: p10OutageUsd, hourlyP10Usd: p10Usd } = context.capacity;
  const impact = context.insights?.impact?.lambdaPctPerKUsd;
  const link = amount => `/actions/exit?mint=${mint}&usd=${amount}`;
  const half = Math.max(MIN_POSITION_USD, Math.round(usd / 2));
  return {
    type: 'action',
    icon: `${baseUrl}/exit-window-icon.svg`,
    title: `Sell one Exit Window slice of ${symbol}`,
    description: [
      p10OutageUsd !== null ? `P10 hourly capacity ${money(p10OutageUsd)} with the largest pool offline` : p10Usd !== null ? `P10 hourly capacity ${money(p10Usd)}` : 'P10 hourly capacity unknown',
      impact ? `expected impact ${(impact * usd / 1000).toFixed(3)}% for ${money(usd)}` : 'impact coefficient unavailable',
      'swapped to USDC through Jupiter, signed by your wallet.',
    ].join(' · '),
    label: `Sell ${money(usd)}`,
    links: {
      actions: [
        { type: 'transaction', label: `Sell ${money(usd)}`, href: link(usd) },
        ...(half < usd ? [{ type: 'transaction', label: `Sell ${money(half)}`, href: link(half) }] : []),
        { type: 'transaction', label: 'Custom', href: link('{usd}'), parameters: [{ name: 'usd', label: `USD to sell (max ${money(context.capUsd)})`, required: true }] },
      ],
    },
  };
}

export async function actionTransaction(mint, usdParam, account, { loadMarket = getMarket, loadInsights = getInsights, loadOrder = getJupiterOrder } = {}) {
  if (!SOLANA_MINT_PATTERN.test(account ?? '')) throw new PublicError('Send the wallet public key as "account".', 400);
  const context = await sliceContext(mint, { loadMarket, loadInsights });
  const usd = checkUsd(usdParam, context);
  const { token } = context.market;
  if (!(token.price > 0) || token.decimals === null) throw new PublicError('Token price or decimals are unavailable, so the amount cannot be sized.', 422);
  const raw = Math.floor(usd / token.price * 10 ** token.decimals);
  if (!Number.isSafeInteger(raw) || raw <= 0) throw new PublicError('This size cannot be converted to token units accurately.', 422);
  const order = await loadOrder(mint, String(raw), account);
  const impactPct = Math.max(0, (1 - order.outputUsdc / usd) * 100);
  return {
    type: 'transaction',
    transaction: order.transaction,
    message: `Sell ${money(usd)} of ${token.symbol} for ≈ ${money(order.outputUsdc)} USDC (impact ${impactPct.toFixed(2)}%).`,
  };
}
