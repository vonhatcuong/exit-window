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
  token: { gtScore: 82.4, holders: 418_903, mintAuthority: false, freezeAuthority: false, top10HolderPct: 0.31 },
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
  token: { gtScore: 41, holders: 1_203, mintAuthority: true, freezeAuthority: null, top10HolderPct: 0.74 },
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
