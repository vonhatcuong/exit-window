/**
 * Sample payloads for the static dev page (`/dev-insights.html`) and the insights tests.
 * `SAMPLE_INSIGHTS` follows the `market.insights` contract agreed with the backend.
 * `SAMPLE_PROOF` mirrors a real `GET /api/live-proof` response captured from production on 2026-12-03.
 */
export const SAMPLE_INSIGHTS = {
  capturedAt: '2026-12-03T15:50:18.627Z',
  provider: 'GeckoTerminal public API',
  flow24h: {
    buyUsd: 1_842_310.52,
    sellUsd: 2_706_488.1,
    sellShare: 0.595,
    trades: 12_418,
    anomalousExcluded: 37,
    windowStart: '2026-12-02T15:00:00.000Z',
    windowEnd: '2026-12-03T15:00:00.000Z',
  },
  largeSells: [
    { usd: 48_210.4, at: '2026-12-03T09:12:41Z', tx: '5Yq1rRkqA4Pu3sB2dwbJ4N8bJvTtjVmcvgwMF2gGvE1nM7m4Y1nE9J4wZx8H1k7UqL3o9pT6sD2fG5hJ8kL1mN3b', pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi' },
    { usd: 31_075.9, at: '2026-12-03T03:48:02Z', tx: '3Wz7tYbqK9Lm2nP4rS6uV8xA1cD3eF5gH7jK9lM2nO4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1oP3qR5sT', pool: 'HfgjRHhLkcTe8v7LBmJ1QbW5uDz3yYpG4nM2kS9rA6xB', dex: 'Meteora' },
    { usd: 22_940, at: '2026-12-02T21:30:55Z', tx: '2Ab4cD6eF8gH1jK3lM5nO7pQ9rS2tU4vW6xY8zA1bC3dE5fG7hJ9kL2mN4oP6qR8sT1uV3wX5yZ7aB9cD2eF4gH', pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi' },
    { usd: 15_300.25, at: '2026-12-02T18:04:12Z', tx: null, pool: '4Ui93szPqW8bN2xL7kR5tY1mZ6cV3dF9gH2jK4lM8nO', dex: 'Orca' },
  ],
  token: { gtScore: 82.4, holders: 418_903, mintAuthority: false, freezeAuthority: false, top10HolderPct: 31 },
  concentration: { largestPoolShare: 0.667, hhi: 0.51 },
  sellSideParticipationHint: {
    value: 3,
    text: 'Sells already make up 60% of recent volume; a 3% participation keeps your sell within the quietest sell-side hours.',
  },
  warnings: [
    { code: 'pool_concentration', severity: 'warn', text: 'ZeroFi carries 67% of tracked volume. An outage there removes most exit capacity.' },
    { code: 'sell_pressure', severity: 'info', text: 'Sell orders made up 60% of the last 24h volume, above the 50% neutral line.' },
  ],
  reasons: {},
};

export const SAMPLE_INSIGHTS_PARTIAL = {
  capturedAt: '2026-12-03T15:50:18.627Z',
  provider: 'GeckoTerminal public API',
  flow24h: null,
  largeSells: null,
  token: { gtScore: 41, holders: 1_203, mintAuthority: true, freezeAuthority: null, top10HolderPct: 74 },
  concentration: { largestPoolShare: 1, hhi: 1 },
  sellSideParticipationHint: null,
  warnings: [
    { code: 'mint_authority', severity: 'block', text: 'Mint authority is still active: supply can be inflated while you exit.' },
    { code: 'single_pool', severity: 'block', text: 'Only one USDC pool exists. Capacity drops to zero if it goes offline.' },
    { code: 'holder_concentration', severity: 'warn', text: 'Top 10 holders control 74% of supply.' },
  ],
  reasons: {
    flow24h: 'Pool trade feeds are rate limited. 0 of 3 pool feeds available.',
    largeSells: 'Pool trade feeds are rate limited. 0 of 3 pool feeds available.',
  },
};

export const SAMPLE_PROOF = {
  enabled: true,
  checkEveryMinutes: 5,
  horizonHours: 24,
  participationPct: 5,
  markets: [
    { symbol: 'JUP', name: 'Jupiter', mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', issue: null, checkedAt: '2026-12-03T15:50:17.283Z' },
    { symbol: 'WIF', name: 'dogwifhat', mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', issue: 'Pool trade feeds are rate limited. 0 of 3 pool feeds available.', checkedAt: '2026-12-03T15:50:43.873Z' },
    { symbol: 'JitoSOL', name: 'Jito Staked SOL', mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', issue: null, checkedAt: '2026-12-03T15:46:10.110Z' },
  ],
  rows: [
    {
      mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', checkedAt: '2026-12-03T15:50:17.283Z',
      sample: { tx: '4upoX1UuxEe4SWdhKvaKdt1CzAQCYfjAvspS14x6t5hVspCtmj5nUUuZZL1KCmZPtZydzziwhY9WnTrnvUSKC3cM', tradedAt: '2026-12-03T15:37:03Z', rawAmount: '94091578160', inputUsdc: 21278.026, units: 94091.57816, pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', selectedAt: '2026-12-03T15:40:17.281Z', feedsAvailable: 4, feedsTotal: 4 },
      issue: null, positionUsd: 21358.095304892642,
      assessment: { status: 'pool_dependent', label: 'Depends on the largest pool', reason: 'The position fits at baseline P10. Capacity falls below the position when the largest pool is removed.', baselineP10Usd: 31033.483680962658, outageP10Usd: 7368.231008807761, removedPool: { address: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', volumeShare: 0.6674554338512271 }, candleAt: '2026-12-03T15:00:00.000Z', markAt: '2026-12-03T15:50:18.627Z', provider: 'GeckoTerminal public API' },
      quote: { outputUsdc: 21222.983994, receivedAt: '2026-12-03T15:50:18.869Z', venues: ['OKX DEX Router'] },
    },
    {
      mint: 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn', symbol: 'JitoSOL', checkedAt: '2026-12-03T15:46:10.110Z',
      sample: { tx: '62pjdDE9KcgCpQkQaPTHunaV8xJUvS4QNSNTtc5FdK4WiNSA93kiKtPh4cn4HdKJ85EhsaAW8XrJQwqvshuQuTUm', tradedAt: '2026-12-03T15:36:51Z', rawAmount: '4726150202', inputUsdc: 418.9604, units: 4.726150202, pool: '5hWJUNTtEtKmKgDXpthJXXRRmJrz5vJ7uJzrUNVdrwLg', dex: 'Orca', selectedAt: '2026-12-03T15:46:10.110Z', feedsAvailable: 1, feedsTotal: 1 },
      issue: null, positionUsd: 418.91135224257454,
      assessment: { status: 'pool_dependent', label: 'Depends on the largest pool', reason: 'The position fits at baseline P10. Capacity falls below the position when the largest pool is removed.', baselineP10Usd: 11156.468833655475, outageP10Usd: 0, removedPool: { address: '5hWJUNTtEtKmKgDXpthJXXRRmJrz5vJ7uJzrUNVdrwLg', dex: 'Orca', volumeShare: 1 }, candleAt: '2026-12-03T15:00:00.000Z', markAt: '2026-12-03T15:38:32.130Z', provider: 'GeckoTerminal public API' },
      quote: { outputUsdc: 418.126696, receivedAt: '2026-12-03T15:46:11.343Z', venues: ['Manifest', 'ZeroFi'] },
    },
    {
      mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', checkedAt: '2026-12-03T15:45:17.102Z',
      sample: { tx: '4upoX1UuxEe4SWdhKvaKdt1CzAQCYfjAvspS14x6t5hVspCtmj5nUUuZZL1KCmZPtZydzziwhY9WnTrnvUSKC3cM', tradedAt: '2026-12-03T15:37:03Z', rawAmount: '94091578160', inputUsdc: 21278.026, units: 94091.57816, pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', selectedAt: '2026-12-03T15:40:17.281Z', feedsAvailable: 4, feedsTotal: 4 },
      issue: null, positionUsd: 21402.11,
      assessment: { status: 'pool_dependent', label: 'Depends on the largest pool', reason: 'The position fits at baseline P10. Capacity falls below the position when the largest pool is removed.', baselineP10Usd: 31033.483680962658, outageP10Usd: 7368.231008807761, removedPool: { address: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', volumeShare: 0.6674554338512271 }, candleAt: '2026-12-03T15:00:00.000Z', markAt: '2026-12-03T15:45:18.001Z', provider: 'GeckoTerminal public API' },
      quote: { outputUsdc: 21104.52, receivedAt: '2026-12-03T15:45:18.4Z', venues: ['Meteora'] },
    },
    {
      mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', symbol: 'JUP', checkedAt: '2026-12-03T15:40:17.283Z',
      sample: { tx: '4upoX1UuxEe4SWdhKvaKdt1CzAQCYfjAvspS14x6t5hVspCtmj5nUUuZZL1KCmZPtZydzziwhY9WnTrnvUSKC3cM', tradedAt: '2026-12-03T15:37:03Z', rawAmount: '94091578160', inputUsdc: 21278.026, units: 94091.57816, pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', selectedAt: '2026-12-03T15:40:17.281Z', feedsAvailable: 4, feedsTotal: 4 },
      issue: null, positionUsd: 21311.4,
      assessment: null,
      quote: null,
    },
  ],
};

/* ------------------------------------------------------------------------------------------------
 * Contract v2 fixtures (docs/api-contract-v2.md §7). Hand-written to the agreed shapes; the backend
 * replaces them with recorded responses under the same export names.
 * ---------------------------------------------------------------------------------------------- */

const ATTRIBUTION = { text: 'Data by CoinGecko', url: 'https://www.coingecko.com/en/api' };
const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const WOJ_MINT = '98kfW2pQnB7xYv4Lm9sRt3cD6eF8gH1jK5nP7qS2tpump';

const bucket = (hour, buyUsd, sellUsd, trades) => ({
  hourStart: `2026-12-0${hour < 24 ? 3 : 4}T${String(hour % 24).padStart(2, '0')}:00:00.000Z`, buyUsd, sellUsd, trades,
});

export const insightsV2Jup = {
  capturedAt: '2026-12-04T00:43:14.696Z',
  provider: 'CoinGecko API · Pro',
  attribution: ATTRIBUTION,
  flow24h: {
    buyUsd: 1_704_318.4, sellUsd: 255_604.9, sellShare: 0.13, trades: 18_280, anomalousExcluded: 3,
    windowStart: '2026-12-03T00:43:00.000Z', windowEnd: '2026-12-04T00:43:00.000Z',
    coverage: { requested: '24h', complete: true, tradesFetched: 18_280, pools: 4, note: null },
    buckets: [
      bucket(1, 48_120.3, 6_810.2, 520), bucket(2, 41_302.8, 5_702.6, 440), bucket(3, 36_014.9, 5_011.4, 390),
      bucket(4, 33_210.5, 4_604.8, 360), bucket(5, 29_118.2, 3_812.9, 310), bucket(6, 27_402.6, 3_509.1, 290),
      bucket(7, 31_244.0, 4_318.7, 330), bucket(8, 44_506.1, 6_402.3, 470), bucket(9, 58_311.7, 8_709.5, 620),
      bucket(10, 72_040.4, 11_018.6, 780), bucket(11, 81_225.9, 12_204.1, 870), bucket(12, 90_410.2, 13_612.8, 960),
      bucket(13, 96_118.6, 14_803.4, 1030), bucket(14, 103_207.3, 16_104.9, 1100), bucket(15, 112_409.8, 17_215.2, 1200),
      bucket(16, 118_320.5, 17_806.7, 1260), bucket(17, 121_015.2, 19_010.3, 1300), bucket(18, 109_402.7, 17_604.5, 1170),
      bucket(19, 97_118.4, 15_108.9, 1040), bucket(20, 88_206.3, 13_212.6, 940), bucket(21, 79_310.9, 11_604.2, 850),
      bucket(22, 71_204.1, 10_206.8, 760), bucket(23, 64_118.5, 9_011.3, 690), bucket(24, 56_007.5, 7_816.1, 600),
    ],
  },
  largeSells: [
    { usd: 41_023.3, at: '2026-12-04T00:41:59Z', tx: '3FGiQ2mB4Pu3sB2dwbJ4N8bJvTtjVmcvgwMF2gGvE1nM7m4Y1nE9J4wZx8H1k7UqL3o9pT6sD2fG5hJ8kL1mN3bX', pool: 'HfgjRHhLkcTe8v7LBmJ1QbW5uDz3yYpG4nM2kS9rA6xB', dex: 'Meteora', trader: 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf' },
    { usd: 28_640.1, at: '2026-12-03T21:12:04Z', tx: '5Yq1rRkqA4Pu3sB2dwbJ4N8bJvTtjVmcvgwMF2gGvE1nM7m4Y1nE9J4wZx8H1k7UqL3o9pT6sD2fG5hJ8kL1mN3b', pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', trader: '7vQmXz2pR8kL4nT6wY9cB1dF3gH5jK7mN9pQ2rS4tU6v' },
    { usd: 19_880.0, at: '2026-12-03T17:48:40Z', tx: '2Ab4cD6eF8gH1jK3lM5nO7pQ9rS2tU4vW6xY8zA1bC3dE5fG7hJ9kL2mN4oP6qR8sT1uV3wX5yZ7aB9cD2eF4gH', pool: 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', dex: 'ZeroFi', trader: 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf' },
    { usd: 12_310.6, at: '2026-12-03T14:05:17Z', tx: '4upoX1UuxEe4SWdhKvaKdt1CzAQCYfjAvspS14x6t5hVspCtmj5nUUuZZL1KCmZPtZydzziwhY9WnTrnvUSKC3cM', pool: '4Ui93szPqW8bN2xL7kR5tY1mZ6cV3dF9gH2jK4lM8nO', dex: 'Orca', trader: '9kLmN2pQ4rS6tU8vW1xY3zA5bC7dE9fG2hJ4kL6mN8pQ' },
    { usd: 9_705.2, at: '2026-12-03T09:31:52Z', tx: null, pool: 'BhQEcT4Lq8UwN9zrEF61kd7JmP2sVyX3aG5hR6tW8uY1', dex: 'Meteora', trader: null },
  ],
  topTraders: {
    scope: 'all-time',
    items: [
      { address: 'BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf', realizedPnlUsd: 183_134_958.4, unrealizedPnlUsd: null, buyCount: 132_977, sellCount: 374_148, buyUsd: 91_862_429.2, sellUsd: 274_997_387.6, avgBuyPriceUsd: 1.1012, avgSellPriceUsd: 1.0339, botLike: true, explorerUrl: 'https://solscan.io/account/BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf' },
      { address: '7vQmXz2pR8kL4nT6wY9cB1dF3gH5jK7mN9pQ2rS4tU6v', realizedPnlUsd: 41_207_119.8, unrealizedPnlUsd: 2_104_330.1, buyCount: 48_210, sellCount: 51_904, buyUsd: 98_410_221.0, sellUsd: 110_204_118.3, avgBuyPriceUsd: 0.9821, avgSellPriceUsd: 1.0412, botLike: true, explorerUrl: 'https://solscan.io/account/7vQmXz2pR8kL4nT6wY9cB1dF3gH5jK7mN9pQ2rS4tU6v' },
      { address: '9kLmN2pQ4rS6tU8vW1xY3zA5bC7dE9fG2hJ4kL6mN8pQ', realizedPnlUsd: 12_903_440.5, unrealizedPnlUsd: null, buyCount: 412, sellCount: 1_206, buyUsd: 58_120_004.7, sellUsd: 71_018_332.9, avgBuyPriceUsd: 0.7412, avgSellPriceUsd: 1.1804, botLike: false, explorerUrl: 'https://solscan.io/account/9kLmN2pQ4rS6tU8vW1xY3zA5bC7dE9fG2hJ4kL6mN8pQ' },
      { address: '3cD5eF7gH9jK2lM4nP6qR8sT1uV3wX5yZ7aB9cD2eF4g', realizedPnlUsd: 6_410_227.0, unrealizedPnlUsd: 880_112.4, buyCount: 9_840, sellCount: 10_122, buyUsd: 49_302_118.6, sellUsd: 55_118_904.2, avgBuyPriceUsd: 0.8904, avgSellPriceUsd: 0.9712, botLike: true, explorerUrl: 'https://solscan.io/account/3cD5eF7gH9jK2lM4nP6qR8sT1uV3wX5yZ7aB9cD2eF4g' },
      { address: 'Fq2rS4tU6vW8xY1zA3bC5dE7fG9hJ2kL4mN6pQ8rS1tU', realizedPnlUsd: 3_118_900.2, unrealizedPnlUsd: null, buyCount: 118, sellCount: 94, buyUsd: 39_880_112.0, sellUsd: 42_004_118.8, avgBuyPriceUsd: 0.6102, avgSellPriceUsd: 0.9980, botLike: false, explorerUrl: 'https://solscan.io/account/Fq2rS4tU6vW8xY1zA3bC5dE7fG9hJ2kL4mN6pQ8rS1tU' },
      { address: 'Hn4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS', realizedPnlUsd: 2_204_118.7, unrealizedPnlUsd: 410_002.3, buyCount: 2_310, sellCount: 2_804, buyUsd: 35_118_204.3, sellUsd: 38_012_440.1, avgBuyPriceUsd: 0.9201, avgSellPriceUsd: 0.9910, botLike: true, explorerUrl: 'https://solscan.io/account/Hn4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS' },
      { address: 'Kp6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU', realizedPnlUsd: 1_804_330.9, unrealizedPnlUsd: null, buyCount: 61, sellCount: 48, buyUsd: 27_204_118.0, sellUsd: 29_118_004.2, avgBuyPriceUsd: 0.7001, avgSellPriceUsd: 0.8612, botLike: false, explorerUrl: 'https://solscan.io/account/Kp6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU' },
      { address: 'Mr8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW', realizedPnlUsd: 1_210_004.4, unrealizedPnlUsd: 120_118.9, buyCount: 1_402, sellCount: 1_388, buyUsd: 23_880_004.1, sellUsd: 25_004_118.6, avgBuyPriceUsd: 0.9712, avgSellPriceUsd: 1.0204, botLike: false, explorerUrl: 'https://solscan.io/account/Mr8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW' },
      { address: 'Pt1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW9xY', realizedPnlUsd: 802_118.3, unrealizedPnlUsd: null, buyCount: 24, sellCount: 19, buyUsd: 14_204_118.0, sellUsd: 15_704_330.5, avgBuyPriceUsd: 0.5102, avgSellPriceUsd: 0.7412, botLike: false, explorerUrl: 'https://solscan.io/account/Pt1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW9xY' },
      { address: 'Rv3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW9xY2zA', realizedPnlUsd: 504_118.1, unrealizedPnlUsd: 42_004.0, buyCount: 310, sellCount: 298, buyUsd: 9_204_118.0, sellUsd: 10_004_118.4, avgBuyPriceUsd: 0.9810, avgSellPriceUsd: 1.0310, botLike: false, explorerUrl: 'https://solscan.io/account/Rv3xY5zA7bC9dE2fG4hJ6kL8mN1pQ3rS5tU7vW9xY2zA' },
    ],
    sellDominance: { top1: 0.41, top3: 0.68 },
  },
  holdersTrend: {
    days: 7, current: 825_256, start: 831_900, change: -6_644, changePct: -0.8, direction: 'flat',
    points: [
      ['2026-11-27T00:30:00.000Z', 831_900], ['2026-11-27T12:30:00.000Z', 831_402], ['2026-11-28T00:30:00.000Z', 830_918],
      ['2026-11-28T12:30:00.000Z', 830_207], ['2026-11-29T00:30:00.000Z', 829_804], ['2026-11-29T12:30:00.000Z', 829_118],
      ['2026-11-30T00:30:00.000Z', 828_610], ['2026-11-30T12:30:00.000Z', 828_902], ['2026-12-01T00:30:00.000Z', 828_104],
      ['2026-12-01T12:30:00.000Z', 827_512], ['2026-12-02T00:30:00.000Z', 826_980], ['2026-12-02T12:30:00.000Z', 826_404],
      ['2026-12-03T00:30:00.000Z', 825_910], ['2026-12-03T12:30:00.000Z', 825_502], ['2026-12-04T00:46:42.785Z', 825_256],
    ],
  },
  token: { gtScore: 90, holders: 825_256, mintAuthority: false, freezeAuthority: false, top10HolderPct: 65.3 },
  concentration: { largestPoolShare: 0.69, hhi: 0.52 },
  sellSideParticipationHint: { value: 8, text: 'Sells are only 13% of recent volume, so an 8% participation still leaves you below the quietest sell-side hours.' },
  impact: {
    lambdaPctPerKUsd: 0.012, r2: 0.31, sampleMinutes: 1380, method: 'minute-regression-v1', capacityForBudgetUsd: null,
    curve: [
      { sellUsd: 500, expectedImpactPct: 0.006 }, { sellUsd: 1000, expectedImpactPct: 0.012 }, { sellUsd: 2500, expectedImpactPct: 0.03 },
      { sellUsd: 5000, expectedImpactPct: 0.06 }, { sellUsd: 10_000, expectedImpactPct: 0.12 }, { sellUsd: 25_000, expectedImpactPct: 0.3 },
      { sellUsd: 50_000, expectedImpactPct: 0.6 }, { sellUsd: 100_000, expectedImpactPct: 1.2 },
    ],
    quoteGapPct: null,
  },
  stampede: {
    level: 'calm', score: 0.12, currentHourSellShare: 0.12, baselineSellShare: 0.13, zScore: -0.3,
    largeSellCluster: { count: 1, windowMinutes: 60, threshold: 2 },
    signals: [
      { code: 'TOP_TRADER_SELLING', active: false, text: 'The dominant seller has not sold in the last hour.' },
      { code: 'HOLDERS_FALLING', active: false, text: 'Holders moved −0.8% over 7 days, inside the flat band.' },
      { code: 'SELL_SHARE_SPIKE', active: false, text: 'This hour’s sell share is 12% against a 13% baseline (z = −0.3).' },
    ],
  },
  warnings: [
    { code: 'SELL_DOMINANCE_HIGH', severity: 'warn', text: 'One wallet made 41% of the sells among the top traders of this token.' },
    { code: 'pool_concentration', severity: 'warn', text: 'ZeroFi carries 69% of tracked volume. An outage there removes most exit capacity.' },
  ],
  reasons: { flow24h: null, topTraders: null, holdersTrend: null, largeSells: null, token: null, concentration: null },
};

export const insightsV2Thin = {
  capturedAt: '2026-12-04T00:43:51.102Z',
  provider: 'CoinGecko API · Pro',
  attribution: ATTRIBUTION,
  flow24h: {
    buyUsd: 61_204.2, sellUsd: 94_118.7, sellShare: 0.606, trades: 2_400, anomalousExcluded: 12,
    windowStart: '2026-12-03T19:10:00.000Z', windowEnd: '2026-12-04T00:43:00.000Z',
    coverage: { requested: '24h', complete: false, tradesFetched: 2_400, pools: 1, note: 'Fetched the last 2,400 trades, covering 19:10–00:43 UTC.' },
    buckets: [
      ...Array.from({ length: 18 }, (_, index) => bucket(index + 1, 0, 0, 0)),
      bucket(19, 8_204.1, 9_118.3, 310), bucket(20, 12_410.6, 17_204.9, 480), bucket(21, 14_118.2, 21_880.4, 520),
      bucket(22, 11_204.7, 18_402.1, 440), bucket(23, 9_118.4, 16_204.8, 390), bucket(24, 6_148.2, 11_308.2, 260),
    ],
  },
  largeSells: null,
  topTraders: {
    scope: 'all-time',
    items: [
      { address: 'DevWa11etXk3nP7qR2sT5uV8wY1zA4bC6dE9fG2hJ5kL', realizedPnlUsd: 412_118.3, unrealizedPnlUsd: null, buyCount: 3, sellCount: 41, buyUsd: 1_204.0, sellUsd: 418_330.2, avgBuyPriceUsd: 0.00002, avgSellPriceUsd: 0.00114, botLike: false, explorerUrl: 'https://solscan.io/account/DevWa11etXk3nP7qR2sT5uV8wY1zA4bC6dE9fG2hJ5kL' },
      { address: 'Snip3rBotQ4rS6tU8vW1xY3zA5bC7dE9fG2hJ4kL6mN8', realizedPnlUsd: 61_204.9, unrealizedPnlUsd: 2_118.0, buyCount: 2_410, sellCount: 2_388, buyUsd: 84_118.2, sellUsd: 97_204.6, avgBuyPriceUsd: 0.00091, avgSellPriceUsd: 0.00108, botLike: true, explorerUrl: 'https://solscan.io/account/Snip3rBotQ4rS6tU8vW1xY3zA5bC7dE9fG2hJ4kL6mN8' },
      { address: '6gH8jK1lM3nP5qR7sT9uV2wX4yZ6aB8cD1eF3gH5jK7l', realizedPnlUsd: 12_004.1, unrealizedPnlUsd: null, buyCount: 18, sellCount: 22, buyUsd: 31_118.0, sellUsd: 41_204.3, avgBuyPriceUsd: 0.00084, avgSellPriceUsd: 0.00102, botLike: false, explorerUrl: 'https://solscan.io/account/6gH8jK1lM3nP5qR7sT9uV2wX4yZ6aB8cD1eF3gH5jK7l' },
      { address: '2hJ4kL6mN8pQ1rS3tU5vW7xY9zA2bC4dE6fG8hJ1kL3m', realizedPnlUsd: 4_118.6, unrealizedPnlUsd: 880.1, buyCount: 9, sellCount: 7, buyUsd: 14_204.0, sellUsd: 16_118.9, avgBuyPriceUsd: 0.00079, avgSellPriceUsd: 0.00098, botLike: false, explorerUrl: 'https://solscan.io/account/2hJ4kL6mN8pQ1rS3tU5vW7xY9zA2bC4dE6fG8hJ1kL3m' },
      { address: '4kL6mN8pQ1rS3tU5vW7xY9zA2bC4dE6fG8hJ1kL3mN5p', realizedPnlUsd: 1_204.2, unrealizedPnlUsd: null, buyCount: 4, sellCount: 3, buyUsd: 6_118.0, sellUsd: 7_204.1, avgBuyPriceUsd: 0.00088, avgSellPriceUsd: 0.00101, botLike: false, explorerUrl: 'https://solscan.io/account/4kL6mN8pQ1rS3tU5vW7xY9zA2bC4dE6fG8hJ1kL3mN5p' },
    ],
    sellDominance: { top1: 0.72, top3: 0.96 },
  },
  holdersTrend: {
    days: 7, current: 2_140, start: 2_418, change: -278, changePct: -11.5, direction: 'down',
    points: [
      ['2026-11-27T00:30:00.000Z', 2_418], ['2026-11-28T00:30:00.000Z', 2_402], ['2026-11-29T00:30:00.000Z', 2_388],
      ['2026-11-30T00:30:00.000Z', 2_361], ['2026-12-01T00:30:00.000Z', 2_310], ['2026-12-02T00:30:00.000Z', 2_244],
      ['2026-12-03T00:30:00.000Z', 2_188], ['2026-12-04T00:43:00.000Z', 2_140],
    ],
  },
  token: { gtScore: 38, holders: 2_140, mintAuthority: true, freezeAuthority: false, top10HolderPct: 71.4 },
  concentration: { largestPoolShare: 1, hhi: 1 },
  sellSideParticipationHint: { value: 2, text: 'Sells are 61% of the covered window; a 2% participation keeps you under the quietest sell-side hours.' },
  impact: {
    lambdaPctPerKUsd: 0.41, r2: 0.22, sampleMinutes: 290, method: 'minute-regression-v1', capacityForBudgetUsd: null,
    curve: [
      { sellUsd: 250, expectedImpactPct: 0.1 }, { sellUsd: 500, expectedImpactPct: 0.21 }, { sellUsd: 1000, expectedImpactPct: 0.41 },
      { sellUsd: 2500, expectedImpactPct: 1.03 }, { sellUsd: 5000, expectedImpactPct: 2.05 }, { sellUsd: 10_000, expectedImpactPct: 4.1 },
    ],
    quoteGapPct: null,
  },
  stampede: {
    level: 'elevated', score: 0.58, currentHourSellShare: 0.65, baselineSellShare: 0.58, zScore: 1.4,
    largeSellCluster: { count: 3, windowMinutes: 60, threshold: 2 },
    signals: [
      { code: 'TOP_TRADER_SELLING', active: false, text: 'The dominant seller has not sold in the last hour.' },
      { code: 'HOLDERS_FALLING', active: true, text: 'Holders fell 11.5% over 7 days.' },
      { code: 'SELL_SHARE_SPIKE', active: true, text: 'This hour’s sell share is 65% against a 58% baseline (z = 1.4), with 3 large sells in 60 minutes.' },
    ],
  },
  warnings: [
    { code: 'mint_authority_active', severity: 'block', text: 'Mint authority is still active: supply can be inflated while you exit.' },
    { code: 'SELL_DOMINANCE_HIGH', severity: 'warn', text: 'One wallet made 72% of the sells among the top traders of this token.' },
    { code: 'HOLDERS_FALLING', severity: 'warn', text: 'Holders fell 11.5% over the last 7 days.' },
    { code: 'single_pool', severity: 'warn', text: 'Only one USDC pool exists. Capacity drops to zero if it goes offline.' },
    { code: 'FLOW_COVERAGE_PARTIAL', severity: 'info', text: 'Trade history covers 19:10–00:43 UTC, not the full 24 hours.' },
  ],
  reasons: { flow24h: null, topTraders: null, holdersTrend: null, largeSells: 'Only 2,400 trades were fetched; the large-sell list needs the full window.', token: null, concentration: null },
};

export const exitPlanJup = {
  asOf: '2026-12-04T00:50:00.000Z',
  provider: 'CoinGecko API · Pro',
  attribution: ATTRIBUTION,
  mint: JUP_MINT,
  token: { symbol: 'JUP', name: 'Jupiter', image: null },
  sizeUsd: 5000, maxLossPct: 3,
  verdict: 'fits',
  verdictText: 'A $5,000 exit fits the P10 hourly capacity with the largest pool offline.',
  capacity: { nowUsd: 184_000, p10Usd: 61_000, p10OutageUsd: 23_000, windowDays: 28, participationShare: 0.05, lossBudgetUsd: 150 },
  ladder: {
    source: 'Jupiter Swap V2',
    slices: [
      { sizeUsd: 1250, outUsd: 1246.1, priceImpactPct: 0.08, gapBps: 3 },
      { sizeUsd: 1250, outUsd: 1245.3, priceImpactPct: 0.09, gapBps: 9 },
      { sizeUsd: 1250, outUsd: 1244.6, priceImpactPct: 0.11, gapBps: 15 },
      { sizeUsd: 1250, outUsd: 1243.9, priceImpactPct: 0.14, gapBps: 21 },
    ],
    totalOutUsd: 4979.9, avgImpactPct: 0.11, recommendedSliceUsd: 1250,
  },
  insights: insightsV2Jup,
  impact: { ...insightsV2Jup.impact, capacityForBudgetUsd: 12_500, quoteGapPct: 0.07 },
  timing: {
    basis: '28d hourly pool history, UTC hour of day',
    profile: [
      [70, 22], [62, 19], [55, 16], [44, 11], [41, 9], [43, 10], [52, 14], [66, 21], [84, 30], [103, 38], [118, 44], [131, 49],
      [142, 54], [158, 61], [166, 66], [171, 68], [163, 63], [149, 57], [134, 50], [121, 45], [108, 40], [96, 35], [86, 30], [77, 26],
    ].map(([median, p10], hourUtc) => ({ hourUtc, medianCapacityUsd: median * 1000, p10CapacityUsd: p10 * 1000 })),
    bestWindows: [
      { startUtc: 13, endUtc: 17, p10CapacityUsd: 61_000 },
      { startUtc: 9, endUtc: 12, p10CapacityUsd: 46_000 },
      { startUtc: 18, endUtc: 20, p10CapacityUsd: 45_000 },
    ],
    worstHours: [3, 4, 5],
    nextBestStart: '2026-12-04T13:00:00.000Z',
  },
  stampede: insightsV2Jup.stampede,
  exitScore: {
    value: 78, band: 'open',
    contributions: [
      { factor: 'size_vs_p10', points: 30, max: 35, text: '$5,000 is 8% of the P10 hourly capacity.' },
      { factor: 'impact', points: 18, max: 20, text: 'Expected slippage 0.06% for the full size.' },
      { factor: 'dominance', points: 8, max: 15, text: 'One wallet made 41% of top-trader sells.' },
      { factor: 'holders', points: 10, max: 10, text: 'Holders flat over 7 days.' },
      { factor: 'concentration', points: 7, max: 10, text: 'Largest pool holds 69% of volume.' },
      { factor: 'stampede', points: 5, max: 10, text: 'Calm.' },
    ],
    calibration: { source: 'Live Proof', samples: 212, withinBandShare: 0.91, note: 'Share of real purchases whose observed impact fell inside the band the score predicted.' },
  },
  blockers: insightsV2Jup.warnings,
  confidence: { level: 'high', reasons: ['28 days of hourly pool history', 'flow window complete', '4 pools tracked'] },
  actions: {
    blink: `https://ahaform.tech/actions/exit?mint=${JUP_MINT}&usd=1250`,
    dialTo: `https://dial.to/?action=solana-action:${encodeURIComponent(`https://ahaform.tech/actions/exit?mint=${JUP_MINT}&usd=1250`)}`,
    watch: `https://ahaform.tech/markets/${JUP_MINT}#watch-panel`,
  },
  reasons: {},
};

export const exitPlanBlocked = {
  asOf: '2026-12-04T00:51:12.000Z',
  provider: 'CoinGecko API · Pro',
  attribution: ATTRIBUTION,
  mint: WOJ_MINT,
  token: { symbol: 'WOJ', name: 'Wojak Season', image: null },
  sizeUsd: 5000, maxLossPct: 3,
  verdict: 'blocked',
  verdictText: 'Mint authority is still active and one pool carries all volume: a $5,000 exit cannot be relied on.',
  capacity: { nowUsd: 9_200, p10Usd: 1_400, p10OutageUsd: 0, windowDays: 6, participationShare: 0.05, lossBudgetUsd: 150 },
  ladder: {
    source: 'Jupiter Swap V2',
    slices: [
      { sizeUsd: 1250, outUsd: 1197.4, priceImpactPct: 4.2, gapBps: 420 },
      { sizeUsd: 1250, outUsd: 1163.8, priceImpactPct: 6.9, gapBps: 690 },
    ],
    totalOutUsd: 2361.2, avgImpactPct: 5.55, recommendedSliceUsd: 250,
  },
  insights: insightsV2Thin,
  impact: { ...insightsV2Thin.impact, capacityForBudgetUsd: 366, quoteGapPct: 3.7 },
  timing: null,
  stampede: insightsV2Thin.stampede,
  exitScore: {
    value: 18, band: 'shut',
    contributions: [
      { factor: 'size_vs_p10', points: 2, max: 35, text: '$5,000 is 3.6× the P10 hourly capacity.' },
      { factor: 'impact', points: 1, max: 20, text: 'Expected slippage 2.05% for the full size.' },
      { factor: 'dominance', points: 2, max: 15, text: 'One wallet made 72% of top-trader sells.' },
      { factor: 'holders', points: 2, max: 10, text: 'Holders fell 11.5% over 7 days.' },
      { factor: 'concentration', points: 0, max: 10, text: 'A single pool carries all volume.' },
      { factor: 'stampede', points: 3, max: 10, text: 'Elevated: 3 large sells in the last hour.' },
    ],
    calibration: { source: 'Live Proof', samples: 212, withinBandShare: 0.91, note: 'Share of real purchases whose observed impact fell inside the band the score predicted.' },
  },
  blockers: insightsV2Thin.warnings,
  confidence: { level: 'low', reasons: ['6 days of hourly pool history', 'flow window partial (19:10–00:43 UTC)', '1 pool tracked'] },
  actions: {
    blink: `https://ahaform.tech/actions/exit?mint=${WOJ_MINT}&usd=250`,
    dialTo: `https://dial.to/?action=solana-action:${encodeURIComponent(`https://ahaform.tech/actions/exit?mint=${WOJ_MINT}&usd=250`)}`,
    watch: `https://ahaform.tech/markets/${WOJ_MINT}#watch-panel`,
  },
  reasons: { timing: 'Pool history covers 6 days; the timing profile needs at least 14.' },
};

const trade = (at, tx, pool, dex, token, tokenAmount, fillUsd, fillPriceUsd, refPriceUsd, anomalous = false) => {
  const slippagePct = Math.round((refPriceUsd - fillPriceUsd) / refPriceUsd * 100 * 1000) / 1000;
  return {
    at, tx, pool, dex, token, tokenAmount, fillUsd, fillPriceUsd, refPriceUsd, refSource: 'pool-minute-close',
    slippagePct, hiddenCostUsd: Math.round(Math.max(0, slippagePct / 100 * fillUsd) * 10000) / 10000, anomalous,
  };
};
const JUP = { mint: JUP_MINT, symbol: 'JUP' };
const WIF = { mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', symbol: 'WIF' };
const WOJ = { mint: WOJ_MINT, symbol: 'WOJ' };

export const executionReport = {
  asOf: '2026-12-04T01:20:00.000Z',
  provider: 'CoinGecko API · Pro',
  attribution: ATTRIBUTION,
  wallet: 'HJETrR2gYz7kN4mP6qS8tU1vW3xY5zA7bC9dE2fG4hJ6',
  mint: null,
  window: { days: 30, from: '2026-11-04T01:20:00.000Z', to: '2026-12-04T01:20:00.000Z' },
  coverage: { tradesFetched: 143, sellsScored: 12, complete: true, note: null },
  trades: [
    trade('2026-12-04T01:13:29Z', '2dmpQ7kR4sT6uV8wX1yZ3aB5cD7eF9gH2jK4lM6nP8qR1sT3uV5wX7yZ9aB2cD4eF6gH8jK1lM3nP5qR7sT9uV2w', '2t7nX4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ', 'raydium-clmm', WOJ, 1_820_440.2, 1_942.3, 0.0010669, 0.0011362),
    trade('2026-12-03T22:41:07Z', '3eFqR8sT1uV3wX5yZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8y', 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', 'zerofi', JUP, 9_120.5, 2_078.9, 0.22794, 0.22828),
    trade('2026-12-03T18:02:51Z', '4gHsT1uV3wX5yZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1a', '2t7nX4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ', 'raydium-clmm', WOJ, 2_410_118.0, 2_488.1, 0.0010324, 0.0011108),
    trade('2026-12-02T14:27:33Z', '5jKuV3wX5yZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3c', 'HfgjRHhLkcTe8v7LBmJ1QbW5uDz3yYpG4nM2kS9rA6xB', 'meteora', JUP, 18_440.0, 4_210.6, 0.22834, 0.22861),
    trade('2026-12-01T09:12:48Z', '6lMwX5yZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5e', '7qR9sT2uV4wX6yZ8aB1cD3eF5gH7jK9lM2nP4qR6sT8u', 'raydium', WIF, 2_104.3, 1_612.4, 0.76623, 0.77410),
    trade('2026-11-29T20:55:10Z', '7nPyZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7g', '2t7nX4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ', 'raydium-clmm', WOJ, 5_204_880.6, 4_610.2, 0.0008858, 0.0009770),
    trade('2026-11-27T11:40:02Z', '8qRaB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9j', 'Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW', 'zerofi', JUP, 31_002.8, 7_104.9, 0.22917, 0.22931),
    trade('2026-11-24T16:18:36Z', '9sTcD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9jK2l', '7qR9sT2uV4wX6yZ8aB1cD3eF5gH7jK9lM2nP4qR6sT8u', 'raydium', WIF, 4_880.0, 3_804.4, 0.77959, 0.79012),
    trade('2026-11-21T07:03:19Z', 'AuVeF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9jK2lM4n', '2t7nX4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ', 'raydium-clmm', WOJ, 980_204.1, 1_104.7, 0.0011270, 0.0011304),
    trade('2026-11-18T13:51:44Z', 'BwXgH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9jK2lM4nP6q', 'HfgjRHhLkcTe8v7LBmJ1QbW5uDz3yYpG4nM2kS9rA6xB', 'meteora', JUP, 12_880.4, 2_960.3, 0.22983, 0.23002),
    trade('2026-11-12T19:26:58Z', 'CyZjK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9jK2lM4nP6qR8s', '7qR9sT2uV4wX6yZ8aB1cD3eF5gH7jK9lM2nP4qR6sT8u', 'raydium', WIF, 1_204.0, 931.8, 0.77392, 0.77351),
    trade('2026-11-06T04:09:21Z', 'DzAlM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7gH9jK2lM4nP6qR8sT1u', '2t7nX4pQ6rS8tU1vW3xY5zA7bC9dE2fG4hJ6kL8mN1pQ', 'raydium-clmm', WOJ, 3_118_440.0, 2_804.8, 0.0008995, 0.0009880),
  ],
  totals: {
    sells: 12, soldUsd: 35_653.4, hiddenCostUsd: 1_060.95, hiddenCostPct: 2.98,
    worst: { tx: '7nPyZ7aB9cD2eF4gH6jK8lM1nP3qR5sT7uV9wX2yZ4aB6cD8eF1gH3jK5lM7nP9qR2sT4uV6wX8yZ1aB3cD5eF7g', slippagePct: 9.335, hiddenCostUsd: 430.36 },
  },
  byToken: [
    { mint: WOJ_MINT, symbol: 'WOJ', sells: 5, soldUsd: 12_950.1, hiddenCostUsd: 978.99, hiddenCostPct: 7.56 },
    { mint: WIF.mint, symbol: 'WIF', sells: 3, soldUsd: 6_348.6, hiddenCostUsd: 67.11, hiddenCostPct: 1.06 },
    { mint: JUP_MINT, symbol: 'JUP', sells: 4, soldUsd: 16_354.7, hiddenCostUsd: 14.86, hiddenCostPct: 0.09 },
  ],
  ladderComparison: [
    { mint: WOJ_MINT, symbol: 'WOJ', soldUsd: 12_950.1, actualCostUsd: 978.99, ladderCostUsd: 262.4, note: 'Ladder of 12 slices at today’s Jupiter quotes.' },
    { mint: JUP_MINT, symbol: 'JUP', soldUsd: 16_354.7, actualCostUsd: 14.86, ladderCostUsd: 9.8, note: 'Ladder of 4 slices at today’s Jupiter quotes.' },
    { mint: WIF.mint, symbol: 'WIF', soldUsd: 6_348.6, actualCostUsd: 67.11, ladderCostUsd: null, note: 'Jupiter returned no quote for WIF at this size.' },
  ],
  reasons: { trades: null, ladderComparison: null },
};
