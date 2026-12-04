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

// ---- Contract v2 fixtures (docs/api-contract-v2.md). Generated from the recorded JSON; keep in sync by copying the files. ----

/** Section 1 for JUP with the Analyst key. Mirrors test/fixtures/insights-v2-jup.json. */
export const SAMPLE_INSIGHTS_V2 = {
  "capturedAt": "2026-12-04T01:52:02.824Z",
  "provider": "CoinGecko API · Pro",
  "attribution": {
    "text": "Data by CoinGecko",
    "url": "https://www.coingecko.com/en/api"
  },
  "flow24h": {
    "buyUsd": 186632.94024330413,
    "sellUsd": 189589.76682198112,
    "sellShare": 0.5039296226984034,
    "trades": 4672,
    "anomalousExcluded": 0,
    "windowStart": "2026-12-04T00:05:53.000Z",
    "windowEnd": "2026-12-04T01:52:02.824Z",
    "coverage": {
      "requested": "24h",
      "complete": false,
      "tradesFetched": 4672,
      "pools": 4,
      "note": "Fetched the last 4,672 trades, covering 00:05–01:52 UTC."
    },
    "buckets": [
      {
        "hourStart": "2026-12-03T02:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T03:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T04:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T05:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T06:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T07:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T08:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T09:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T10:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T11:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T12:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T13:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T14:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T15:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T16:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T17:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T18:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T19:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T20:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T21:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T22:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T23:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-04T00:00:00.000Z",
        "buyUsd": 118942.36385564446,
        "sellUsd": 133401.68117725194,
        "trades": 2844
      },
      {
        "hourStart": "2026-12-04T01:00:00.000Z",
        "buyUsd": 67690.57638765957,
        "sellUsd": 56188.085644729406,
        "trades": 1828
      }
    ]
  },
  "largeSells": [
    {
      "usd": 39092.395702599,
      "at": "2026-12-04T00:59:18.000Z",
      "tx": "2bXX17u1nFViB8xTABVTUdJwMd2JZen7cwgzKdEKyXRBEzdzdqdqXoCgKHtV1YmzbtGJREE7x3mK4N6SBh6zgy7A",
      "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
      "dex": "ZeroFi",
      "trader": "EYnzxBr42eQG9uPn2bqa18mFU5ViWeXRxjtfFboYFGNL"
    },
    {
      "usd": 36841.9942634991,
      "at": "2026-12-04T00:39:12.000Z",
      "tx": "3WNtZFiZuM6gtBbf9EyHQbNowvKy4oj16KbJrQ1nnPS3Mcs9TkrEqiYwrgELzSaUtY29BsuXi5JvXNhsAHoKgHZN",
      "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
      "dex": "ZeroFi",
      "trader": "E4KNYA8VJrE5fYc5WmFPiH4NL8FrxYGFWfqoJ1RBV3jn"
    },
    {
      "usd": 27108.759981994,
      "at": "2026-12-04T00:10:26.000Z",
      "tx": "5snVhKyjgY5SngSjM2CkoLaJSwq5NUX5YsgNy7Uh51P5zRqYDZ6Y52zpw5QezhcfTBDw5FcA9Wv7DEFW2QcbWBpj",
      "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
      "dex": "ZeroFi",
      "trader": "DXd5WAtzRECvGE8nGxkKJmgriaFtt1UfDr5GUkL6Sv1o"
    },
    {
      "usd": 9535.8007017881,
      "at": "2026-12-04T01:37:31.000Z",
      "tx": "37znYXVefz92A5gF63BrNAEqwPYjoVECgRhT5cT7H2Y7w9WzZqgbdxgTW85NMYTeHxKKReGyoUvhaGpytDYHZXNm",
      "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
      "dex": "ZeroFi",
      "trader": "2hLxcyi8AfeuXsQRG3NQrTymLP9m8kyzr4qUFeG3tt8P"
    },
    {
      "usd": 9535.8007017881,
      "at": "2026-12-04T01:37:31.000Z",
      "tx": "37znYXVefz92A5gF63BrNAEqwPYjoVECgRhT5cT7H2Y7w9WzZqgbdxgTW85NMYTeHxKKReGyoUvhaGpytDYHZXNm",
      "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
      "dex": "ZeroFi",
      "trader": "2hLxcyi8AfeuXsQRG3NQrTymLP9m8kyzr4qUFeG3tt8P"
    }
  ],
  "topTraders": {
    "scope": "all-time",
    "items": [
      {
        "address": "BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf",
        "realizedPnlUsd": 183134958.39333487,
        "unrealizedPnlUsd": 0,
        "buyCount": 132977,
        "sellCount": 374148,
        "buyUsd": 91862429.24374174,
        "sellUsd": 274997387.6370766,
        "avgBuyPriceUsd": 1.1012003328094893,
        "avgSellPriceUsd": 1.0338550775098196,
        "explorerUrl": "https://solscan.io/account/BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf",
        "botLike": true
      },
      {
        "address": "AmTRLjX9T8KktBBnw1F78DyDb17fr6L8BNpEgCPGs5eM",
        "realizedPnlUsd": 61149785.71019343,
        "unrealizedPnlUsd": 0,
        "buyCount": 40842,
        "sellCount": 81459,
        "buyUsd": 28109900.02446249,
        "sellUsd": 89259685.73465593,
        "avgBuyPriceUsd": 0.9570034257538129,
        "avgSellPriceUsd": 0.9386051179429278,
        "explorerUrl": "https://solscan.io/account/AmTRLjX9T8KktBBnw1F78DyDb17fr6L8BNpEgCPGs5eM",
        "botLike": true
      },
      {
        "address": "5BMVZjXKnPonffYUjHBeTnG947y8ohwLYK7Wss8MjpWs",
        "realizedPnlUsd": 47435060.97418692,
        "unrealizedPnlUsd": 0,
        "buyCount": 10053,
        "sellCount": 39004,
        "buyUsd": 15793800.32043489,
        "sellUsd": 63228861.29462181,
        "avgBuyPriceUsd": 1.076189578963714,
        "avgSellPriceUsd": 1.0603921104210186,
        "explorerUrl": "https://solscan.io/account/5BMVZjXKnPonffYUjHBeTnG947y8ohwLYK7Wss8MjpWs",
        "botLike": true
      },
      {
        "address": "4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS",
        "realizedPnlUsd": 37131552.45094935,
        "unrealizedPnlUsd": 0,
        "buyCount": 12634,
        "sellCount": 69677,
        "buyUsd": 10117941.607019266,
        "sellUsd": 47249494.05796862,
        "avgBuyPriceUsd": 0.5271069742467225,
        "avgSellPriceUsd": 0.4035852532688942,
        "explorerUrl": "https://solscan.io/account/4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS",
        "botLike": true
      },
      {
        "address": "3LkGTjNsF2zWc2ddBPHYyEJJZKqbdHJDgfjztxnjwL5R",
        "realizedPnlUsd": 35691698.18274313,
        "unrealizedPnlUsd": 0,
        "buyCount": 15170,
        "sellCount": 44413,
        "buyUsd": 10225736.1503064,
        "sellUsd": 45917434.333049536,
        "avgBuyPriceUsd": 0.9871522893949899,
        "avgSellPriceUsd": 1.0031439824487185,
        "explorerUrl": "https://solscan.io/account/3LkGTjNsF2zWc2ddBPHYyEJJZKqbdHJDgfjztxnjwL5R",
        "botLike": true
      },
      {
        "address": "Hq8MmCBFavX2GooSCk9XFp4Whue3wmC3jaZqk1zDgSXx",
        "realizedPnlUsd": 30586161.078456227,
        "unrealizedPnlUsd": 0,
        "buyCount": 50187,
        "sellCount": 56644,
        "buyUsd": 35710762.40252735,
        "sellUsd": 66296923.48098357,
        "avgBuyPriceUsd": 0.8322393044384158,
        "avgSellPriceUsd": 0.8810905151970968,
        "explorerUrl": "https://solscan.io/account/Hq8MmCBFavX2GooSCk9XFp4Whue3wmC3jaZqk1zDgSXx",
        "botLike": true
      },
      {
        "address": "DkaA821Ptwfskum5Q3XfeES5TYcstaz4jqbyfwE5g3nS",
        "realizedPnlUsd": 30240586.196213093,
        "unrealizedPnlUsd": 0,
        "buyCount": 136663,
        "sellCount": 168500,
        "buyUsd": 81065241.85414211,
        "sellUsd": 111305828.05035521,
        "avgBuyPriceUsd": 0.6247732067776284,
        "avgSellPriceUsd": 0.7704430554361493,
        "explorerUrl": "https://solscan.io/account/DkaA821Ptwfskum5Q3XfeES5TYcstaz4jqbyfwE5g3nS",
        "botLike": true
      },
      {
        "address": "BEmUSjqs7mpgaSXw6QdrePfTsD8aQHbdtnqUxa63La6E",
        "realizedPnlUsd": 28741358.166355763,
        "unrealizedPnlUsd": 0,
        "buyCount": 661195,
        "sellCount": 788352,
        "buyUsd": 75196434.89335394,
        "sellUsd": 103937793.0597097,
        "avgBuyPriceUsd": 0.9024253949010206,
        "avgSellPriceUsd": 0.8518162331155205,
        "explorerUrl": "https://solscan.io/account/BEmUSjqs7mpgaSXw6QdrePfTsD8aQHbdtnqUxa63La6E",
        "botLike": true
      },
      {
        "address": "1MzeQWk2QHC4o61BMNw1nfMyRfSoRed5C2hq9fGaShX",
        "realizedPnlUsd": 26815505.02864363,
        "unrealizedPnlUsd": 0,
        "buyCount": 17537,
        "sellCount": 58391,
        "buyUsd": 11262054.303541547,
        "sellUsd": 38077559.33218518,
        "avgBuyPriceUsd": 1.0449790459329904,
        "avgSellPriceUsd": 0.9944395115221702,
        "explorerUrl": "https://solscan.io/account/1MzeQWk2QHC4o61BMNw1nfMyRfSoRed5C2hq9fGaShX",
        "botLike": true
      },
      {
        "address": "7rhxnLV8C77o6d8oz26AgK8x8m5ePsdeRawjqvojbjnQ",
        "realizedPnlUsd": 20033345.707388446,
        "unrealizedPnlUsd": -29133584.921161547,
        "buyCount": 271474,
        "sellCount": 208793,
        "buyUsd": 345734726.766946,
        "sellUsd": 322003472.42696303,
        "avgBuyPriceUsd": 0.7151336810555663,
        "avgSellPriceUsd": 0.7625771828854271,
        "explorerUrl": "https://solscan.io/account/7rhxnLV8C77o6d8oz26AgK8x8m5ePsdeRawjqvojbjnQ",
        "botLike": true
      }
    ],
    "sellDominance": {
      "top1": 0.27704598975014333,
      "top3": 0.6094143208340972
    }
  },
  "holdersTrend": {
    "days": 7,
    "current": 825264,
    "start": 827494,
    "change": -2230,
    "changePct": -0.3,
    "direction": "flat",
    "points": [
      [
        "2026-11-27T02:27:53.649Z",
        827494
      ],
      [
        "2026-11-27T08:00:50.646Z",
        827512
      ],
      [
        "2026-11-28T01:45:23.999Z",
        827569
      ],
      [
        "2026-11-29T15:18:16.449Z",
        827662
      ],
      [
        "2026-11-29T23:07:59.900Z",
        827622
      ],
      [
        "2026-11-30T09:01:02.782Z",
        827632
      ],
      [
        "2026-12-01T00:43:48.372Z",
        827221
      ],
      [
        "2026-12-01T08:50:32.933Z",
        825237
      ],
      [
        "2026-12-01T10:20:27.270Z",
        825233
      ],
      [
        "2026-12-01T11:44:07.476Z",
        825212
      ],
      [
        "2026-12-01T13:25:26.844Z",
        825212
      ],
      [
        "2026-12-01T14:57:59.303Z",
        825182
      ],
      [
        "2026-12-01T16:33:03.808Z",
        825181
      ],
      [
        "2026-12-01T18:28:51.114Z",
        825164
      ],
      [
        "2026-12-01T19:50:13.412Z",
        825164
      ],
      [
        "2026-12-01T21:32:23.215Z",
        825169
      ],
      [
        "2026-12-01T23:03:56.064Z",
        825177
      ],
      [
        "2026-12-02T00:37:36.911Z",
        825187
      ],
      [
        "2026-12-02T02:28:16.837Z",
        825193
      ],
      [
        "2026-12-02T03:59:53.710Z",
        825204
      ],
      [
        "2026-12-02T05:28:48.037Z",
        825202
      ],
      [
        "2026-12-02T07:07:13.609Z",
        825188
      ],
      [
        "2026-12-02T08:29:05.369Z",
        825179
      ],
      [
        "2026-12-02T09:51:17.063Z",
        825167
      ],
      [
        "2026-12-02T11:36:51.228Z",
        825170
      ],
      [
        "2026-12-02T12:55:56.074Z",
        825188
      ],
      [
        "2026-12-02T14:31:13.918Z",
        825169
      ],
      [
        "2026-12-02T15:57:13.509Z",
        825155
      ],
      [
        "2026-12-02T17:26:45.334Z",
        825157
      ],
      [
        "2026-12-02T19:11:15.236Z",
        825180
      ],
      [
        "2026-12-02T20:35:33.972Z",
        825193
      ],
      [
        "2026-12-02T22:13:37.768Z",
        825231
      ],
      [
        "2026-12-03T00:08:55.962Z",
        825228
      ],
      [
        "2026-12-03T01:43:40.735Z",
        825263
      ],
      [
        "2026-12-03T03:07:08.536Z",
        825279
      ],
      [
        "2026-12-03T04:48:57.780Z",
        825272
      ],
      [
        "2026-12-03T06:16:55.167Z",
        825279
      ],
      [
        "2026-12-03T08:04:44.529Z",
        825272
      ],
      [
        "2026-12-03T09:24:23.437Z",
        825261
      ],
      [
        "2026-12-03T10:41:15.755Z",
        825240
      ],
      [
        "2026-12-03T12:21:35.051Z",
        825214
      ],
      [
        "2026-12-03T13:45:17.208Z",
        825247
      ],
      [
        "2026-12-03T15:11:07.992Z",
        825267
      ],
      [
        "2026-12-03T16:55:18.741Z",
        825263
      ],
      [
        "2026-12-03T18:15:58.055Z",
        825256
      ],
      [
        "2026-12-03T19:51:28.734Z",
        825240
      ],
      [
        "2026-12-03T21:14:27.456Z",
        825254
      ],
      [
        "2026-12-03T22:34:00.158Z",
        825229
      ],
      [
        "2026-12-04T00:13:56.268Z",
        825254
      ],
      [
        "2026-12-04T01:36:56.808Z",
        825264
      ]
    ]
  },
  "impact": {
    "lambdaPctPerKUsd": 0.009465,
    "r2": 0.0492,
    "sampleMinutes": 109,
    "method": "minute-regression-v1",
    "capacityForBudgetUsd": null,
    "curve": [
      {
        "sellUsd": 1000,
        "expectedImpactPct": 0.0095
      },
      {
        "sellUsd": 5000,
        "expectedImpactPct": 0.0473
      },
      {
        "sellUsd": 25000,
        "expectedImpactPct": 0.2366
      }
    ],
    "quoteGapPct": null
  },
  "stampede": null,
  "token": {
    "gtScore": 89.6103896103896,
    "holders": 825254,
    "mintAuthority": false,
    "freezeAuthority": false,
    "top10HolderPct": 64.6451
  },
  "concentration": {
    "largestPoolShare": 0.666700220567739,
    "hhi": 0.5042354049160892
  },
  "sellSideParticipationHint": {
    "value": 1.98,
    "text": "Sells were 50% of observed volume, so each 1% participation in two-way volume is about 2.0% of sell-side flow. The P10 budget still counts both directions."
  },
  "warnings": [
    {
      "code": "FLOW_COVERAGE_PARTIAL",
      "severity": "info",
      "text": "Fetched the last 4,672 trades, covering 00:05–01:52 UTC. Flow figures describe that window, not a full day."
    },
    {
      "code": "top10_holders_high",
      "severity": "warn",
      "text": "The top 10 holders control 65% of supply, so one holder can absorb the liquidity your exit needs."
    }
  ],
  "reasons": {
    "stampede": "Stampede needs 3 hourly buckets with at least 5 trades; 1 were available."
  }
};

/** Section 1 for a thin token: partial coverage, SELL_DOMINANCE_HIGH, HOLDERS_FALLING, one block. Mirrors test/fixtures/insights-v2-thin.json. */
export const SAMPLE_INSIGHTS_V2_THIN = {
  "capturedAt": "2026-12-04T01:52:13.638Z",
  "provider": "CoinGecko API · Pro",
  "attribution": {
    "text": "Data by CoinGecko",
    "url": "https://www.coingecko.com/en/api"
  },
  "flow24h": {
    "buyUsd": 577334.9851585309,
    "sellUsd": 598319.9967855329,
    "sellShare": 0.5089248172079794,
    "trades": 2723,
    "anomalousExcluded": 0,
    "windowStart": "2026-12-04T01:18:26.000Z",
    "windowEnd": "2026-12-04T01:52:13.638Z",
    "coverage": {
      "requested": "24h",
      "complete": false,
      "tradesFetched": 2723,
      "pools": 4,
      "note": "Fetched the last 2,723 trades, covering 01:18–01:52 UTC."
    },
    "buckets": [
      {
        "hourStart": "2026-12-03T02:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T03:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T04:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T05:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T06:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T07:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T08:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T09:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T10:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T11:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T12:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T13:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T14:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T15:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T16:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T17:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T18:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T19:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T20:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T21:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T22:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-03T23:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-04T00:00:00.000Z",
        "buyUsd": 0,
        "sellUsd": 0,
        "trades": 0
      },
      {
        "hourStart": "2026-12-04T01:00:00.000Z",
        "buyUsd": 577334.9851585309,
        "sellUsd": 598319.9967855329,
        "trades": 2723
      }
    ]
  },
  "largeSells": [
    {
      "usd": 6571.264597460269,
      "at": "2026-12-04T01:28:06.000Z",
      "tx": "5f7HaZwUXSELZMFc9xTAi2eTW9tX8fRu4VmByoEBV3NyE6SZv94tfXny3WJFd7Bug7pfLvsZHjgfPPRWTQHC2zG6",
      "pool": "FJs4LN9SpSUW5gdePMbBitncsLfh7ZvE7r4XaVUQ7LXt",
      "dex": "Meteora",
      "trader": "CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY"
    },
    {
      "usd": 6515.468929864902,
      "at": "2026-12-04T01:19:36.000Z",
      "tx": "2XkNV6qJLVq4y4rd19NS7wBcAixpaFk9GYmtW2EFK1xgnLLzDb1K846QxLqZmGx9k3vaVKMkh1BQkVQxEAkoHzqk",
      "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
      "dex": "Raydium CLMM",
      "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
    },
    {
      "usd": 5288.654513337348,
      "at": "2026-12-04T01:39:24.000Z",
      "tx": "2tK6H6kZQwaFLDVo3wH9wj2717HiBruakYimWErP8b6SDcEyWjerR2h5aYpQJr3iCSK3uyuAuMXRJfaWVxB4cPrk",
      "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
      "dex": "Raydium CLMM",
      "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
    },
    {
      "usd": 4491.9898115377155,
      "at": "2026-12-04T01:19:14.000Z",
      "tx": "AuqbiY4bduaxnjEHJ4juUD4aX77q1thUERtaBP7RjBHasDrzDNNtueNENygfVjLH9JZPTvUagqtU3Do6Vsog16m",
      "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
      "dex": "Raydium CLMM",
      "trader": "HYe4vSaEGqQKnDrxWDrk3o5H2gznv7qtij5G6NNG8WHd"
    },
    {
      "usd": 4323.259884618142,
      "at": "2026-12-04T01:21:32.000Z",
      "tx": "34NWJdTdgs8atfGhdrNHMEeBV83q2xoYxssBDRpxvUqtRH7ShRLXEDWS57oEvyzbRXTK1gMojwDaaNatgH7GH2vz",
      "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
      "dex": "Raydium CLMM",
      "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
    }
  ],
  "topTraders": {
    "scope": "all-time",
    "items": [
      {
        "address": "BJ5Ru4ouroWjXStKVaERihwpboUkzwtXvH9HgHJrH5pf",
        "realizedPnlUsd": 3452582.2568865716,
        "unrealizedPnlUsd": 0,
        "buyCount": 241,
        "sellCount": 5879,
        "buyUsd": 89325.85735274044,
        "sellUsd": 3541908.1142393122,
        "avgBuyPriceUsd": 107.25462948861787,
        "avgSellPriceUsd": 88.55391041647371,
        "explorerUrl": "https://solscan.io/account/BJ5Ru4ouroWjXStKVaERihwpboUkzwtXvH9HgHJrH5pf",
        "botLike": false
      },
      {
        "address": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY",
        "realizedPnlUsd": 1870326.6694204833,
        "unrealizedPnlUsd": 0,
        "buyCount": 11564,
        "sellCount": 15399,
        "buyUsd": 10858612.929034473,
        "sellUsd": 17380322,
        "avgBuyPriceUsd": 101.41694545428403,
        "avgSellPriceUsd": 101.71540109129555,
        "explorerUrl": "https://solscan.io/account/HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY",
        "botLike": true
      },
      {
        "address": "4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M",
        "realizedPnlUsd": 1403223.1436449124,
        "unrealizedPnlUsd": 0,
        "buyCount": 2415,
        "sellCount": 5622,
        "buyUsd": 649950.0686603539,
        "sellUsd": 2053173.2123052664,
        "avgBuyPriceUsd": 94.27214842506274,
        "avgSellPriceUsd": 87.61545959754908,
        "explorerUrl": "https://solscan.io/account/4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M",
        "botLike": false
      },
      {
        "address": "8StkTM9BXnsWwWcbihCL8pUn9xBePvjQfXHqTkNjuyGD",
        "realizedPnlUsd": 1196544.9418389858,
        "unrealizedPnlUsd": 0,
        "buyCount": 2838,
        "sellCount": 7801,
        "buyUsd": 826611.5967325238,
        "sellUsd": 2023156.5385715095,
        "avgBuyPriceUsd": 91.47030379007288,
        "avgSellPriceUsd": 94.87335515024495,
        "explorerUrl": "https://solscan.io/account/8StkTM9BXnsWwWcbihCL8pUn9xBePvjQfXHqTkNjuyGD",
        "botLike": true
      },
      {
        "address": "HTE2Wriii7AWJpBcUiEmBHndotMMQdtqpHJ1LHwetXT1",
        "realizedPnlUsd": 863000.0239507935,
        "unrealizedPnlUsd": 0,
        "buyCount": 3973,
        "sellCount": 4930,
        "buyUsd": 1531745.5996982832,
        "sellUsd": 2394745.6236490766,
        "avgBuyPriceUsd": 93.25887233717035,
        "avgSellPriceUsd": 88.30137122881489,
        "explorerUrl": "https://solscan.io/account/HTE2Wriii7AWJpBcUiEmBHndotMMQdtqpHJ1LHwetXT1",
        "botLike": true
      },
      {
        "address": "9FMUjZHCJEeoz1Au9RB7RsgCEeaDfQ164TToKfixCSHi",
        "realizedPnlUsd": 730056.1253983262,
        "unrealizedPnlUsd": 0,
        "buyCount": 11987,
        "sellCount": 14543,
        "buyUsd": 3682927.5714958347,
        "sellUsd": 4412983.6968941605,
        "avgBuyPriceUsd": 89.46504910348351,
        "avgSellPriceUsd": 89.69075856292727,
        "explorerUrl": "https://solscan.io/account/9FMUjZHCJEeoz1Au9RB7RsgCEeaDfQ164TToKfixCSHi",
        "botLike": true
      },
      {
        "address": "679TYW8bafZJfXVWHtw3BnpWvY7PfDutW59CkviU2543",
        "realizedPnlUsd": 518992.2464612581,
        "unrealizedPnlUsd": 0,
        "buyCount": 5,
        "sellCount": 24,
        "buyUsd": 83472.0945211086,
        "sellUsd": 602464.3409823667,
        "avgBuyPriceUsd": 97.66407564393812,
        "avgSellPriceUsd": 94.92366125804011,
        "explorerUrl": "https://solscan.io/account/679TYW8bafZJfXVWHtw3BnpWvY7PfDutW59CkviU2543",
        "botLike": false
      },
      {
        "address": "BGDVVqgbEX5E1xnk7rQCBz7Kewra3AuYinsckZSRANUY",
        "realizedPnlUsd": 444107.4641113837,
        "unrealizedPnlUsd": 0,
        "buyCount": 155,
        "sellCount": 789,
        "buyUsd": 85876.8209746513,
        "sellUsd": 529984.285086035,
        "avgBuyPriceUsd": 90.47406946169018,
        "avgSellPriceUsd": 91.43412549038155,
        "explorerUrl": "https://solscan.io/account/BGDVVqgbEX5E1xnk7rQCBz7Kewra3AuYinsckZSRANUY",
        "botLike": false
      },
      {
        "address": "CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY",
        "realizedPnlUsd": 384183.9125584688,
        "unrealizedPnlUsd": 1460249.198665034,
        "buyCount": 13115,
        "sellCount": 3139,
        "buyUsd": 10527902.273740375,
        "sellUsd": 3679514.049612678,
        "avgBuyPriceUsd": 103.18124109664384,
        "avgSellPriceUsd": 115.2105587244622,
        "explorerUrl": "https://solscan.io/account/CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY",
        "botLike": true
      },
      {
        "address": "HVyzfES78ewe2VQxxqCNZVR5RkMmXVfiuDbUAd2pWFPx",
        "realizedPnlUsd": 361156.7840579214,
        "unrealizedPnlUsd": 0,
        "buyCount": 0,
        "sellCount": 80,
        "buyUsd": 0,
        "sellUsd": 361156.7840579214,
        "avgBuyPriceUsd": 0,
        "avgSellPriceUsd": 106.47656146217047,
        "explorerUrl": "https://solscan.io/account/HVyzfES78ewe2VQxxqCNZVR5RkMmXVfiuDbUAd2pWFPx",
        "botLike": false
      }
    ],
    "sellDominance": {
      "top1": 0.4699999982872302,
      "top3": 0.6888379419684595
    }
  },
  "holdersTrend": {
    "days": 7,
    "current": 24199,
    "start": 26400,
    "change": -2201,
    "changePct": -8.3,
    "direction": "down",
    "points": [
      [
        "2026-11-27T02:51:20.972Z",
        26400
      ],
      [
        "2026-11-27T10:24:30.836Z",
        26390
      ],
      [
        "2026-11-27T15:59:36.498Z",
        26282
      ],
      [
        "2026-11-28T02:19:35.713Z",
        26265
      ],
      [
        "2026-11-29T14:58:26.849Z",
        26255
      ],
      [
        "2026-11-29T18:43:43.503Z",
        26147
      ],
      [
        "2026-11-30T01:04:39.897Z",
        26130
      ],
      [
        "2026-11-30T08:38:06.555Z",
        26121
      ],
      [
        "2026-12-01T01:15:00.434Z",
        26013
      ],
      [
        "2026-12-01T09:12:17.222Z",
        25996
      ],
      [
        "2026-12-01T10:33:54.068Z",
        25986
      ],
      [
        "2026-12-01T12:16:57.162Z",
        25878
      ],
      [
        "2026-12-01T13:59:07.657Z",
        25861
      ],
      [
        "2026-12-01T15:45:30.666Z",
        25851
      ],
      [
        "2026-12-01T17:14:54.986Z",
        25743
      ],
      [
        "2026-12-01T18:49:05.615Z",
        25726
      ],
      [
        "2026-12-01T20:27:02.907Z",
        25716
      ],
      [
        "2026-12-01T21:52:32.646Z",
        25608
      ],
      [
        "2026-12-01T23:50:45.501Z",
        25591
      ],
      [
        "2026-12-02T01:36:42.092Z",
        25582
      ],
      [
        "2026-12-02T03:23:26.782Z",
        25474
      ],
      [
        "2026-12-02T04:49:53.554Z",
        25457
      ],
      [
        "2026-12-02T06:35:17.404Z",
        25447
      ],
      [
        "2026-12-02T08:14:33.502Z",
        25339
      ],
      [
        "2026-12-02T09:53:12.770Z",
        25322
      ],
      [
        "2026-12-02T11:20:27.777Z",
        25312
      ],
      [
        "2026-12-02T13:02:49.859Z",
        25204
      ],
      [
        "2026-12-02T14:45:20.807Z",
        25187
      ],
      [
        "2026-12-02T16:23:27.760Z",
        25177
      ],
      [
        "2026-12-02T17:44:12.538Z",
        25069
      ],
      [
        "2026-12-02T19:23:32.424Z",
        25052
      ],
      [
        "2026-12-02T21:08:33.779Z",
        25043
      ],
      [
        "2026-12-02T22:54:30.175Z",
        24935
      ],
      [
        "2026-12-03T00:28:49.798Z",
        24918
      ],
      [
        "2026-12-03T02:10:59.207Z",
        24908
      ],
      [
        "2026-12-03T03:44:38.737Z",
        24800
      ],
      [
        "2026-12-03T05:08:31.802Z",
        24783
      ],
      [
        "2026-12-03T07:01:38.996Z",
        24773
      ],
      [
        "2026-12-03T08:35:15.226Z",
        24665
      ],
      [
        "2026-12-03T10:14:21.147Z",
        24648
      ],
      [
        "2026-12-03T11:34:58.382Z",
        24638
      ],
      [
        "2026-12-03T13:13:05.902Z",
        24530
      ],
      [
        "2026-12-03T14:48:53.212Z",
        24513
      ],
      [
        "2026-12-03T16:26:50.849Z",
        24504
      ],
      [
        "2026-12-03T17:48:24.876Z",
        24396
      ],
      [
        "2026-12-03T19:24:57.007Z",
        24379
      ],
      [
        "2026-12-03T21:00:46.518Z",
        24369
      ],
      [
        "2026-12-03T22:42:19.612Z",
        24261
      ],
      [
        "2026-12-04T00:04:55.380Z",
        24244
      ],
      [
        "2026-12-04T01:43:38.815Z",
        24199
      ]
    ]
  },
  "impact": null,
  "stampede": {
    "level": "elevated",
    "score": 0.46,
    "currentHourSellShare": 0.71,
    "baselineSellShare": 0.52,
    "zScore": 2.4,
    "largeSellCluster": {
      "count": 1,
      "windowMinutes": 60,
      "threshold": 2
    },
    "signals": [
      {
        "code": "TOP_TRADER_SELLING",
        "active": false,
        "text": "No large recent sell came from an all-time top trader."
      },
      {
        "code": "HOLDERS_FALLING",
        "active": true,
        "text": "Holders changed -8.3% over 7 days."
      },
      {
        "code": "SELL_SHARE_SPIKE",
        "active": true,
        "text": "This hour sells are 71% of volume against a 52% day baseline (z 2.4)."
      }
    ]
  },
  "token": {
    "gtScore": 76.62337662337663,
    "holders": 24201,
    "mintAuthority": true,
    "freezeAuthority": false,
    "top10HolderPct": 0
  },
  "concentration": {
    "largestPoolShare": 0.4315627290698721,
    "hhi": 0.32487743582258327
  },
  "sellSideParticipationHint": {
    "value": 1.96,
    "text": "Sells were 51% of observed volume, so each 1% participation in two-way volume is about 2.0% of sell-side flow. The P10 budget still counts both directions."
  },
  "warnings": [
    {
      "code": "FLOW_COVERAGE_PARTIAL",
      "severity": "info",
      "text": "Fetched the last 2,723 trades, covering 01:18–01:52 UTC. Flow figures describe that window, not a full day."
    },
    {
      "code": "mint_authority_active",
      "severity": "block",
      "text": "The mint authority is still active, so supply can be inflated while you exit."
    },
    {
      "code": "SELL_DOMINANCE_HIGH",
      "severity": "warn",
      "text": "One wallet made 47% of the sells among the top traders of this token."
    },
    {
      "code": "HOLDERS_FALLING",
      "severity": "warn",
      "text": "Holders fell 8.3% over 7 days, so the buy side that absorbs an exit is shrinking."
    }
  ],
  "reasons": {
    "impact": "Impact needs at least 60 net-selling minutes with a price print; 42 were available."
  },
  "_fixture": {
    "note": "Recorded live for ANT (ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe, a two-week-old token with USDC pools) and then hand-shaped: freeze authority cleared so exactly one block remains, the largest top-trader sell volume raised past 40%, the holder series tilted to a -8% week, and a stampede object added. Coverage is the real partial window."
  }
};

/** Section 2 for JUP, verdict fits. Mirrors test/fixtures/exit-plan-jup.json. */
export const SAMPLE_EXIT_PLAN = {
  "asOf": "2026-12-04T01:52:02.824Z",
  "provider": "CoinGecko API · Pro",
  "attribution": {
    "text": "Data by CoinGecko",
    "url": "https://www.coingecko.com/en/api"
  },
  "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "token": {
    "symbol": "JUP",
    "name": "Jupiter",
    "image": "https://coin-images.coingecko.com/coins/images/34188/large/jup.png?1704266489"
  },
  "sizeUsd": 5000,
  "maxLossPct": 3,
  "verdict": "fits",
  "verdictText": "A $5,000 exit fits the P10 24-hour capacity with the largest pool offline.",
  "capacity": {
    "nowUsd": 13069.52,
    "p10Usd": 31033.48368096269,
    "p10OutageUsd": 7368.231008807764,
    "horizonHours": 24,
    "hourlyP10Usd": 679.5928887699354,
    "hourlyP10OutageUsd": 196.654720655297,
    "windowDays": 28,
    "participationShare": 0.05,
    "lossBudgetUsd": 150
  },
  "ladder": {
    "source": "Jupiter Swap V2",
    "slices": [
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      },
      {
        "sizeUsd": 250,
        "outUsd": 249.56,
        "priceImpactPct": 0.176,
        "gapBps": 0.01
      }
    ],
    "totalOutUsd": 4991.2,
    "avgImpactPct": 0.176,
    "recommendedSliceUsd": 250,
    "quotedAt": "2026-12-04T01:52:13.580Z"
  },
  "insights": {
    "capturedAt": "2026-12-04T01:52:02.824Z",
    "provider": "CoinGecko API · Pro",
    "attribution": {
      "text": "Data by CoinGecko",
      "url": "https://www.coingecko.com/en/api"
    },
    "flow24h": {
      "buyUsd": 186632.94024330413,
      "sellUsd": 189589.76682198112,
      "sellShare": 0.5039296226984034,
      "trades": 4672,
      "anomalousExcluded": 0,
      "windowStart": "2026-12-04T00:05:53.000Z",
      "windowEnd": "2026-12-04T01:52:02.824Z",
      "coverage": {
        "requested": "24h",
        "complete": false,
        "tradesFetched": 4672,
        "pools": 4,
        "note": "Fetched the last 4,672 trades, covering 00:05–01:52 UTC."
      },
      "buckets": [
        {
          "hourStart": "2026-12-03T02:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T03:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T04:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T05:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T06:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T07:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T08:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T09:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T10:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T11:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T12:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T13:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T14:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T15:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T16:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T17:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T18:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T19:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T20:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T21:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T22:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T23:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-04T00:00:00.000Z",
          "buyUsd": 118942.36385564446,
          "sellUsd": 133401.68117725194,
          "trades": 2844
        },
        {
          "hourStart": "2026-12-04T01:00:00.000Z",
          "buyUsd": 67690.57638765957,
          "sellUsd": 56188.085644729406,
          "trades": 1828
        }
      ]
    },
    "largeSells": [
      {
        "usd": 39092.395702599,
        "at": "2026-12-04T00:59:18.000Z",
        "tx": "2bXX17u1nFViB8xTABVTUdJwMd2JZen7cwgzKdEKyXRBEzdzdqdqXoCgKHtV1YmzbtGJREE7x3mK4N6SBh6zgy7A",
        "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
        "dex": "ZeroFi",
        "trader": "EYnzxBr42eQG9uPn2bqa18mFU5ViWeXRxjtfFboYFGNL"
      },
      {
        "usd": 36841.9942634991,
        "at": "2026-12-04T00:39:12.000Z",
        "tx": "3WNtZFiZuM6gtBbf9EyHQbNowvKy4oj16KbJrQ1nnPS3Mcs9TkrEqiYwrgELzSaUtY29BsuXi5JvXNhsAHoKgHZN",
        "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
        "dex": "ZeroFi",
        "trader": "E4KNYA8VJrE5fYc5WmFPiH4NL8FrxYGFWfqoJ1RBV3jn"
      },
      {
        "usd": 27108.759981994,
        "at": "2026-12-04T00:10:26.000Z",
        "tx": "5snVhKyjgY5SngSjM2CkoLaJSwq5NUX5YsgNy7Uh51P5zRqYDZ6Y52zpw5QezhcfTBDw5FcA9Wv7DEFW2QcbWBpj",
        "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
        "dex": "ZeroFi",
        "trader": "DXd5WAtzRECvGE8nGxkKJmgriaFtt1UfDr5GUkL6Sv1o"
      },
      {
        "usd": 9535.8007017881,
        "at": "2026-12-04T01:37:31.000Z",
        "tx": "37znYXVefz92A5gF63BrNAEqwPYjoVECgRhT5cT7H2Y7w9WzZqgbdxgTW85NMYTeHxKKReGyoUvhaGpytDYHZXNm",
        "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
        "dex": "ZeroFi",
        "trader": "2hLxcyi8AfeuXsQRG3NQrTymLP9m8kyzr4qUFeG3tt8P"
      },
      {
        "usd": 9535.8007017881,
        "at": "2026-12-04T01:37:31.000Z",
        "tx": "37znYXVefz92A5gF63BrNAEqwPYjoVECgRhT5cT7H2Y7w9WzZqgbdxgTW85NMYTeHxKKReGyoUvhaGpytDYHZXNm",
        "pool": "Et6HnPjetV8AzmxNAfzKJ6ax5VM82ZB7phY465Ns5iZW",
        "dex": "ZeroFi",
        "trader": "2hLxcyi8AfeuXsQRG3NQrTymLP9m8kyzr4qUFeG3tt8P"
      }
    ],
    "topTraders": {
      "scope": "all-time",
      "items": [
        {
          "address": "BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf",
          "realizedPnlUsd": 183134958.39333487,
          "unrealizedPnlUsd": 0,
          "buyCount": 132977,
          "sellCount": 374148,
          "buyUsd": 91862429.24374174,
          "sellUsd": 274997387.6370766,
          "avgBuyPriceUsd": 1.1012003328094893,
          "avgSellPriceUsd": 1.0338550775098196,
          "explorerUrl": "https://solscan.io/account/BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf",
          "botLike": true
        },
        {
          "address": "AmTRLjX9T8KktBBnw1F78DyDb17fr6L8BNpEgCPGs5eM",
          "realizedPnlUsd": 61149785.71019343,
          "unrealizedPnlUsd": 0,
          "buyCount": 40842,
          "sellCount": 81459,
          "buyUsd": 28109900.02446249,
          "sellUsd": 89259685.73465593,
          "avgBuyPriceUsd": 0.9570034257538129,
          "avgSellPriceUsd": 0.9386051179429278,
          "explorerUrl": "https://solscan.io/account/AmTRLjX9T8KktBBnw1F78DyDb17fr6L8BNpEgCPGs5eM",
          "botLike": true
        },
        {
          "address": "5BMVZjXKnPonffYUjHBeTnG947y8ohwLYK7Wss8MjpWs",
          "realizedPnlUsd": 47435060.97418692,
          "unrealizedPnlUsd": 0,
          "buyCount": 10053,
          "sellCount": 39004,
          "buyUsd": 15793800.32043489,
          "sellUsd": 63228861.29462181,
          "avgBuyPriceUsd": 1.076189578963714,
          "avgSellPriceUsd": 1.0603921104210186,
          "explorerUrl": "https://solscan.io/account/5BMVZjXKnPonffYUjHBeTnG947y8ohwLYK7Wss8MjpWs",
          "botLike": true
        },
        {
          "address": "4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS",
          "realizedPnlUsd": 37131552.45094935,
          "unrealizedPnlUsd": 0,
          "buyCount": 12634,
          "sellCount": 69677,
          "buyUsd": 10117941.607019266,
          "sellUsd": 47249494.05796862,
          "avgBuyPriceUsd": 0.5271069742467225,
          "avgSellPriceUsd": 0.4035852532688942,
          "explorerUrl": "https://solscan.io/account/4GQeEya6ZTwvXre4Br6ZfDyfe2WQMkcDz2QbkJZazVqS",
          "botLike": true
        },
        {
          "address": "3LkGTjNsF2zWc2ddBPHYyEJJZKqbdHJDgfjztxnjwL5R",
          "realizedPnlUsd": 35691698.18274313,
          "unrealizedPnlUsd": 0,
          "buyCount": 15170,
          "sellCount": 44413,
          "buyUsd": 10225736.1503064,
          "sellUsd": 45917434.333049536,
          "avgBuyPriceUsd": 0.9871522893949899,
          "avgSellPriceUsd": 1.0031439824487185,
          "explorerUrl": "https://solscan.io/account/3LkGTjNsF2zWc2ddBPHYyEJJZKqbdHJDgfjztxnjwL5R",
          "botLike": true
        },
        {
          "address": "Hq8MmCBFavX2GooSCk9XFp4Whue3wmC3jaZqk1zDgSXx",
          "realizedPnlUsd": 30586161.078456227,
          "unrealizedPnlUsd": 0,
          "buyCount": 50187,
          "sellCount": 56644,
          "buyUsd": 35710762.40252735,
          "sellUsd": 66296923.48098357,
          "avgBuyPriceUsd": 0.8322393044384158,
          "avgSellPriceUsd": 0.8810905151970968,
          "explorerUrl": "https://solscan.io/account/Hq8MmCBFavX2GooSCk9XFp4Whue3wmC3jaZqk1zDgSXx",
          "botLike": true
        },
        {
          "address": "DkaA821Ptwfskum5Q3XfeES5TYcstaz4jqbyfwE5g3nS",
          "realizedPnlUsd": 30240586.196213093,
          "unrealizedPnlUsd": 0,
          "buyCount": 136663,
          "sellCount": 168500,
          "buyUsd": 81065241.85414211,
          "sellUsd": 111305828.05035521,
          "avgBuyPriceUsd": 0.6247732067776284,
          "avgSellPriceUsd": 0.7704430554361493,
          "explorerUrl": "https://solscan.io/account/DkaA821Ptwfskum5Q3XfeES5TYcstaz4jqbyfwE5g3nS",
          "botLike": true
        },
        {
          "address": "BEmUSjqs7mpgaSXw6QdrePfTsD8aQHbdtnqUxa63La6E",
          "realizedPnlUsd": 28741358.166355763,
          "unrealizedPnlUsd": 0,
          "buyCount": 661195,
          "sellCount": 788352,
          "buyUsd": 75196434.89335394,
          "sellUsd": 103937793.0597097,
          "avgBuyPriceUsd": 0.9024253949010206,
          "avgSellPriceUsd": 0.8518162331155205,
          "explorerUrl": "https://solscan.io/account/BEmUSjqs7mpgaSXw6QdrePfTsD8aQHbdtnqUxa63La6E",
          "botLike": true
        },
        {
          "address": "1MzeQWk2QHC4o61BMNw1nfMyRfSoRed5C2hq9fGaShX",
          "realizedPnlUsd": 26815505.02864363,
          "unrealizedPnlUsd": 0,
          "buyCount": 17537,
          "sellCount": 58391,
          "buyUsd": 11262054.303541547,
          "sellUsd": 38077559.33218518,
          "avgBuyPriceUsd": 1.0449790459329904,
          "avgSellPriceUsd": 0.9944395115221702,
          "explorerUrl": "https://solscan.io/account/1MzeQWk2QHC4o61BMNw1nfMyRfSoRed5C2hq9fGaShX",
          "botLike": true
        },
        {
          "address": "7rhxnLV8C77o6d8oz26AgK8x8m5ePsdeRawjqvojbjnQ",
          "realizedPnlUsd": 20033345.707388446,
          "unrealizedPnlUsd": -29133584.921161547,
          "buyCount": 271474,
          "sellCount": 208793,
          "buyUsd": 345734726.766946,
          "sellUsd": 322003472.42696303,
          "avgBuyPriceUsd": 0.7151336810555663,
          "avgSellPriceUsd": 0.7625771828854271,
          "explorerUrl": "https://solscan.io/account/7rhxnLV8C77o6d8oz26AgK8x8m5ePsdeRawjqvojbjnQ",
          "botLike": true
        }
      ],
      "sellDominance": {
        "top1": 0.27704598975014333,
        "top3": 0.6094143208340972
      }
    },
    "holdersTrend": {
      "days": 7,
      "current": 825264,
      "start": 827494,
      "change": -2230,
      "changePct": -0.3,
      "direction": "flat",
      "points": [
        [
          "2026-11-27T02:27:53.649Z",
          827494
        ],
        [
          "2026-11-27T08:00:50.646Z",
          827512
        ],
        [
          "2026-11-28T01:45:23.999Z",
          827569
        ],
        [
          "2026-11-29T15:18:16.449Z",
          827662
        ],
        [
          "2026-11-29T23:07:59.900Z",
          827622
        ],
        [
          "2026-11-30T09:01:02.782Z",
          827632
        ],
        [
          "2026-12-01T00:43:48.372Z",
          827221
        ],
        [
          "2026-12-01T08:50:32.933Z",
          825237
        ],
        [
          "2026-12-01T10:20:27.270Z",
          825233
        ],
        [
          "2026-12-01T11:44:07.476Z",
          825212
        ],
        [
          "2026-12-01T13:25:26.844Z",
          825212
        ],
        [
          "2026-12-01T14:57:59.303Z",
          825182
        ],
        [
          "2026-12-01T16:33:03.808Z",
          825181
        ],
        [
          "2026-12-01T18:28:51.114Z",
          825164
        ],
        [
          "2026-12-01T19:50:13.412Z",
          825164
        ],
        [
          "2026-12-01T21:32:23.215Z",
          825169
        ],
        [
          "2026-12-01T23:03:56.064Z",
          825177
        ],
        [
          "2026-12-02T00:37:36.911Z",
          825187
        ],
        [
          "2026-12-02T02:28:16.837Z",
          825193
        ],
        [
          "2026-12-02T03:59:53.710Z",
          825204
        ],
        [
          "2026-12-02T05:28:48.037Z",
          825202
        ],
        [
          "2026-12-02T07:07:13.609Z",
          825188
        ],
        [
          "2026-12-02T08:29:05.369Z",
          825179
        ],
        [
          "2026-12-02T09:51:17.063Z",
          825167
        ],
        [
          "2026-12-02T11:36:51.228Z",
          825170
        ],
        [
          "2026-12-02T12:55:56.074Z",
          825188
        ],
        [
          "2026-12-02T14:31:13.918Z",
          825169
        ],
        [
          "2026-12-02T15:57:13.509Z",
          825155
        ],
        [
          "2026-12-02T17:26:45.334Z",
          825157
        ],
        [
          "2026-12-02T19:11:15.236Z",
          825180
        ],
        [
          "2026-12-02T20:35:33.972Z",
          825193
        ],
        [
          "2026-12-02T22:13:37.768Z",
          825231
        ],
        [
          "2026-12-03T00:08:55.962Z",
          825228
        ],
        [
          "2026-12-03T01:43:40.735Z",
          825263
        ],
        [
          "2026-12-03T03:07:08.536Z",
          825279
        ],
        [
          "2026-12-03T04:48:57.780Z",
          825272
        ],
        [
          "2026-12-03T06:16:55.167Z",
          825279
        ],
        [
          "2026-12-03T08:04:44.529Z",
          825272
        ],
        [
          "2026-12-03T09:24:23.437Z",
          825261
        ],
        [
          "2026-12-03T10:41:15.755Z",
          825240
        ],
        [
          "2026-12-03T12:21:35.051Z",
          825214
        ],
        [
          "2026-12-03T13:45:17.208Z",
          825247
        ],
        [
          "2026-12-03T15:11:07.992Z",
          825267
        ],
        [
          "2026-12-03T16:55:18.741Z",
          825263
        ],
        [
          "2026-12-03T18:15:58.055Z",
          825256
        ],
        [
          "2026-12-03T19:51:28.734Z",
          825240
        ],
        [
          "2026-12-03T21:14:27.456Z",
          825254
        ],
        [
          "2026-12-03T22:34:00.158Z",
          825229
        ],
        [
          "2026-12-04T00:13:56.268Z",
          825254
        ],
        [
          "2026-12-04T01:36:56.808Z",
          825264
        ]
      ]
    },
    "impact": {
      "lambdaPctPerKUsd": 0.009465,
      "r2": 0.0492,
      "sampleMinutes": 109,
      "method": "minute-regression-v1",
      "capacityForBudgetUsd": null,
      "curve": [
        {
          "sellUsd": 1000,
          "expectedImpactPct": 0.0095
        },
        {
          "sellUsd": 5000,
          "expectedImpactPct": 0.0473
        },
        {
          "sellUsd": 25000,
          "expectedImpactPct": 0.2366
        }
      ],
      "quoteGapPct": null
    },
    "stampede": null,
    "token": {
      "gtScore": 89.6103896103896,
      "holders": 825254,
      "mintAuthority": false,
      "freezeAuthority": false,
      "top10HolderPct": 64.6451
    },
    "concentration": {
      "largestPoolShare": 0.666700220567739,
      "hhi": 0.5042354049160892
    },
    "sellSideParticipationHint": {
      "value": 1.98,
      "text": "Sells were 50% of observed volume, so each 1% participation in two-way volume is about 2.0% of sell-side flow. The P10 budget still counts both directions."
    },
    "warnings": [
      {
        "code": "FLOW_COVERAGE_PARTIAL",
        "severity": "info",
        "text": "Fetched the last 4,672 trades, covering 00:05–01:52 UTC. Flow figures describe that window, not a full day."
      },
      {
        "code": "top10_holders_high",
        "severity": "warn",
        "text": "The top 10 holders control 65% of supply, so one holder can absorb the liquidity your exit needs."
      }
    ],
    "reasons": {
      "stampede": "Stampede needs 3 hourly buckets with at least 5 trades; 1 were available."
    }
  },
  "impact": {
    "lambdaPctPerKUsd": 0.009465,
    "r2": 0.0492,
    "sampleMinutes": 109,
    "method": "minute-regression-v1",
    "capacityForBudgetUsd": 316957,
    "curve": [
      {
        "sellUsd": 1000,
        "expectedImpactPct": 0.0095
      },
      {
        "sellUsd": 5000,
        "expectedImpactPct": 0.0473
      },
      {
        "sellUsd": 25000,
        "expectedImpactPct": 0.2366
      }
    ],
    "quoteGapPct": 0.1736
  },
  "timing": {
    "basis": "28d hourly pool history, UTC hour of day",
    "profile": [
      {
        "hourUtc": 0,
        "medianCapacityUsd": 2189.11,
        "p10CapacityUsd": 529.68
      },
      {
        "hourUtc": 1,
        "medianCapacityUsd": 2244.99,
        "p10CapacityUsd": 693.07
      },
      {
        "hourUtc": 2,
        "medianCapacityUsd": 2480.99,
        "p10CapacityUsd": 491.8
      },
      {
        "hourUtc": 3,
        "medianCapacityUsd": 2017.27,
        "p10CapacityUsd": 480.79
      },
      {
        "hourUtc": 4,
        "medianCapacityUsd": 1539.19,
        "p10CapacityUsd": 483.36
      },
      {
        "hourUtc": 5,
        "medianCapacityUsd": 1551.99,
        "p10CapacityUsd": 480.25
      },
      {
        "hourUtc": 6,
        "medianCapacityUsd": 1820.18,
        "p10CapacityUsd": 608.38
      },
      {
        "hourUtc": 7,
        "medianCapacityUsd": 2264.96,
        "p10CapacityUsd": 372.64
      },
      {
        "hourUtc": 8,
        "medianCapacityUsd": 1936.08,
        "p10CapacityUsd": 866.14
      },
      {
        "hourUtc": 9,
        "medianCapacityUsd": 1851.81,
        "p10CapacityUsd": 417.7
      },
      {
        "hourUtc": 10,
        "medianCapacityUsd": 2293.85,
        "p10CapacityUsd": 507.34
      },
      {
        "hourUtc": 11,
        "medianCapacityUsd": 2049.91,
        "p10CapacityUsd": 493.04
      },
      {
        "hourUtc": 12,
        "medianCapacityUsd": 2080.62,
        "p10CapacityUsd": 936.17
      },
      {
        "hourUtc": 13,
        "medianCapacityUsd": 2285.62,
        "p10CapacityUsd": 910.31
      },
      {
        "hourUtc": 14,
        "medianCapacityUsd": 4115.68,
        "p10CapacityUsd": 1852.62
      },
      {
        "hourUtc": 15,
        "medianCapacityUsd": 5621.58,
        "p10CapacityUsd": 981.56
      },
      {
        "hourUtc": 16,
        "medianCapacityUsd": 3656.77,
        "p10CapacityUsd": 946.99
      },
      {
        "hourUtc": 17,
        "medianCapacityUsd": 2726.59,
        "p10CapacityUsd": 976.69
      },
      {
        "hourUtc": 18,
        "medianCapacityUsd": 3166.68,
        "p10CapacityUsd": 610.06
      },
      {
        "hourUtc": 19,
        "medianCapacityUsd": 2934.34,
        "p10CapacityUsd": 439.79
      },
      {
        "hourUtc": 20,
        "medianCapacityUsd": 2950.72,
        "p10CapacityUsd": 436.91
      },
      {
        "hourUtc": 21,
        "medianCapacityUsd": 2613.06,
        "p10CapacityUsd": 744.2
      },
      {
        "hourUtc": 22,
        "medianCapacityUsd": 2229.6,
        "p10CapacityUsd": 982.16
      },
      {
        "hourUtc": 23,
        "medianCapacityUsd": 2817.44,
        "p10CapacityUsd": 438.67
      }
    ],
    "bestWindows": [
      {
        "startUtc": 14,
        "endUtc": 16,
        "p10CapacityUsd": 981.56
      },
      {
        "startUtc": 14,
        "endUtc": 18,
        "p10CapacityUsd": 946.99
      },
      {
        "startUtc": 12,
        "endUtc": 18,
        "p10CapacityUsd": 910.31
      }
    ],
    "worstHours": [
      7,
      9,
      20
    ],
    "nextBestStart": "2026-12-04T14:00:00.000Z"
  },
  "stampede": null,
  "exitScore": {
    "value": 79,
    "band": "open",
    "contributions": [
      {
        "factor": "size_vs_p10",
        "points": 29,
        "max": 35,
        "text": "$5,000 is 16% of the P10 capacity."
      },
      {
        "factor": "impact",
        "points": 20,
        "max": 20,
        "text": "Expected slippage 0.0473% for the full size against a 3% budget."
      },
      {
        "factor": "dominance",
        "points": 13,
        "max": 15,
        "text": "One wallet made 28% of top-trader sells."
      },
      {
        "factor": "holders",
        "points": 10,
        "max": 10,
        "text": "Holders flat (-0.3%) over 7 days."
      },
      {
        "factor": "concentration",
        "points": 7,
        "max": 10,
        "text": "Largest pool holds 67% of volume."
      },
      {
        "factor": "stampede",
        "points": 0,
        "max": 10,
        "text": "Stampede pressure is unavailable."
      }
    ],
    "calibration": {
      "source": "Live Proof",
      "samples": 0,
      "withinBandShare": null,
      "note": "Share of real purchases that fit under the outage P10 and whose immediate Jupiter sell-back quote stayed within 1% of their mark."
    }
  },
  "blockers": [
    {
      "code": "FLOW_COVERAGE_PARTIAL",
      "severity": "info",
      "text": "Fetched the last 4,672 trades, covering 00:05–01:52 UTC. Flow figures describe that window, not a full day."
    },
    {
      "code": "top10_holders_high",
      "severity": "warn",
      "text": "The top 10 holders control 65% of supply, so one holder can absorb the liquidity your exit needs."
    }
  ],
  "confidence": {
    "level": "medium",
    "reasons": [
      "28 days of hourly pool history",
      "flow window partial (Fetched the last 4,672 trades, covering 00:05–01:52 UTC.)",
      "Jupiter quotes fresh",
      "4 pools tracked"
    ]
  },
  "actions": {
    "blink": "http://127.0.0.1:3031/actions/exit?mint=JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN&usd=250",
    "dialTo": "https://dial.to/?action=solana-action%3Ahttp%3A%2F%2F127.0.0.1%3A3031%2Factions%2Fexit%3Fmint%3DJUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN%26usd%3D250",
    "watch": "http://127.0.0.1:3031/markets/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN#watch-panel"
  },
  "reasons": {
    "stampede": "Stampede needs 3 hourly buckets with at least 5 trades; 1 were available."
  }
};

/** Section 2 for a blocked token. Mirrors test/fixtures/exit-plan-blocked.json. */
export const SAMPLE_EXIT_PLAN_BLOCKED = {
  "asOf": "2026-12-04T01:52:13.638Z",
  "provider": "CoinGecko API · Pro",
  "attribution": {
    "text": "Data by CoinGecko",
    "url": "https://www.coingecko.com/en/api"
  },
  "mint": "ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe",
  "token": {
    "symbol": "ANT",
    "name": "Anthropic - Backpack Securities",
    "image": null
  },
  "sizeUsd": 5000,
  "maxLossPct": 3,
  "verdict": "blocked",
  "verdictText": "Blocked: The mint authority is still active, so supply can be inflated while you exit.",
  "capacity": {
    "nowUsd": 27955.35,
    "p10Usd": 0,
    "p10OutageUsd": 0,
    "horizonHours": 24,
    "hourlyP10Usd": 0,
    "hourlyP10OutageUsd": 0,
    "windowDays": 28,
    "participationShare": 0.05,
    "lossBudgetUsd": 150
  },
  "ladder": {
    "source": "Jupiter Swap V2",
    "slices": [
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      },
      {
        "sizeUsd": 250,
        "outUsd": 250.55,
        "priceImpactPct": -0.22,
        "gapBps": 0
      }
    ],
    "totalOutUsd": 5011,
    "avgImpactPct": -0.22,
    "recommendedSliceUsd": 250,
    "quotedAt": "2026-12-04T01:52:23.689Z"
  },
  "insights": {
    "capturedAt": "2026-12-04T01:52:13.638Z",
    "provider": "CoinGecko API · Pro",
    "attribution": {
      "text": "Data by CoinGecko",
      "url": "https://www.coingecko.com/en/api"
    },
    "flow24h": {
      "buyUsd": 577334.9851585309,
      "sellUsd": 598319.9967855329,
      "sellShare": 0.5089248172079794,
      "trades": 2723,
      "anomalousExcluded": 0,
      "windowStart": "2026-12-04T01:18:26.000Z",
      "windowEnd": "2026-12-04T01:52:13.638Z",
      "coverage": {
        "requested": "24h",
        "complete": false,
        "tradesFetched": 2723,
        "pools": 4,
        "note": "Fetched the last 2,723 trades, covering 01:18–01:52 UTC."
      },
      "buckets": [
        {
          "hourStart": "2026-12-03T02:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T03:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T04:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T05:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T06:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T07:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T08:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T09:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T10:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T11:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T12:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T13:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T14:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T15:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T16:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T17:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T18:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T19:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T20:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T21:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T22:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-03T23:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-04T00:00:00.000Z",
          "buyUsd": 0,
          "sellUsd": 0,
          "trades": 0
        },
        {
          "hourStart": "2026-12-04T01:00:00.000Z",
          "buyUsd": 577334.9851585309,
          "sellUsd": 598319.9967855329,
          "trades": 2723
        }
      ]
    },
    "largeSells": [
      {
        "usd": 6571.264597460269,
        "at": "2026-12-04T01:28:06.000Z",
        "tx": "5f7HaZwUXSELZMFc9xTAi2eTW9tX8fRu4VmByoEBV3NyE6SZv94tfXny3WJFd7Bug7pfLvsZHjgfPPRWTQHC2zG6",
        "pool": "FJs4LN9SpSUW5gdePMbBitncsLfh7ZvE7r4XaVUQ7LXt",
        "dex": "Meteora",
        "trader": "CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY"
      },
      {
        "usd": 6515.468929864902,
        "at": "2026-12-04T01:19:36.000Z",
        "tx": "2XkNV6qJLVq4y4rd19NS7wBcAixpaFk9GYmtW2EFK1xgnLLzDb1K846QxLqZmGx9k3vaVKMkh1BQkVQxEAkoHzqk",
        "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
        "dex": "Raydium CLMM",
        "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
      },
      {
        "usd": 5288.654513337348,
        "at": "2026-12-04T01:39:24.000Z",
        "tx": "2tK6H6kZQwaFLDVo3wH9wj2717HiBruakYimWErP8b6SDcEyWjerR2h5aYpQJr3iCSK3uyuAuMXRJfaWVxB4cPrk",
        "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
        "dex": "Raydium CLMM",
        "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
      },
      {
        "usd": 4491.9898115377155,
        "at": "2026-12-04T01:19:14.000Z",
        "tx": "AuqbiY4bduaxnjEHJ4juUD4aX77q1thUERtaBP7RjBHasDrzDNNtueNENygfVjLH9JZPTvUagqtU3Do6Vsog16m",
        "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
        "dex": "Raydium CLMM",
        "trader": "HYe4vSaEGqQKnDrxWDrk3o5H2gznv7qtij5G6NNG8WHd"
      },
      {
        "usd": 4323.259884618142,
        "at": "2026-12-04T01:21:32.000Z",
        "tx": "34NWJdTdgs8atfGhdrNHMEeBV83q2xoYxssBDRpxvUqtRH7ShRLXEDWS57oEvyzbRXTK1gMojwDaaNatgH7GH2vz",
        "pool": "4v6geaGFiFfQP9HbrxSLdwFKsda8V7jr99ADYq9NtJV1",
        "dex": "Raydium CLMM",
        "trader": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY"
      }
    ],
    "topTraders": {
      "scope": "all-time",
      "items": [
        {
          "address": "BJ5Ru4ouroWjXStKVaERihwpboUkzwtXvH9HgHJrH5pf",
          "realizedPnlUsd": 3452582.2568865716,
          "unrealizedPnlUsd": 0,
          "buyCount": 241,
          "sellCount": 5879,
          "buyUsd": 89325.85735274044,
          "sellUsd": 3541908.1142393122,
          "avgBuyPriceUsd": 107.25462948861787,
          "avgSellPriceUsd": 88.55391041647371,
          "explorerUrl": "https://solscan.io/account/BJ5Ru4ouroWjXStKVaERihwpboUkzwtXvH9HgHJrH5pf",
          "botLike": false
        },
        {
          "address": "HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY",
          "realizedPnlUsd": 1870326.6694204833,
          "unrealizedPnlUsd": 0,
          "buyCount": 11564,
          "sellCount": 15399,
          "buyUsd": 10858612.929034473,
          "sellUsd": 12728939.598454958,
          "avgBuyPriceUsd": 101.41694545428403,
          "avgSellPriceUsd": 101.71540109129555,
          "explorerUrl": "https://solscan.io/account/HCZfdVF4Z3AUU1tJSqW6uwBmX5ruGGT1bKAY4uHh3QcY",
          "botLike": true
        },
        {
          "address": "4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M",
          "realizedPnlUsd": 1403223.1436449124,
          "unrealizedPnlUsd": 0,
          "buyCount": 2415,
          "sellCount": 5622,
          "buyUsd": 649950.0686603539,
          "sellUsd": 2053173.2123052664,
          "avgBuyPriceUsd": 94.27214842506274,
          "avgSellPriceUsd": 87.61545959754908,
          "explorerUrl": "https://solscan.io/account/4aWgCnEDx7YnriGShBxSRRNjy6RN8wZrMQGHgzA8sH4M",
          "botLike": false
        },
        {
          "address": "8StkTM9BXnsWwWcbihCL8pUn9xBePvjQfXHqTkNjuyGD",
          "realizedPnlUsd": 1196544.9418389858,
          "unrealizedPnlUsd": 0,
          "buyCount": 2838,
          "sellCount": 7801,
          "buyUsd": 826611.5967325238,
          "sellUsd": 2023156.5385715095,
          "avgBuyPriceUsd": 91.47030379007288,
          "avgSellPriceUsd": 94.87335515024495,
          "explorerUrl": "https://solscan.io/account/8StkTM9BXnsWwWcbihCL8pUn9xBePvjQfXHqTkNjuyGD",
          "botLike": true
        },
        {
          "address": "HTE2Wriii7AWJpBcUiEmBHndotMMQdtqpHJ1LHwetXT1",
          "realizedPnlUsd": 863000.0239507935,
          "unrealizedPnlUsd": 0,
          "buyCount": 3973,
          "sellCount": 4930,
          "buyUsd": 1531745.5996982832,
          "sellUsd": 2394745.6236490766,
          "avgBuyPriceUsd": 93.25887233717035,
          "avgSellPriceUsd": 88.30137122881489,
          "explorerUrl": "https://solscan.io/account/HTE2Wriii7AWJpBcUiEmBHndotMMQdtqpHJ1LHwetXT1",
          "botLike": true
        },
        {
          "address": "9FMUjZHCJEeoz1Au9RB7RsgCEeaDfQ164TToKfixCSHi",
          "realizedPnlUsd": 730056.1253983262,
          "unrealizedPnlUsd": 0,
          "buyCount": 11987,
          "sellCount": 14543,
          "buyUsd": 3682927.5714958347,
          "sellUsd": 4412983.6968941605,
          "avgBuyPriceUsd": 89.46504910348351,
          "avgSellPriceUsd": 89.69075856292727,
          "explorerUrl": "https://solscan.io/account/9FMUjZHCJEeoz1Au9RB7RsgCEeaDfQ164TToKfixCSHi",
          "botLike": true
        },
        {
          "address": "679TYW8bafZJfXVWHtw3BnpWvY7PfDutW59CkviU2543",
          "realizedPnlUsd": 518992.2464612581,
          "unrealizedPnlUsd": 0,
          "buyCount": 5,
          "sellCount": 24,
          "buyUsd": 83472.0945211086,
          "sellUsd": 602464.3409823667,
          "avgBuyPriceUsd": 97.66407564393812,
          "avgSellPriceUsd": 94.92366125804011,
          "explorerUrl": "https://solscan.io/account/679TYW8bafZJfXVWHtw3BnpWvY7PfDutW59CkviU2543",
          "botLike": false
        },
        {
          "address": "BGDVVqgbEX5E1xnk7rQCBz7Kewra3AuYinsckZSRANUY",
          "realizedPnlUsd": 444107.4641113837,
          "unrealizedPnlUsd": 0,
          "buyCount": 155,
          "sellCount": 789,
          "buyUsd": 85876.8209746513,
          "sellUsd": 529984.285086035,
          "avgBuyPriceUsd": 90.47406946169018,
          "avgSellPriceUsd": 91.43412549038155,
          "explorerUrl": "https://solscan.io/account/BGDVVqgbEX5E1xnk7rQCBz7Kewra3AuYinsckZSRANUY",
          "botLike": false
        },
        {
          "address": "CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY",
          "realizedPnlUsd": 384183.9125584688,
          "unrealizedPnlUsd": 1460249.198665034,
          "buyCount": 13115,
          "sellCount": 3139,
          "buyUsd": 10527902.273740375,
          "sellUsd": 3679514.049612678,
          "avgBuyPriceUsd": 103.18124109664384,
          "avgSellPriceUsd": 115.2105587244622,
          "explorerUrl": "https://solscan.io/account/CJLfxQxrbsExRwWKv7GPZ3g8h1wTDHDoY47xSt7NJzHY",
          "botLike": true
        },
        {
          "address": "HVyzfES78ewe2VQxxqCNZVR5RkMmXVfiuDbUAd2pWFPx",
          "realizedPnlUsd": 361156.7840579214,
          "unrealizedPnlUsd": 0,
          "buyCount": 0,
          "sellCount": 80,
          "buyUsd": 0,
          "sellUsd": 361156.7840579214,
          "avgBuyPriceUsd": 0,
          "avgSellPriceUsd": 106.47656146217047,
          "explorerUrl": "https://solscan.io/account/HVyzfES78ewe2VQxxqCNZVR5RkMmXVfiuDbUAd2pWFPx",
          "botLike": false
        }
      ],
      "sellDominance": {
        "top1": 0.39374317202168146,
        "top3": 0.6440676949438167
      }
    },
    "holdersTrend": {
      "days": 7,
      "current": 24199,
      "start": 17117,
      "change": 7082,
      "changePct": 41.4,
      "direction": "up",
      "points": [
        [
          "2026-11-27T02:51:20.972Z",
          17117
        ],
        [
          "2026-11-27T10:24:30.836Z",
          17185
        ],
        [
          "2026-11-27T15:59:36.498Z",
          17230
        ],
        [
          "2026-11-28T02:19:35.713Z",
          17315
        ],
        [
          "2026-11-29T14:58:26.849Z",
          17917
        ],
        [
          "2026-11-29T18:43:43.503Z",
          19108
        ],
        [
          "2026-11-30T01:04:39.897Z",
          19059
        ],
        [
          "2026-11-30T08:38:06.555Z",
          19059
        ],
        [
          "2026-12-01T01:15:00.434Z",
          20624
        ],
        [
          "2026-12-01T09:12:17.222Z",
          20032
        ],
        [
          "2026-12-01T10:33:54.068Z",
          20024
        ],
        [
          "2026-12-01T12:16:57.162Z",
          20004
        ],
        [
          "2026-12-01T13:59:07.657Z",
          20030
        ],
        [
          "2026-12-01T15:45:30.666Z",
          20030
        ],
        [
          "2026-12-01T17:14:54.986Z",
          20093
        ],
        [
          "2026-12-01T18:49:05.615Z",
          20175
        ],
        [
          "2026-12-01T20:27:02.907Z",
          20169
        ],
        [
          "2026-12-01T21:52:32.646Z",
          20204
        ],
        [
          "2026-12-01T23:50:45.501Z",
          20167
        ],
        [
          "2026-12-02T01:36:42.092Z",
          20134
        ],
        [
          "2026-12-02T03:23:26.782Z",
          20118
        ],
        [
          "2026-12-02T04:49:53.554Z",
          20122
        ],
        [
          "2026-12-02T06:35:17.404Z",
          20114
        ],
        [
          "2026-12-02T08:14:33.502Z",
          20144
        ],
        [
          "2026-12-02T09:53:12.770Z",
          20158
        ],
        [
          "2026-12-02T11:20:27.777Z",
          20178
        ],
        [
          "2026-12-02T13:02:49.859Z",
          20285
        ],
        [
          "2026-12-02T14:45:20.807Z",
          20304
        ],
        [
          "2026-12-02T16:23:27.760Z",
          21421
        ],
        [
          "2026-12-02T17:44:12.538Z",
          21346
        ],
        [
          "2026-12-02T19:23:32.424Z",
          21278
        ],
        [
          "2026-12-02T21:08:33.779Z",
          21374
        ],
        [
          "2026-12-02T22:54:30.175Z",
          21955
        ],
        [
          "2026-12-03T00:28:49.798Z",
          22348
        ],
        [
          "2026-12-03T02:10:59.207Z",
          22306
        ],
        [
          "2026-12-03T03:44:38.737Z",
          22537
        ],
        [
          "2026-12-03T05:08:31.802Z",
          23198
        ],
        [
          "2026-12-03T07:01:38.996Z",
          23678
        ],
        [
          "2026-12-03T08:35:15.226Z",
          23678
        ],
        [
          "2026-12-03T10:14:21.147Z",
          23797
        ],
        [
          "2026-12-03T11:34:58.382Z",
          23797
        ],
        [
          "2026-12-03T13:13:05.902Z",
          23892
        ],
        [
          "2026-12-03T14:48:53.212Z",
          23923
        ],
        [
          "2026-12-03T16:26:50.849Z",
          23925
        ],
        [
          "2026-12-03T17:48:24.876Z",
          24151
        ],
        [
          "2026-12-03T19:24:57.007Z",
          24127
        ],
        [
          "2026-12-03T21:00:46.518Z",
          24137
        ],
        [
          "2026-12-03T22:42:19.612Z",
          24177
        ],
        [
          "2026-12-04T00:04:55.380Z",
          24181
        ],
        [
          "2026-12-04T01:43:38.815Z",
          24199
        ]
      ]
    },
    "impact": null,
    "stampede": null,
    "token": {
      "gtScore": 76.62337662337663,
      "holders": 24201,
      "mintAuthority": true,
      "freezeAuthority": true,
      "top10HolderPct": 0
    },
    "concentration": {
      "largestPoolShare": 0.4315627290698721,
      "hhi": 0.32487743582258327
    },
    "sellSideParticipationHint": {
      "value": 1.96,
      "text": "Sells were 51% of observed volume, so each 1% participation in two-way volume is about 2.0% of sell-side flow. The P10 budget still counts both directions."
    },
    "warnings": [
      {
        "code": "FLOW_COVERAGE_PARTIAL",
        "severity": "info",
        "text": "Fetched the last 2,723 trades, covering 01:18–01:52 UTC. Flow figures describe that window, not a full day."
      },
      {
        "code": "mint_authority_active",
        "severity": "block",
        "text": "The mint authority is still active, so supply can be inflated while you exit."
      },
      {
        "code": "freeze_authority_active",
        "severity": "block",
        "text": "The freeze authority is still active, so token accounts can be frozen mid-exit."
      }
    ],
    "reasons": {
      "impact": "Impact needs at least 60 net-selling minutes with a price print; 42 were available.",
      "stampede": "Stampede needs 3 hourly buckets with at least 5 trades; 0 were available."
    }
  },
  "impact": null,
  "timing": {
    "basis": "28d hourly pool history, UTC hour of day",
    "profile": [
      {
        "hourUtc": 0,
        "medianCapacityUsd": 521.75,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 1,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 2,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 3,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 4,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 5,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 6,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 7,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 8,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 9,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 10,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 11,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 12,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 13,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 14,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 15,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 16,
        "medianCapacityUsd": 0,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 17,
        "medianCapacityUsd": 1158.75,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 18,
        "medianCapacityUsd": 234.78,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 19,
        "medianCapacityUsd": 277.79,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 20,
        "medianCapacityUsd": 699.48,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 21,
        "medianCapacityUsd": 290.6,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 22,
        "medianCapacityUsd": 275.45,
        "p10CapacityUsd": 0
      },
      {
        "hourUtc": 23,
        "medianCapacityUsd": 229.52,
        "p10CapacityUsd": 0
      }
    ],
    "bestWindows": [
      {
        "startUtc": 0,
        "endUtc": 0,
        "p10CapacityUsd": 0
      }
    ],
    "worstHours": [
      0,
      1,
      2
    ],
    "nextBestStart": "2026-12-04T01:00:00.000Z"
  },
  "stampede": null,
  "exitScore": {
    "value": 24,
    "band": "shut",
    "contributions": [
      {
        "factor": "size_vs_p10",
        "points": 0,
        "max": 35,
        "text": "$5,000 exceeds a P10 capacity of $0."
      },
      {
        "factor": "impact",
        "points": 0,
        "max": 20,
        "text": "The impact coefficient is unavailable, so slippage is not scored."
      },
      {
        "factor": "dominance",
        "points": 10,
        "max": 15,
        "text": "One wallet made 39% of top-trader sells."
      },
      {
        "factor": "holders",
        "points": 10,
        "max": 10,
        "text": "Holders up (41.4%) over 7 days."
      },
      {
        "factor": "concentration",
        "points": 10,
        "max": 10,
        "text": "Largest pool holds 43% of volume."
      },
      {
        "factor": "stampede",
        "points": 0,
        "max": 10,
        "text": "Stampede pressure is unavailable."
      }
    ],
    "calibration": {
      "source": "Live Proof",
      "samples": 0,
      "withinBandShare": null,
      "note": "Share of real purchases that fit under the outage P10 and whose immediate Jupiter sell-back quote stayed within 1% of their mark."
    }
  },
  "blockers": [
    {
      "code": "FLOW_COVERAGE_PARTIAL",
      "severity": "info",
      "text": "Fetched the last 2,723 trades, covering 01:18–01:52 UTC. Flow figures describe that window, not a full day."
    },
    {
      "code": "mint_authority_active",
      "severity": "block",
      "text": "The mint authority is still active, so supply can be inflated while you exit."
    },
    {
      "code": "freeze_authority_active",
      "severity": "block",
      "text": "The freeze authority is still active, so token accounts can be frozen mid-exit."
    }
  ],
  "confidence": {
    "level": "medium",
    "reasons": [
      "28 days of hourly pool history",
      "flow window partial (Fetched the last 2,723 trades, covering 01:18–01:52 UTC.)",
      "Jupiter quotes fresh",
      "4 pools tracked"
    ]
  },
  "actions": {
    "blink": "http://127.0.0.1:3031/actions/exit?mint=ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe&usd=250",
    "dialTo": "https://dial.to/?action=solana-action%3Ahttp%3A%2F%2F127.0.0.1%3A3031%2Factions%2Fexit%3Fmint%3DANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe%26usd%3D250",
    "watch": "http://127.0.0.1:3031/markets/ANTBTZQ1EUuTxUs3tfeampxdqTWPHmwyJmcWj4xoAyNe#watch-panel"
  },
  "reasons": {
    "impact": "Impact needs at least 60 net-selling minutes with a price print; 42 were available.",
    "stampede": "Stampede needs 3 hourly buckets with at least 5 trades; 0 were available."
  }
};

/** Section 3 with 12 trades across 3 tokens. Mirrors test/fixtures/execution-report.json. */
export const SAMPLE_EXECUTION_REPORT = {
  "_fixture": {
    "note": "Twelve real sells of wallet HJET2UTj71Maj2vW2hPr5DSD3hXLeEFXrHUTJ92Ukrv5 across JUP, PENGU and STONK recorded on 2026-12-04 with real same-minute pool closes; USD volumes and token amounts scaled by 20000 so costs are visible, ladder quotes stubbed at 0.4% cost."
  },
  "asOf": "2026-12-04T01:30:00.000Z",
  "provider": "CoinGecko API · Pro",
  "attribution": {
    "text": "Data by CoinGecko",
    "url": "https://www.coingecko.com/en/api"
  },
  "wallet": "HJET2UTj71Maj2vW2hPr5DSD3hXLeEFXrHUTJ92Ukrv5",
  "mint": null,
  "window": {
    "days": 7,
    "from": "2026-11-27T01:30:00.000Z",
    "to": "2026-12-04T01:30:00.000Z"
  },
  "coverage": {
    "tradesFetched": 12,
    "sellsScored": 11,
    "complete": false,
    "note": "1 sell had no minute candle or exceeded the 40-pool candle budget and are unscored."
  },
  "trades": [
    {
      "at": "2026-12-04T01:10:43.000Z",
      "tx": "4K6hciLVcRh6brHTScmWHA2aQKFdDzoe22t28HtDqpaKHixMpPV5X5rPwdo6YsbJ27CpFFBG8sNw2uCizPmYhhMs",
      "pool": "GmQYmS8ieKwEx5x8J6bNsrCtaLK5XLWStoftEBP8EXLx",
      "dex": "orca",
      "token": {
        "mint": "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        "symbol": "STONK"
      },
      "tokenAmount": 1890.20278,
      "fillUsd": 107.55238,
      "fillPriceUsd": 0.056899914,
      "refPriceUsd": 0.056899914,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:59:37.000Z",
      "tx": "3Ls5eewG4h9YRQuZmUQkYGY7c6jdhDPN8jgQzrJW124zTUdz342Dwr8rfM8hri341TWvBXQWnu51X1M1CtEyyG6r",
      "pool": "KdcztfHmVNRd5qY7oR7AdoNhcpHhjXKesK9JTBnNxwL",
      "dex": "orca",
      "token": {
        "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        "symbol": "JUP"
      },
      "tokenAmount": 897.74,
      "fillUsd": 214.5032,
      "fillPriceUsd": 0.23893685,
      "refPriceUsd": 0.23893685,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:58:17.000Z",
      "tx": "hyUadigZTQ7QMTY981tnvWjf3Cv7upwUfQcXFTdgEkadPBPxEV338yRr3RbyGWDMPByq312bXfgdYTfkKS6Z1mV",
      "pool": "35P1MWTuRUuwPBGvZysjD1CCiSPbjUkxr61C8PW34drp",
      "dex": "orca",
      "token": {
        "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
        "symbol": "PENGU"
      },
      "tokenAmount": 351477.02,
      "fillUsd": 1425.1472,
      "fillPriceUsd": 0.0040547377,
      "refPriceUsd": 0.0040547377,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:57:40.000Z",
      "tx": "Jc1LpPypCGvz42CjGsuhfx1p6P2jr2SVWosgEcmyLD2x1NCHgSXb4dpPFpVnPrYgwGKbyvG8dq4P2Jaa7LMiGnn",
      "pool": "5svJLvcwkeBgxG5TUdnwZvzxLbHuJztwMVXLREd8qJ7P",
      "dex": "meteora",
      "token": {
        "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
        "symbol": "PENGU"
      },
      "tokenAmount": 334836.14,
      "fillUsd": 1363.9374,
      "fillPriceUsd": 0.0040734471,
      "refPriceUsd": 0.0040734471,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:57:26.000Z",
      "tx": "4S8dLNeATdM2hFAQ19oJYwr2VVz3A7amhuuSDbAQ2nTnF98g1Sdhie3RKHFGV9kEUPiyfwDwvZgyRHMdkPASim2B",
      "pool": "4DRwovSL7X4gWN94CrZQrDvgY2ytdMveWDHQU6LEGWg3",
      "dex": "pancakeswap-v3-solana",
      "token": {
        "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
        "symbol": "PENGU"
      },
      "tokenAmount": 348293.04,
      "fillUsd": 1415.7268000000001,
      "fillPriceUsd": 0.0040647578,
      "refPriceUsd": 0.0040625987,
      "refSource": "pool-minute-close",
      "slippagePct": -0.0531,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:56:51.000Z",
      "tx": "JHwxeKGSjoHomdxRnbMCR7Sm1VghQjZaLyW91YuKagK7oybf7S7An7fuPGHPq2CpumNDqFGnDPv2EnXmfpdAZzU",
      "pool": "Ft1cHxNviZQPwR3MkVRrXE8boRyR55Nbe5nuTfQ1QXEn",
      "dex": "meteora",
      "token": {
        "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        "symbol": "JUP"
      },
      "tokenAmount": 6750.88,
      "fillUsd": 1615.5508,
      "fillPriceUsd": 0.23930967,
      "refPriceUsd": 0.23930967,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:55:31.000Z",
      "tx": "35aatjDPyNeBCUyCPq1Jnyv9ArqaVMGMZvtzs3XN6P1RMJ6j9P7T9kTmbYSQmtR2U93cc6icrj8Knv91LcceRoQd",
      "pool": "G6aBi4h5xTVbb1rC8w41r5XKd94Zp66Ge446jH4u3PoH",
      "dex": "meteora",
      "token": {
        "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
        "symbol": "PENGU"
      },
      "tokenAmount": 358.42,
      "fillUsd": 1.412568,
      "fillPriceUsd": 0.0039410972,
      "refPriceUsd": 0.0039410972,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:46:56.000Z",
      "tx": "2REcQ7cMqscVbFpsN9M5QhMmWVvfEnLMWh2zBE5kYMFTaYLAmgvpahbBhbzq7JeU1kRiKQAajCy9f2obEKNJZHog",
      "pool": "C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz",
      "dex": "orca",
      "token": {
        "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        "symbol": "JUP"
      },
      "tokenAmount": 1414.98,
      "fillUsd": 340.4696,
      "fillPriceUsd": 0.24061793,
      "refPriceUsd": 0.24061793,
      "refSource": "pool-minute-close",
      "slippagePct": 0,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-04T00:46:23.000Z",
      "tx": "61wy6d5HajXAshNr2CF6FzGf7Zw8jC7QLrGwbGad5xRRPymbNkgHxGaDWBWHDgz7cA9dvMvDhJLFktj16p7pSKtY",
      "pool": "C1MgLojNLWBKADvu9BHdtgzz1oZX4dZ5zGdGcgvvW8Wz",
      "dex": "orca",
      "token": {
        "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        "symbol": "JUP"
      },
      "tokenAmount": 2526.84,
      "fillUsd": 610.7528,
      "fillPriceUsd": 0.24170617,
      "refPriceUsd": 0.24061793,
      "refSource": "pool-minute-close",
      "slippagePct": -0.4523,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-03T01:25:09.000Z",
      "tx": "3XmnJbcqqk7pEMmuNUdKzJv5PSwUfPX2Gm7fJYqXgikDYBmoJizodnZUSTMPtv5gm5vQuFnBfEz7qbRLF5uBXe5V",
      "pool": "DkVN7RKTNjSSER5oyurf3vddQU2ZneSCYwXvpErvTCFA",
      "dex": "orca",
      "token": {
        "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
        "symbol": "JUP"
      },
      "tokenAmount": 1138.3600000000001,
      "fillUsd": 261.58480000000003,
      "fillPriceUsd": 0.22979098,
      "refPriceUsd": 0.22933313,
      "refSource": "pool-minute-close",
      "slippagePct": -0.1996,
      "hiddenCostUsd": 0,
      "anomalous": false
    },
    {
      "at": "2026-12-03T01:24:20.000Z",
      "tx": "4ULeogkXUbG5LgW2JbbZk95UQYCny57jr8ifmLATNf6Bv1SVytTA5Z77NPgYjg8PMnwkMBPDkHTDJmXVyp8vvboN",
      "pool": "GezArkyjgqsjid7m9zg3jkxxFmnHuh8dDzmqUpbL7K59",
      "dex": "raydium",
      "token": {
        "mint": "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        "symbol": "STONK"
      },
      "tokenAmount": 6130.05138,
      "fillUsd": 412.75739999999996,
      "fillPriceUsd": 0.067333426,
      "refPriceUsd": 0.067333473,
      "refSource": "pool-minute-close",
      "slippagePct": 0.0001,
      "hiddenCostUsd": 0.000413,
      "anomalous": false
    },
    {
      "at": "2026-12-03T01:23:00.000Z",
      "tx": "4bmAJgvjes8QhwjQwKKGZgFjcfVpUB3mG127DAexk8CG8X2ScGvpbvofiwMANC51ZNnxtH7Txvmx6oLZRT7T4av9",
      "pool": "B5KWzkNh8USvh2UeiePpy2Gv2zCZbQUBiYQhWfnmCmST",
      "dex": "orca",
      "token": {
        "mint": "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
        "symbol": "STONK"
      },
      "tokenAmount": 6124.36498,
      "fillUsd": 417.99179999999996,
      "fillPriceUsd": 0.068250651,
      "refPriceUsd": null,
      "refSource": null,
      "slippagePct": null,
      "hiddenCostUsd": null,
      "anomalous": false
    }
  ],
  "totals": {
    "sells": 12,
    "soldUsd": 8187.386748,
    "hiddenCostUsd": 0.000413,
    "hiddenCostPct": 0,
    "worst": {
      "tx": "4ULeogkXUbG5LgW2JbbZk95UQYCny57jr8ifmLATNf6Bv1SVytTA5Z77NPgYjg8PMnwkMBPDkHTDJmXVyp8vvboN",
      "slippagePct": 0.0001,
      "hiddenCostUsd": 0.000413
    }
  },
  "byToken": [
    {
      "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
      "symbol": "PENGU",
      "sells": 4,
      "soldUsd": 4206.223968,
      "hiddenCostUsd": 0,
      "hiddenCostPct": 0
    },
    {
      "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      "symbol": "JUP",
      "sells": 5,
      "soldUsd": 3042.8612,
      "hiddenCostUsd": 0,
      "hiddenCostPct": 0
    },
    {
      "mint": "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
      "symbol": "STONK",
      "sells": 3,
      "soldUsd": 938.30158,
      "hiddenCostUsd": 0.000413,
      "hiddenCostPct": 0.0001
    }
  ],
  "ladderComparison": [
    {
      "mint": "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv",
      "symbol": "PENGU",
      "soldUsd": 4206.223968,
      "actualCostUsd": 0,
      "ladderCostUsd": 16.82,
      "note": "Ladder of 4 slices at today's Jupiter quotes."
    },
    {
      "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
      "symbol": "JUP",
      "soldUsd": 3042.8612,
      "actualCostUsd": 0,
      "ladderCostUsd": 12.17,
      "note": "Ladder of 4 slices at today's Jupiter quotes."
    },
    {
      "mint": "6GmAFSYs4gk3FDao5FzzySQpPZaWsa4rUJHacpMpUNgx",
      "symbol": "STONK",
      "soldUsd": 938.30158,
      "actualCostUsd": 0.000413,
      "ladderCostUsd": 3.75,
      "note": "Ladder of 4 slices at today's Jupiter quotes."
    }
  ],
  "reasons": {
    "trades": null,
    "ladderComparison": null
  }
};
