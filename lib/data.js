import { HISTORY_HOURS, HOUR, MARKETS, MAX_POSITION_USD, MIN_POSITION_USD, SOLANA_MINT_PATTERN, USDC } from '../public/markets.js';
import { get as getHttps } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';

const DEX_NAMES = {
  meteora: 'Meteora', 'meteora-dlmm': 'Meteora DLMM', orca: 'Orca',
  raydium: 'Raydium', 'raydium-clmm': 'Raydium CLMM', 'raydium-cpmm': 'Raydium CPMM',
  pumpswap: 'PumpSwap', zerofi: 'ZeroFi', phoenix: 'Phoenix',
};
const CACHE_MS = 10 * 60_000;
const ERROR_CACHE_MS = 45_000;
const MAX_RETRY_AFTER_MS = 5 * 60_000;
export const MAX_POOLS = 4;
const RETRYABLE_UPSTREAM = new Set([502, 503, 504]);
const markCache = new Map();
const marketCache = new Map();

export class PublicError extends Error {
  constructor(message, status = 502, { retryAfter = null } = {}) {
    super(message);
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function provider() {
  if (process.env.COINGECKO_PRO_API_KEY) {
    return {
      label: 'CoinGecko API · Pro',
      base: 'https://pro-api.coingecko.com/api/v3/onchain',
      headers: { 'x-cg-pro-api-key': process.env.COINGECKO_PRO_API_KEY },
      pro: true,
    };
  }
  if (process.env.COINGECKO_DEMO_API_KEY) {
    return {
      label: 'CoinGecko API · Demo',
      base: 'https://api.coingecko.com/api/v3/onchain',
      headers: { 'x-cg-demo-api-key': process.env.COINGECKO_DEMO_API_KEY },
    };
  }
  return {
    label: 'GeckoTerminal public API',
    base: 'https://api.geckoterminal.com/api/v2',
    headers: {},
  };
}

// Failures stay cached briefly so a failing upstream is not hammered by repeated identical requests.
export function cached(cache, key, work, { ttlMs = CACHE_MS, ttlFor, maxSize = 80, now = Date.now } = {}) {
  const time = now();
  const previous = cache.get(key);
  if (previous && previous.expires > time) return previous.promise;
  const entry = { expires: time + ttlMs };
  entry.promise = work().then(value => {
    const ttl = ttlFor?.(value);
    if (ttl !== undefined && cache.get(key) === entry) entry.expires = now() + ttl;
    return value;
  }, error => {
    if (cache.get(key) === entry) {
      const retryMs = error instanceof PublicError && error.status === 429 && error.retryAfter > 0
        ? Math.min(error.retryAfter * 1000, MAX_RETRY_AFTER_MS) : 0;
      entry.expires = now() + Math.max(ERROR_CACHE_MS, retryMs);
    }
    throw error;
  });
  cache.set(key, entry);
  if (cache.size > maxSize) cache.delete(cache.keys().next().value);
  return entry.promise;
}

export function roundPositionUsd(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return NaN;
  const magnitude = 10 ** (Math.floor(Math.log10(parsed)) - 2);
  return Number((Math.round(parsed / magnitude) * magnitude).toPrecision(3));
}

function retryAfterSeconds(response) {
  const header = response.headers.get('retry-after')?.trim();
  if (!header) return null;
  if (/^\d+$/.test(header)) return Number(header);
  const date = Date.parse(header);
  return Number.isFinite(date) ? Math.max(0, Math.ceil((date - Date.now()) / 1000)) : null;
}

export function checkMint(mint) {
  if (!SOLANA_MINT_PATTERN.test(mint ?? '') || mint === USDC) {
    throw new PublicError('Enter a Solana token mint other than USDC.', 400);
  }
  return mint;
}

const searchCache = new Map();
const trendingCache = new Map();
const DISCOVERY_EXCLUDED_BASES = new Set([USDC, 'So11111111111111111111111111111111111111112', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB']);
const ASCII_TOKEN_SYMBOL = /^[\x20-\x7E]{1,20}$/;

function finite(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positive(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

async function request(url, headers, name) {
  const send = () => fetch(url, {
    headers: { accept: 'application/json', ...headers },
    signal: AbortSignal.timeout(12_000),
  });
  let response;
  try {
    response = await send();
    if (RETRYABLE_UPSTREAM.has(response.status)) {
      await response.body?.cancel();
      await delay(500);
      response = await send();
    }
  } catch {
    throw new PublicError(`${name} could not be reached. Try again shortly.`);
  }
  if (response.status === 404) throw new PublicError(`${name} could not find this market.`, 404);
  if (response.status === 429) {
    throw new PublicError(`${name} is rate limited. Try again in a minute.`, 429, { retryAfter: retryAfterSeconds(response) });
  }
  if ([401, 403].includes(response.status)) throw new PublicError(`${name} rejected the request. Check the server API configuration.`, 403);
  if (!response.ok) throw new PublicError(`${name} returned a market data error (${response.status}).`);
  try {
    return await response.json();
  } catch {
    throw new PublicError(`${name} returned an invalid response.`);
  }
}

function getOnchain(path, source) {
  return request(`${source.base}/networks/solana/${path}`, source.headers, source.label);
}

export async function fetchToken(mint, source = provider()) {
  const token = (await getOnchain(`tokens/${mint}`, source))?.data?.attributes;
  if (!token || token.address !== mint) throw new PublicError('Token metadata is unavailable.');
  const preset = MARKETS.find(market => market.mint === mint);
  return {
    mint,
    symbol: (preset?.symbol || token.symbol || 'SPL').slice(0, 20),
    name: (preset?.name || token.name || 'Solana token').slice(0, 75),
    image: typeof token.image_url === 'string' && token.image_url.startsWith('https://coin-images.coingecko.com/') ? token.image_url : null,
    decimals: Number.isInteger(token.decimals) && token.decimals >= 0 && token.decimals <= 18 ? token.decimals : null,
    price: positive(token.price_usd),
    fdvUsd: positive(token.fdv_usd),
    marketCapUsd: positive(token.market_cap_usd),
    tvlUsd: positive(token.total_reserve_in_usd),
    volume24hUsd: positive(token.volume_usd?.h24),
  };
}

function getMark(mint, source) {
  return cached(markCache, mint, () => fetchToken(mint, source));
}

function poolList(data, mint) {
  const pools = new Map();
  for (const item of data ?? []) {
    const attributes = item.attributes;
    const sides = [item.relationships?.base_token?.data?.id, item.relationships?.quote_token?.data?.id];
    if (!sides.includes(`solana_${mint}`) || !sides.includes(`solana_${USDC}`) || !SOLANA_MINT_PATTERN.test(attributes?.address)) continue;
    const dex = item.relationships?.dex?.data?.id ?? 'DEX';
    pools.set(attributes.address, {
      address: attributes.address,
      dex: DEX_NAMES[dex] || dex,
      tvl: positive(attributes.reserve_in_usd),
      reported24hVolume: positive(attributes.volume_usd?.h24) ?? 0,
      createdAt: Date.parse(attributes.pool_created_at) / 1000 || null,
    });
  }
  return [...pools.values()].sort((a, b) => b.reported24hVolume - a.reported24hVolume);
}

// Direct token / USDC pools from the first page of the token's top pools, largest reported 24h volume first.
export async function fetchPools(mint, source = provider()) {
  return poolList((await getOnchain(`tokens/${mint}/pools`, source)).data, mint);
}

// Completed hourly candles of one pool before `now` (the start of the current hour, unix seconds), in the token's USD price.
export async function fetchCandles(address, mint, now, source = provider()) {
  const query = new URLSearchParams({
    aggregate: '1', limit: String(HISTORY_HOURS + 48), currency: 'usd',
    token: mint, include_empty_intervals: 'true', before_timestamp: String(now - 1),
  });
  const response = await getOnchain(`pools/${address}/ohlcv/hour?${query}`, source);
  const candles = new Map();
  const rows = response?.data?.attributes?.ohlcv_list;
  if (!Array.isArray(rows)) throw new PublicError('Hourly candles were unavailable.');
  for (const row of rows) {
    const [time, , , , closeUsd, volume] = row;
    if (Number.isInteger(time) && time % HOUR === 0 && time < now &&
        typeof volume === 'number' && Number.isFinite(volume) && volume >= 0) {
      candles.set(time, { volume, closeUsd: positive(closeUsd) });
    }
  }
  return candles;
}

function hourlyMark(time, histories) {
  const traded = histories.flatMap(({ address, candles }) => {
    const candle = candles?.get(time);
    return candle?.volume > 0 && candle.closeUsd !== null ? [{ ...candle, address }] : [];
  }).sort((a, b) => a.closeUsd - b.closeUsd || a.address.localeCompare(b.address));
  const midpoint = traded.reduce((sum, candle) => sum + candle.volume / 2, 0);
  let cumulative = 0;
  for (const candle of traded) {
    cumulative += candle.volume;
    if (cumulative >= midpoint) return { closeUsd: candle.closeUsd, pool: candle.address };
  }
  return null;
}

// The plain fetch, for callers that are given no store: the stdio MCP server and unit tests.
export function getMarket(mint) {
  checkMint(mint);
  const source = provider();
  return cached(marketCache, mint, () => fetchMarket(mint, source));
}

export function providerLabel() {
  return provider().label;
}

export function attributionFor(label = providerLabel()) {
  return label === 'GeckoTerminal public API'
    ? { text: 'Data by GeckoTerminal', url: 'https://www.geckoterminal.com/' }
    : { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' };
}

export async function getTokenInfo(mint) {
  const attributes = (await getOnchain(`tokens/${mint}/info`, provider()))?.data?.attributes;
  if (!attributes || attributes.address !== mint) throw new PublicError('Token info is unavailable.');
  return attributes;
}

export async function getTopHolders(mint) {
  const source = provider();
  if (!source.pro) throw new PublicError('Top holders require the CoinGecko Analyst plan.', 403);
  const holders = (await getOnchain(`tokens/${mint}/top_holders?holders=10`, source))?.data?.attributes?.holders;
  if (!Array.isArray(holders)) throw new PublicError('Top holders returned an invalid response.');
  return holders;
}

export async function getMegafilterPools(page = 1) {
  const source = provider();
  if (!source.pro) throw new PublicError('Pool discovery requires the CoinGecko Analyst plan.', 403);
  const query = new URLSearchParams({
    networks: 'solana', reserve_in_usd_min: '50000', sort: 'h24_volume_usd_desc',
    include: 'base_token,dex', page: String(page),
  });
  const data = await request(`${source.base}/pools/megafilter?${query}`, source.headers, source.label);
  if (!Array.isArray(data?.data)) throw new PublicError('Pool discovery returned an invalid response.');
  return data;
}

export async function getPoolTrades(address) {
  const source = provider();
  const url = `${source.base}/networks/solana/pools/${encodeURIComponent(address)}/trades`;
  const data = await new Promise((resolve, reject) => {
    // Use a server-side HTTP client so the trade feed receives standard request headers.
    const request = getHttps(url, {
      headers: { accept: 'application/json', 'user-agent': 'ExitWindow/1.3', ...source.headers },
      signal: AbortSignal.timeout(12_000),
    }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new PublicError('Pool trade feed is unavailable.', response.statusCode));
        return;
      }
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        body += chunk;
        if (body.length > 2_000_000) response.destroy(new Error('Pool trade feed exceeded the response limit.'));
      });
      response.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch {
          reject(new PublicError('The pool trade feed returned invalid JSON.'));
        }
      });
      response.on('error', reject);
    });
    request.on('error', reject);
  });
  if (!Array.isArray(data?.data)) throw new PublicError('The pool trade feed returned an invalid response.');
  return data.data.map(trade => trade.attributes);
}

// Builds the market object from its parts. `candleMaps` lines up with the first MAX_POOLS matches; null marks a pool without candles.
export function assembleMarket({ token, matches, candleMaps, provider: label, capturedAt, failure = null }) {
  if (!matches.length) throw new PublicError('No direct token / USDC pools were found on the first page of top pools.', 422);
  const selected = matches.slice(0, MAX_POOLS);
  const newest = Math.max(...candleMaps.flatMap(candles => candles ? [...candles.keys()] : []));
  if (!Number.isFinite(newest)) {
    throw failure ?? new PublicError('No completed hourly candles are available for these pools.', 422);
  }
  const timeline = Array.from({ length: HISTORY_HOURS }, (_, index) => newest - (HISTORY_HOURS - 1 - index) * HOUR);
  const histories = selected.map((pool, index) => ({ ...pool, candles: candleMaps[index]?.size ? candleMaps[index] : null }));
  const pools = histories.map(({ candles, ...pool }) => {
    const volumes = timeline.map(time => candles
      ? candles.get(time)?.volume ?? (pool.createdAt && time + HOUR <= pool.createdAt ? 0 : null)
      : null);
    return { ...pool, volumes, error: candles ? null : 'Hourly data unavailable. Excluded from the model.' };
  });
  return {
    token, pools, timeline, hourlyMarks: timeline.map(time => hourlyMark(time, histories)),
    matchedPools: matches.length, provider: label,
    capturedAt, latestHourEnd: newest + HOUR,
  };
}

async function fetchMarket(mint, source) {
  const [token, matches] = await Promise.all([getMark(mint, source), fetchPools(mint, source)]);
  if (!matches.length) throw new PublicError('No direct token / USDC pools were found on the first page of top pools.', 422);
  const now = Math.floor(Date.now() / 1000 / HOUR) * HOUR;
  const results = await Promise.allSettled(matches.slice(0, MAX_POOLS).map(pool => fetchCandles(pool.address, mint, now, source)));
  return assembleMarket({
    token, matches, candleMaps: results.map(result => result.status === 'fulfilled' ? result.value : null),
    provider: source.label, capturedAt: new Date().toISOString(),
    failure: results.find(result => result.status === 'rejected')?.reason ?? null,
  });
}

let quoteRecorder = null;

// Every successful Jupiter quote is handed to the recorder, whichever entry point asked for it.
export function setQuoteRecorder(recorder) {
  quoteRecorder = recorder;
}

export async function getQuote(mint, notional) {
  checkMint(mint);
  if (!Number.isFinite(notional) || notional < MIN_POSITION_USD || notional > MAX_POSITION_USD) {
    throw new PublicError('Enter a position between $100 and $10 million.', 400);
  }
  const token = await getMark(mint, provider());
  if (token.price === null || token.decimals === null) throw new PublicError('Token price or decimals are unavailable.', 422);
  const raw = Math.floor(notional / token.price * 10 ** token.decimals);
  if (!Number.isSafeInteger(raw) || raw <= 0) throw new PublicError('This size cannot be converted to token units accurately.', 422);
  const units = raw / 10 ** token.decimals;
  const quote = await getQuoteForTokenAmount(mint, String(raw), { sizeUsd: notional, units, mark: token.price });
  return { ...quote, units, mark: token.price };
}

// `meta` carries what the caller knows about the quote (USD size, units, mark) for the recorder only.
export async function getQuoteForTokenAmount(mint, rawAmount, meta = {}) {
  checkMint(mint);
  const query = new URLSearchParams({ inputMint: mint, outputMint: USDC, amount: rawAmount });
  const headers = process.env.JUPITER_API_KEY ? { 'x-api-key': process.env.JUPITER_API_KEY } : {};
  const quote = await request(`https://api.jup.ag/swap/v2/order?${query}`, headers, 'Jupiter');
  const output = positive(quote.outAmount);
  if (quote.inputMint !== mint || quote.outputMint !== USDC || String(quote.inAmount) !== rawAmount || !output) {
    throw new PublicError('Jupiter returned no quote for this size.', 422);
  }
  const result = {
    outputUsdc: output / 1e6, receivedAt: new Date().toISOString(),
    venues: [...new Set((quote.routePlan ?? []).map(step => step.swapInfo?.label).filter(Boolean))],
  };
  if (quoteRecorder) {
    try {
      quoteRecorder({ mint, rawAmount, ...result, ...meta });
    } catch (error) {
      console.error('Quote recording failed:', error.name);
    }
  }
  return result;
}

export function hasAnalystKey() {
  return Boolean(provider().pro);
}

function analystSource(feature) {
  const source = provider();
  if (!source.pro) throw new PublicError(`${feature} needs the CoinGecko Analyst key on the server.`, 403);
  return source;
}

// Cursor pagination, newest first. Stops at the page cap or when the range is exhausted.
// Trade rows not seen before. A repeat is the same transaction, direction and USD value under a different row id.
export function uniqueTrades(rows, seen = new Set()) {
  const fresh = [];
  for (const row of rows) {
    if (!row?.attributes) continue;
    const key = `${row.attributes.tx_hash}|${row.attributes.from_token_address}|${row.attributes.volume_in_usd}`;
    if (row.attributes.tx_hash && seen.has(key)) continue;
    seen.add(key);
    fresh.push(row.attributes);
  }
  return fresh;
}

export async function getPoolTradesRange(address, { from, to, maxPages = 8, perPage = 300, minUsd = null } = {}) {
  const source = analystSource('The 24-hour trade window');
  const trades = [];
  // GeckoTerminal can index one swap twice (same transaction, direction and USD value); count it once.
  const seen = new Set();
  let cursor = '';
  let pages = 0;
  let exhausted = false;
  while (pages < maxPages) {
    const query = new URLSearchParams({ from: String(Math.floor(from / 1000)), to: String(Math.floor(to / 1000)), per_page: String(perPage), cursor });
    if (minUsd > 0) query.set('trade_volume_in_usd_greater_than', String(minUsd));
    let page;
    try {
      page = await getOnchain(`pools/${encodeURIComponent(address)}/trades/range?${query}`, source);
      if (!Array.isArray(page?.data)) throw new PublicError('The trade range feed returned an invalid response.');
    } catch (error) {
      // A failure after the first page keeps what was fetched: the range is reported as not exhausted, and the failed request still counts.
      if (pages && error instanceof PublicError) return { trades, pages: pages + 1, exhausted: false };
      throw error;
    }
    pages++;
    for (const attributes of uniqueTrades(page.data, seen)) trades.push({ ...attributes, pool_address: address });
    cursor = page.meta?.next_cursor;
    if (!cursor || !page.data.length) {
      exhausted = true;
      break;
    }
  }
  return { trades, pages, exhausted };
}

export async function getTopTraders(mint) {
  const traders = (await getOnchain(`tokens/${mint}/top_traders`, analystSource('Top traders')))?.data?.attributes?.traders;
  if (!Array.isArray(traders)) throw new PublicError('Top traders returned an invalid response.');
  return traders;
}

export async function getHoldersChart(mint, days = 7) {
  const points = (await getOnchain(`tokens/${mint}/holders_chart?days=${days}`, analystSource('The holder chart')))?.data?.attributes?.token_holders_list;
  if (!Array.isArray(points)) throw new PublicError('The holder chart returned an invalid response.');
  return points;
}

const MINUTE_CHUNK_S = 1000 * 60;
const minuteCache = new Map();

// Minute closes of a pool for the 1000-minute chunk containing `atMs`, in that token's USD price. Cached per pool and chunk.
export function getMinuteCloses(pool, mint, atMs) {
  const chunk = Math.floor(atMs / 1000 / MINUTE_CHUNK_S);
  return cached(minuteCache, `${pool}:${mint}:${chunk}`, async () => {
    const query = new URLSearchParams({ limit: '1000', before_timestamp: String((chunk + 1) * MINUTE_CHUNK_S), token: mint, currency: 'usd' });
    const rows = (await getOnchain(`pools/${encodeURIComponent(pool)}/ohlcv/minute?${query}`, provider()))?.data?.attributes?.ohlcv_list;
    if (!Array.isArray(rows)) throw new PublicError('Minute candles were unavailable.');
    const closes = new Map();
    for (const [time, , , , close] of rows) if (Number.isInteger(time) && positive(close)) closes.set(time, Number(close));
    return closes;
  }, { ttlMs: 30 * 60_000, maxSize: 200 });
}

export async function getWalletTrades(address, { mint = null, perPage = 200 } = {}) {
  const source = analystSource('The wallet trade history');
  const query = new URLSearchParams({ per_page: String(perPage) });
  if (mint) query.set('token_address', mint);
  const page = await getOnchain(`wallets/${encodeURIComponent(address)}/trades?${query}`, source);
  if (!Array.isArray(page?.data)) throw new PublicError('The wallet trade history returned an invalid response.');
  return uniqueTrades(page.data);
}

const symbolCache = new Map();

// Symbols and decimals for up to 30 mints per request, cached per mint.
export async function getTokenSymbols(mints) {
  const source = provider();
  const missing = [...new Set(mints)].filter(mint => !symbolCache.has(mint));
  for (let index = 0; index < missing.length; index += 30) {
    const batch = missing.slice(index, index + 30);
    try {
      const data = (await getOnchain(`tokens/multi/${batch.join(',')}`, source))?.data ?? [];
      for (const row of data) {
        const attributes = row?.attributes;
        if (attributes?.address) symbolCache.set(attributes.address, { symbol: attributes.symbol ?? null, decimals: attributes.decimals ?? null });
      }
    } catch (error) {
      if (!(error instanceof PublicError)) throw error;
    }
    for (const mint of batch) if (!symbolCache.has(mint)) symbolCache.set(mint, { symbol: null, decimals: null });
  }
  return new Map(mints.map(mint => [mint, symbolCache.get(mint)]));
}

const tokenMetaBatchCache = new Map();
const TOKEN_META_TTL_MS = 2 * 60_000;

// Batched token metadata + USD mark prices for up to 30 mints per CoinGecko call.
export async function getTokenMetadataBatch(mints) {
  const source = provider();
  const unique = [...new Set((mints ?? []).filter(mint => SOLANA_MINT_PATTERN.test(mint)))];
  const now = Date.now();
  const missing = unique.filter(mint => {
    const hit = tokenMetaBatchCache.get(mint);
    return !hit || hit.expires <= now;
  });

  for (let index = 0; index < missing.length; index += 30) {
    const batch = missing.slice(index, index + 30);
    const seen = new Set();
    try {
      const data = (await getOnchain(`tokens/multi/${batch.join(',')}`, source))?.data ?? [];
      for (const row of data) {
        const attr = row?.attributes;
        const mint = attr?.address;
        if (!mint) continue;
        seen.add(mint);
        const rawImage = attr.image_url;
        const preset = MARKETS.find(m => m.mint === mint);
        tokenMetaBatchCache.set(mint, {
          expires: now + TOKEN_META_TTL_MS,
          value: {
            symbol: (preset?.symbol || attr.symbol || null)?.slice(0, 20) ?? null,
            name: (preset?.name || attr.name || null)?.slice(0, 75) ?? null,
            image: typeof rawImage === 'string' && rawImage.startsWith('https://coin-images.coingecko.com/') ? rawImage : (preset?.image ?? null),
            decimals: Number.isInteger(attr.decimals) ? attr.decimals : null,
            priceUsd: positive(attr.price_usd),
          },
        });
      }
    } catch (error) {
      if (!(error instanceof PublicError)) throw error;
    }
    for (const mint of batch) {
      if (!seen.has(mint)) {
        const preset = MARKETS.find(m => m.mint === mint);
        tokenMetaBatchCache.set(mint, {
          expires: now + 30_000,
          value: preset ? { symbol: preset.symbol, name: preset.name, image: preset.image ?? null, decimals: null, priceUsd: null } : null,
        });
      }
      if (tokenMetaBatchCache.size > 250) tokenMetaBatchCache.delete(tokenMetaBatchCache.keys().next().value);
    }
  }

  return new Map(unique.map(mint => [mint, tokenMetaBatchCache.get(mint)?.value ?? null]));
}

// Jupiter order for a connected taker: returns the unsigned transaction for the wallet to sign.
export async function getJupiterOrder(mint, rawAmount, taker) {
  checkMint(mint);
  const query = new URLSearchParams({ inputMint: mint, outputMint: USDC, amount: rawAmount, taker });
  const headers = process.env.JUPITER_API_KEY ? { 'x-api-key': process.env.JUPITER_API_KEY } : {};
  const order = await request(`https://api.jup.ag/swap/v2/order?${query}`, headers, 'Jupiter');
  const output = positive(order.outAmount);
  if (order.inputMint !== mint || order.outputMint !== USDC || String(order.inAmount) !== rawAmount || !output) {
    throw new PublicError('Jupiter returned no executable order for this size.', 422);
  }
  // Jupiter answers 200 with an empty transaction when the wallet cannot take the order (for example no token account).
  if (typeof order.transaction !== 'string' || !order.transaction) {
    throw new PublicError(`Jupiter could not build the order: ${order.errorMessage || order.error || 'no transaction returned'}.`, 422);
  }
  return { transaction: order.transaction, outputUsdc: output / 1e6, requestId: order.requestId ?? null };
}

function extractSolanaTokensFromPools(payload, { excludeBases = DISCOVERY_EXCLUDED_BASES, limit = 10 } = {}) {
  const included = new Map();
  for (const item of payload?.included ?? []) {
    if (item?.id) included.set(item.id, item.attributes ?? {});
  }
  const byMint = new Map();
  for (const pool of payload?.data ?? []) {
    const attr = pool?.attributes;
    const baseId = pool?.relationships?.base_token?.data?.id;
    const mint = typeof baseId === 'string' && baseId.startsWith('solana_') ? baseId.slice('solana_'.length) : null;
    if (!mint || !SOLANA_MINT_PATTERN.test(mint) || excludeBases.has(mint)) continue;
    const tokenMeta = included.get(baseId);
    const symbol = typeof tokenMeta?.symbol === 'string' ? tokenMeta.symbol.trim() : null;
    if (symbol && !ASCII_TOKEN_SYMBOL.test(symbol)) continue;
    const tvlUsd = positive(attr?.reserve_in_usd) ?? 0;
    const volume24hUsd = positive(attr?.volume_usd?.h24) ?? 0;
    if (tvlUsd > 10_000_000_000) continue;
    const dexId = pool?.relationships?.dex?.data?.id;
    const dex = (dexId ? (included.get(dexId)?.name ?? DEX_NAMES[dexId]) : null) ?? dexId ?? 'DEX';
    const rawImg = tokenMeta?.image_url;
    const image = typeof rawImg === 'string' && rawImg.startsWith('https://coin-images.coingecko.com/') ? rawImg : null;
    const existing = byMint.get(mint);
    if (!existing || volume24hUsd > existing.volume24hUsd) {
      byMint.set(mint, {
        mint,
        symbol: (symbol || mint.slice(0, 6)).slice(0, 20),
        name: (typeof tokenMeta?.name === 'string' && tokenMeta.name.trim() ? tokenMeta.name.trim() : symbol || 'Solana token').slice(0, 75),
        image,
        priceUsd: positive(attr?.base_token_price_usd),
        priceChange24hPct: finite(attr?.price_change_percentage?.h24),
        tvlUsd,
        volume24hUsd,
        dex,
      });
    }
  }
  return [...byMint.values()].sort((a, b) => b.volume24hUsd - a.volume24hUsd).slice(0, limit);
}

export async function searchSolanaTokens(query) {
  const cleaned = String(query ?? '').trim();
  if (cleaned.length < 2 || cleaned.length > 64) return [];
  const source = provider();
  return cached(searchCache, `${source.label}:${cleaned.toLowerCase()}`, async () => {
    const params = new URLSearchParams({ query: cleaned, network: 'solana', include: 'base_token,dex' });
    const data = await request(`${source.base}/search/pools?${params}`, source.headers, source.label);
    return extractSolanaTokensFromPools(data, { excludeBases: new Set([USDC]), limit: 8 });
  }, { ttlMs: 2 * 60_000, maxSize: 100 });
}

export async function getTrendingSolanaTokens() {
  const source = provider();
  return cached(trendingCache, source.label, async () => {
    const data = await getOnchain('trending_pools?include=base_token,dex', source);
    return extractSolanaTokensFromPools(data, { excludeBases: DISCOVERY_EXCLUDED_BASES, limit: 10 });
  }, { ttlMs: 3 * 60_000, maxSize: 10 });
}
