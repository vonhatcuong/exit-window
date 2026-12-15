# API contract v2 (bot insights) — shared by backend and UI work

Base: existing `GET /api/market?mint=`, `GET /api/insights?mint=`, `GET /api/ladder?mint=&size=`, `GET /api/quote`, `GET /api/discover`, `/api/watches*`, `/mcp` stay as they are. v2 **adds fields** to `insights` and **adds routes**. Every object that comes from a provider carries `capturedAt` (ISO) and the response carries `provider` (e.g. `"CoinGecko API · Pro"`) and `attribution: { text: "Data by CoinGecko", url: "https://www.coingecko.com/en/api" }`. Numbers are plain JSON numbers; percentages that are **shares are 0–1**; fields named `*Pct` are **0–100**. Missing data is `null` plus a human reason in `reasons.<field>`; the UI never assumes a field exists.

## 1. `insights` additions (returned by `/api/insights` and inside `/api/market`)

```jsonc
{
  "capturedAt": "2026-12-04T00:43:14.696Z",
  "provider": "CoinGecko API · Pro",
  "attribution": { "text": "Data by CoinGecko", "url": "https://www.coingecko.com/en/api" },

  // CHANGED: real 24h window from trades/range over the tracked USDC pools. Honest coverage.
  "flow24h": {
    "buyUsd": 1834567.2, "sellUsd": 1621004.9, "sellShare": 0.469, "trades": 18422,
    "anomalousExcluded": 3,
    "windowStart": "2026-12-03T00:43:00.000Z", "windowEnd": "2026-12-04T00:43:00.000Z",
    "coverage": { "requested": "24h", "complete": true, "tradesFetched": 18422, "pools": 4, "note": null },
    // 24 hourly buckets, oldest first; hourStart ISO. Missing hours are present with zeros.
    "buckets": [ { "hourStart": "2026-12-03T00:00:00.000Z", "buyUsd": 70210.1, "sellUsd": 64011.4, "trades": 702 } ]
  },
  // when coverage is partial: complete=false, note like "Covers the latest 2,400 trades, 03:10–00:43 UTC."

  "largeSells": [ { "usd": 1023.3, "at": "2026-12-04T00:41:59Z", "tx": "3FGi…", "pool": "Hfgj…", "dex": "Meteora", "trader": "BTRm…" } ],

  // NEW: GeckoTerminal top traders. These are ALL-TIME figures for the token; label them so.
  "topTraders": {
    "scope": "all-time",
    "items": [
      { "address": "BTRmtKFCu7QSVNHQJiHbn5xVurtPJv6zuDZZmQAYCivf", "realizedPnlUsd": 183134958.4, "unrealizedPnlUsd": null,
        "buyCount": 132977, "sellCount": 374148, "buyUsd": 91862429.2, "sellUsd": 274997387.6,
        "avgBuyPriceUsd": 1.1012, "avgSellPriceUsd": 1.0339, "botLike": true, "explorerUrl": "https://solscan.io/account/BTRm…" }
    ],
    // top1 / top3 share of the summed sellUsd of the listed traders (0–1)
    "sellDominance": { "top1": 0.41, "top3": 0.68 }
  },
  // botLike = sellCount + buyCount >= 10_000 or (sellCount > 0 and sellCount/buyCount between 0.5 and 2 and count >= 2_000)

  // NEW: holders over 7 days from holders_chart
  "holdersTrend": {
    "days": 7, "current": 825256, "start": 831900, "change": -6644, "changePct": -0.8,
    "direction": "flat",            // "up" >= +2%, "down" <= -2%, else "flat"
    "points": [ ["2026-11-27T00:30:00.000Z", 831900], ["2026-12-04T00:46:42.785Z", 825256] ]   // ≤ 50 points, downsampled evenly
  },

  "token": { "gtScore": 90, "holders": 825256, "mintAuthority": false, "freezeAuthority": false, "top10HolderPct": 65.3 },
  "concentration": { "largestPoolShare": 0.69, "hhi": 0.52 },
  "sellSideParticipationHint": { "value": 8, "text": "…" },

  // warnings: existing codes plus
  //   SELL_DOMINANCE_HIGH  (warn)  top1 sellDominance > 0.40
  //   HOLDERS_FALLING      (warn)  holdersTrend.changePct <= -5
  //   FLOW_COVERAGE_PARTIAL(info)  flow24h.coverage.complete === false
  "warnings": [ { "code": "SELL_DOMINANCE_HIGH", "severity": "warn", "text": "One wallet made 41% of the sells among the top traders of this token." } ],
  "reasons": { "flow24h": null, "topTraders": null, "holdersTrend": null, "largeSells": null, "token": null, "concentration": null }
}
```

## 2. `POST /api/exit-plan` (also `GET /api/exit-plan?mint=&size=&maxLossPct=`) and MCP tool `plan_exit`

Request: `{ "mint": "JUPy…", "sizeUsd": 5000, "maxLossPct": 3 }` (`maxLossPct` optional, 0.5–20; default = current UI default). One call for a bot: composes market decision + ladder + insights.

```jsonc
{
  "asOf": "2026-12-04T00:50:00.000Z",
  "provider": "CoinGecko API · Pro", "attribution": { "text": "Data by CoinGecko", "url": "https://www.coingecko.com/en/api" },
  "mint": "JUPy…", "token": { "symbol": "JUP", "name": "Jupiter", "image": null },
  "sizeUsd": 5000, "maxLossPct": 3,
  "verdict": "fits",                       // "fits" | "tight" | "blocked"
  "verdictText": "A $5,000 exit fits the P10 hourly capacity with the largest pool offline.",
  "capacity": {
    "nowUsd": 184000, "p10Usd": 61000, "p10OutageUsd": 23000,   // same numbers the market page shows
    "windowDays": 28, "participationShare": 0.05, "lossBudgetUsd": 150
  },
  "ladder": {
    "source": "Jupiter Swap V2",
    "slices": [ { "sizeUsd": 1250, "outUsd": 1246.1, "priceImpactPct": 0.08, "gapBps": 3 } ],
    "totalOutUsd": 4981.4, "avgImpactPct": 0.11, "recommendedSliceUsd": 1250
  },
  "insights": { /* section 1 object */ },
  "blockers": [ { "code": "…", "severity": "block|warn|info", "text": "…" } ],   // = insights.warnings
  "confidence": { "level": "high", "reasons": ["28 days of hourly pool history", "full 24h of trade flow", "4 pools tracked"] },
  // level: high = history ≥ 21d AND flow complete AND quotes ok; medium = one missing; low = two or more missing
  "actions": {
    "blink": "https://ahaform.tech/actions/exit?mint=JUPy…&usd=1250",
    "dialTo": "https://dial.to/?action=solana-action:https%3A%2F%2Fahaform.tech%2Factions%2Fexit%3Fmint%3DJUPy…%26usd%3D1250",
    "watch": "https://ahaform.tech/app/markets/JUPy…/watch"
  }
}
```

Errors: `400 { "error": "…" }` for bad mint/size; `429` with `retryAfter` when upstream limited (existing behaviour).

## 2b. Derived model fields (core logic; computed in `lib/exit-model.js`, never raw passthrough)

Present inside `/api/exit-plan` (all four) and inside `insights` (`impact`, `stampede` only, since they need no position size).

```jsonc
"impact": {
  "lambdaPctPerKUsd": 0.012,          // expected % price move per $1,000 net sell, from minute regression over flow24h
  "r2": 0.31, "sampleMinutes": 1380, "method": "minute-regression-v1",
  "capacityForBudgetUsd": 12500,      // lossBudgetUsd / lambda (null in insights when no size)
  "curve": [ { "sellUsd": 1000, "expectedImpactPct": 0.012 }, { "sellUsd": 5000, "expectedImpactPct": 0.06 }, { "sellUsd": 25000, "expectedImpactPct": 0.3 } ],
  "quoteGapPct": 0.07                 // Jupiter quoted impact for recommended slice minus curve estimate (exit-plan only)
},
"timing": {
  "basis": "28d hourly pool history, UTC hour of day",
  "profile": [ { "hourUtc": 0, "medianCapacityUsd": 70000, "p10CapacityUsd": 22000 } ],   // 24 entries
  "bestWindows": [ { "startUtc": 13, "endUtc": 17, "p10CapacityUsd": 61000 } ],            // ≤ 3, contiguous hours above the daily P10 median
  "worstHours": [ 3, 4, 5 ],
  "nextBestStart": "2026-12-04T13:00:00.000Z"
},
"stampede": {
  "level": "calm",                    // "calm" | "elevated" | "stampede"
  "score": 0.12,                      // 0–1
  "currentHourSellShare": 0.47, "baselineSellShare": 0.49, "zScore": -0.3,
  "largeSellCluster": { "count": 1, "windowMinutes": 60, "threshold": 2 },
  "signals": [ { "code": "TOP_TRADER_SELLING", "active": false, "text": "…" }, { "code": "HOLDERS_FALLING", "active": false, "text": "…" }, { "code": "SELL_SHARE_SPIKE", "active": false, "text": "…" } ]
},
"exitScore": {
  "value": 78, "band": "open",        // open ≥ 70, narrow 45–69, closing 25–44, shut < 25
  "contributions": [
    { "factor": "size_vs_p10", "points": 30, "max": 35, "text": "$5,000 is 8% of the P10 hourly capacity." },
    { "factor": "impact", "points": 18, "max": 20, "text": "Expected slippage 0.06% for the full size." },
    { "factor": "dominance", "points": 8, "max": 15, "text": "One wallet made 41% of top-trader sells." },
    { "factor": "holders", "points": 10, "max": 10, "text": "Holders flat over 7 days." },
    { "factor": "concentration", "points": 7, "max": 10, "text": "Largest pool holds 69% of volume." },
    { "factor": "stampede", "points": 5, "max": 10, "text": "Calm." }
  ],
  "calibration": { "source": "Live Proof", "samples": 212, "withinBandShare": 0.91, "note": "Share of real purchases whose observed impact fell inside the band the score predicted." }
}
```

Rules: deterministic, fixed weights listed in `docs/methodology.md`; every factor that lacks data contributes 0 points and adds a `reasons.<factor>` entry; `exitScore.band` and `stampede.level` are what the webhook watches (see section 4: `changes[].field` ∈ `verdict | exitScore.band | stampede.level | capacity.p10Usd`).

## 3. `GET /api/execution-report?wallet=<address>&mint=<optional>&days=30`

Reads the wallet's sells on Solana (Analyst `wallets/{address}/trades`, optional `token_address` filter), newest first, ≤ 200 trades within `days`. Reference price = close of the **minute candle of the pool the trade filled in** at the trade's minute (`pools/{pool}/ohlcv/minute`, cached per pool+minute). For a sell: `slippagePct = (refPrice - fillPrice) / refPrice * 100`; `hiddenCostUsd = max(0, slippagePct/100 * fillUsd)`.

```jsonc
{
  "asOf": "…", "provider": "CoinGecko API · Pro", "attribution": { … },
  "wallet": "HJET…", "mint": null, "window": { "days": 30, "from": "…", "to": "…" },
  "coverage": { "tradesFetched": 143, "sellsScored": 61, "complete": true, "note": null },
  "trades": [
    { "at": "2026-12-04T01:13:29Z", "tx": "2dmp…", "pool": "2t7n…", "dex": "raydium-clmm",
      "token": { "mint": "98kf…pump", "symbol": "XYZ" }, "tokenAmount": 0.26936,
      "fillUsd": 0.31, "fillPriceUsd": 0.0011362, "refPriceUsd": 0.0011390, "refSource": "pool-minute-close",
      "slippagePct": 0.25, "hiddenCostUsd": 0.0008, "anomalous": false }
  ],
  "totals": { "sells": 61, "soldUsd": 48210.5, "hiddenCostUsd": 612.3, "hiddenCostPct": 1.27,
              "worst": { "tx": "…", "slippagePct": 9.4, "hiddenCostUsd": 210.2 } },
  "byToken": [ { "mint": "…", "symbol": "…", "sells": 12, "soldUsd": 9000, "hiddenCostUsd": 300, "hiddenCostPct": 3.3 } ],
  // What Exit Window would have charged: ladder of the same total at today's quotes, per token with ≥ 3 sells. null when no quote.
  "ladderComparison": [ { "mint": "…", "symbol": "…", "soldUsd": 9000, "actualCostUsd": 300, "ladderCostUsd": 42, "note": "Ladder of 4 slices at today's Jupiter quotes." } ],
  "reasons": { "trades": null, "ladderComparison": null }
}
```

Wallet address validation = Solana base58 32–44. `400` on bad address. A wallet with no sells returns `trades: []`, `totals.sells: 0`.

## 4. Exit Watch webhook

- `POST /api/watches` body gains optional `webhookUrl` (https only, ≤ 500 chars). Response gains `webhook: { url, secret }` **once** at creation (secret is random 32 bytes hex, stored hashed-less in SQLite; it is the HMAC key). `GET` returns `webhook: { url, lastDeliveryAt, lastStatus }` without the secret.
- Worker, on a state change it already records as an event, POSTs JSON `{ "event": "exit_watch", "watchId": "…", "mint": "…", "at": "…", "changes": [ { "field": "verdict", "from": "fits", "to": "tight" } ], "current": { /* summary: verdict, capacity.p10Usd, blockers count */ } }` with headers `content-type: application/json`, `x-exit-window-signature: sha256=<hex hmac of raw body>`, `x-exit-window-event: exit_watch`. Timeout 5 s, 3 attempts (0 s, 30 s, 5 min). Stores `last_delivery_at`, `last_status`.
- `POST /api/watches/:id/test-webhook` sends `{ "event": "test", … }` (owner only).

## 5. Solana Actions / Blink

- `GET /actions.json` → `{ "rules": [ { "pathPattern": "/actions/exit*", "apiPath": "/actions/exit*" } ] }`.
- `GET /actions/exit?mint=&usd=` → `{ "type": "action", "icon": "<absolute png/svg url>", "title": "Sell one Exit Window slice of JUP", "description": "…capacity and impact in one line…", "label": "Sell $1,250", "links": { "actions": [ { "type": "transaction", "label": "Sell $1,250", "href": "/actions/exit?mint=…&usd=1250" }, { "type": "transaction", "label": "Sell $625", "href": "…" }, { "type": "transaction", "label": "Custom", "href": "/actions/exit?mint=…&usd={usd}", "parameters": [ { "name": "usd", "label": "USD to sell", "required": true } ] } ] } }`.
- `POST /actions/exit?mint=&usd=` body `{ "account": "<pubkey>" }` → Jupiter `GET https://api.jup.ag/swap/v2/order?inputMint=<mint>&outputMint=<USDC>&amount=<token base units for usd at current price>&taker=<account>` → `{ "type": "transaction", "transaction": "<base64>", "message": "Sell $1,250 of JUP for ≈ $1,246 USDC (impact 0.08%)." }`. `usd` capped at the ladder's recommended slice × 4 and at $50,000; refuse (`400`, `{ "message": "…" }`) when insights carry a `block` warning.
- Headers on all `/actions*` responses: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,POST,OPTIONS`, `Access-Control-Allow-Headers: Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Accept-Action-Version, X-Accept-Blockchain-Ids`, `Access-Control-Expose-Headers: X-Action-Version, X-Blockchain-Ids`, `X-Action-Version: 2.4`, `X-Blockchain-Ids: solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp`. `OPTIONS` answers `204`.

## 6. MCP tools added

`plan_exit` (= section 2), `wallet_execution_report` (= section 3). Both documented in `docs/mcp.md`.

## 7. Fixtures (UI builds against these; backend ships them as recorded responses)

- `test/fixtures/insights-v2-jup.json` – full section 1 for JUP with complete coverage.
- `test/fixtures/insights-v2-thin.json` – a thin memecoin: partial coverage, SELL_DOMINANCE_HIGH, HOLDERS_FALLING, one `block`.
- `test/fixtures/exit-plan-jup.json` – section 2, verdict `fits`.
- `test/fixtures/exit-plan-blocked.json` – section 2, verdict `blocked`.
- `test/fixtures/execution-report.json` – section 3 with 12 trades across 3 tokens.
- `public/dev-fixtures.js` re-exports the same shapes for `dev-*.html` pages (UI side keeps them in sync by copying the JSON, no new tooling).

## 8. Additions after live verification (04/12/2026)

Found while checking the merged build against real JUP, WIF and ANT data. All fields are additive; clients that ignore them keep working.

- `capacity.nowUsd` is the trailing 24 hours × share (same horizon as `p10Usd` / `p10OutageUsd`); `capacity.hourlyNowUsd` is the latest hour alone.
- `impact.lambdaUpperPctPerKUsd` (one-sided 95% bound), `impact.fit` (`strong | moderate | weak`), `impact.maxObservedNetSellUsd`, `impact.curve[].upperImpactPct`; `impact.capacityForBudgetUsd` is sized on the bound and `impact.extrapolated` says when it exceeds the largest observed net-selling minute. The Exit Score impact factor uses the bound.
- `insights.flow24h.detail`: `{ bucketMinutes, buckets[{ start, buyUsd, sellUsd, trades }] }` when the full feed is partial and a finer bucket qualifies, else `null`.
- `insights.largeFlow24h`: `{ minUsd, buyUsd, sellUsd, sellShare, trades, windowStart, windowEnd, complete, buckets[24] }` from the size-floored range call, or `null`. `insights.largeSellsWindow`: `{ windowStart, windowEnd, complete, minUsd }` for `largeSells`.
- `stampede.bucketMinutes`, `stampede.baselineBuckets`; `stampede.largeSellCluster` gains `baselineMedian` and `baselineHours`, and `threshold` is data-driven (`null` without a baseline).
- Execution report: `trades[].refSource` is `pool-prior-minute-close` (arrival price) and falls back to `pool-minute-close`.
- Trade rows that GeckoTerminal indexes twice (same transaction, direction and USD value) are counted once in flow, impact, large sells and wallet reports.

## 9. Accounts, API keys and the public sample (04/12/2026)

Applies when the server has Supabase sign-in configured. Without it the server runs open: nothing below is enforced and the account routes answer `503`.

- Every `/api/*` route needs `Authorization: Bearer <credential>`, where the credential is a Supabase session token (the web app) or an API key `ew_live_<43 base64url chars>` (bots). Missing or invalid: `401 { "error": "Sign in to Exit Window or send an API key to use this endpoint." }` with `WWW-Authenticate: Bearer realm="Exit Window"`.
- Open routes: `GET /api/auth/config`, `GET /api/live-proof`, `GET /api/sample?mint=` and the Blink (`/actions.json`, `/actions/exit`).
- `GET /api/sample?mint=<JUP | WIF | JitoSOL mint>` returns the section 2 plan for $5,000 and a 3% loss budget. Any other mint: `400`.
- `GET /api/settings` → `{ "settings": { "defaultSizeUsd": 5000, "maxLossPct": 3, "participationPct": 5, "horizonHours": 24, "webhookUrl": "" } }`. `PUT /api/settings` takes any subset of those fields (size 100–10,000,000; loss 0.5–20; participation an integer 1–20; horizon 1, 6, 24 or 72; webhook `https` or empty) and returns `{ "settings": … }` with the merged values. `PUT` needs a session; an API key gets `403`.
- `GET /api/keys` → `{ "keys": [{ "id", "label", "hint": "ew_live_…AbCd", "createdAt", "lastUsedAt", "revokedAt"? }], "limit": 5 }`. `POST /api/keys { "label" }` → `201 { "key": { … }, "secret": "ew_live_…" }`; the secret is returned once and stored as a SHA-256 hash. A sixth active key: `409`. `POST /api/keys/<id>/revoke` → `{ "key": { … } }`, or `404` for a key of another account. All three need a session; an API key gets `403`.
- A key and the session of the account that made it are the same owner: watches created with either show up for both. `/mcp` accepts the key as its bearer.

## 10. Market history (04/12/2026)

Every market, trade and token answer is read from the history store (`market-history.sqlite`, next to the watch database). A request fetches upstream only what is missing or stale, writes it, then reads it back, so response shapes in sections 1–9 are unchanged.

- `GET /api/history?mint=<mint>` (account required when sign-in is configured) → what is stored for one token:

```json
{
  "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "tracked": true,
  "trackedReason": "preset",
  "lastCollectedAt": "2026-12-04T10:15:07.000Z",
  "data": {
    "prices":    { "rows": 96,    "first": "2026-12-03T10:15:00.000Z", "last": "2026-12-04T10:15:00.000Z" },
    "pools":     { "rows": 384,   "first": "…", "last": "…" },
    "candles":   { "rows": 2688,  "first": "…", "last": "…" },
    "trades":    { "rows": 35700, "first": "…", "last": "…" },
    "snapshots": { "rows": 96,    "first": "…", "last": "…" },
    "quotes":    { "rows": 288,   "first": "…", "last": "…" },
    "plans":     { "rows": 96,    "first": "…", "last": "…" }
  }
}
```

  `trackedReason` is `preset`, `watch`, `requested` or `null`. `first` and `last` are `null` when `rows` is 0. A server without a store answers `503`.
- `isSnapshot: true` on a market means a refresh was rate limited (`429`) or failed upstream (`502`) and the stored market, at most 48 hours old, was returned. Its assessment status is `refresh_data`; `/api/exit-plan`, `/api/sample`, `plan_exit` and `/actions/exit` answer `503` until live data returns.
- The collector (`HISTORY_COLLECT=1`) and the tracked set are described in [deployment.md](deployment.md).
