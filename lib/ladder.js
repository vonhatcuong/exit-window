import { MAX_POSITION_USD, MIN_POSITION_USD } from '../public/markets.js';
import { checkMint, getQuote, PublicError } from './data.js';

const CACHE_MS = 20_000;
const MAX_QUOTE_SKEW_MS = 45_000;
const quoteCache = new Map();
const cents = value => Math.round(value * 100) / 100;

function sampleQuote(mint, size) {
  const key = `${mint}:${size}`;
  const hit = quoteCache.get(key);
  if (hit?.expires > Date.now()) return hit.promise;
  const entry = { expires: Date.now() + CACHE_MS };
  entry.promise = getQuote(mint, size).catch(error => {
    if (quoteCache.get(key) === entry) quoteCache.delete(key);
    throw error;
  });
  quoteCache.set(key, entry);
  if (quoteCache.size > 150) quoteCache.delete(quoteCache.keys().next().value);
  return entry.promise;
}

function quoteGapBps(reference, order) {
  if (reference === order || !reference?.quote || !order.quote) return null;
  const skew = Math.abs(Date.parse(reference.quote.receivedAt) - Date.parse(order.quote.receivedAt));
  const referencePrice = reference.quote.outputUsdc / reference.quote.units;
  const orderPrice = order.quote.outputUsdc / order.quote.units;
  if (!Number.isFinite(skew) || skew > MAX_QUOTE_SKEW_MS ||
      !Number.isFinite(referencePrice) || referencePrice <= 0 ||
      !Number.isFinite(orderPrice) || orderPrice <= 0) return null;
  const gapBps = (1 - orderPrice / referencePrice) * 10_000;
  return Math.round(gapBps * 1_000_000) / 1_000_000;
}

export async function getQuoteLadder(mint, positionUsd, { quote = sampleQuote, expanded = true } = {}) {
  checkMint(mint);
  if (!Number.isFinite(positionUsd) || positionUsd < MIN_POSITION_USD || positionUsd > MAX_POSITION_USD) {
    throw new PublicError('Enter a position between $100 and $10 million.', 400);
  }
  const referenceSizeUsd = Math.max(MIN_POSITION_USD, cents(positionUsd / 10));
  const largeSizeUsd = Math.min(MAX_POSITION_USD, cents(positionUsd * 10));
  const sizes = [...new Set(expanded ? [referenceSizeUsd, positionUsd, largeSizeUsd] : [referenceSizeUsd, positionUsd])];
  const results = await Promise.allSettled(sizes.map(size => quote(mint, size)));
  const samples = sizes.map((size, i) => ({
    sizeUsd: size,
    quote: results[i].status === 'fulfilled' ? results[i].value : null,
    error: results[i].status === 'rejected'
      ? results[i].reason instanceof PublicError ? results[i].reason.message : 'Quote unavailable.'
      : null,
  }));
  const reference = referenceSizeUsd < positionUsd ? samples[0] : null;
  return {
    mint, positionUsd,
    referenceSizeUsd: reference?.sizeUsd ?? null,
    source: 'Jupiter Swap V2',
    samples: samples.map(sample => ({ ...sample, gapBps: quoteGapBps(reference, sample) })),
  };
}
