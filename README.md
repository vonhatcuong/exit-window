# Exit Window

Exit Window helps Solana spot traders and treasury operators set an exit horizon before sizing a long-tail position. Enter a USD position value and a share of historical volume you expect to participate in. The planner shows the shortest tested window that fits at the 10th percentile of historical capacity. Switch off the largest pool to see how concentration changes the result.

Built from scratch for the [CoinGecko × Superteam Long Tail Trading & Financial Markets track](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/).

- **Live app:** [exit-window.ahaform.tech](https://exit-window.ahaform.tech). The landing page, `/bots`, `/live-proof` and the Blink are open; `/app` asks you to sign in with a Solana wallet.
- **Repository:** [github.com/vonhatcuong/exit-window](https://github.com/vonhatcuong/exit-window)
- **Agents:** [MCP setup and tool reference](docs/mcp.md)

Read the [product and business specification](docs/product-spec.md) for Market Page, Exit Ladder, and Exit Watch.

## Run locally

Requires Node.js 24 or later and outbound HTTPS access.

```sh
npm ci
cp .env.example .env
npm run build
npm start
```

`npm run build` compiles the web interface into `dist/`. Skip it and the server falls back to the older static pages in `public/`.

Open `http://localhost:3000`. Without Supabase variables the app runs open: no sign-in, and the settings and API key routes answer `503`. The default JUP scenario uses live public GeckoTerminal data without an API key. For the hackathon's Analyst plan, set `COINGECKO_PRO_API_KEY` in `.env`. A CoinGecko Demo key can be set as `COINGECKO_DEMO_API_KEY` instead. Set `JUPITER_API_KEY` if your environment needs authenticated quote access. In a network with an HTTPS proxy, run `NODE_USE_ENV_PROXY=1 npm start`.

Run `npm test` to verify P10, gap handling, outage decisions, accounts and API keys, and MCP tool access.

## Pages

| URL | Access | What it is |
| --- | --- | --- |
| `/` | open | Landing page: what the product answers, a live $5,000 sample plan for JUP, WIF and JitoSOL, and the list of tools. |
| `/login` | open | Sign in with a Solana wallet, then return to the page you asked for. |
| `/bots`, `/live-proof` | open | Integration guide and the Live Proof record. |
| `/app` | account | Markets: pick a token and a size. |
| `/app/markets/<mint>` | account | **Overview** for one market: verdict, Exit Score, blockers. |
| `/app/markets/<mint>/<tool>` | account | One tool per page: `capacity`, `timing`, `impact`, `flow`, `execute`, `replay`, `watch`. The tools share one data load, so switching does not refetch. |
| `/app/wallet` | account | Wallet report: the hidden cost of past exits. |
| `/app/settings` | account | Plan defaults, API keys, account. |

Old links keep working: `/markets/<mint>` and `/wallet` answer `302` to their `/app` address. When accounts are enabled, every `/api/*` route except `/api/auth/config`, `/api/sample` and `/api/live-proof` needs `Authorization: Bearer` with a session token or an API key (`ew_live_…`, created in Settings) and answers `401` without one. The page files hold no data, so the pages redirect to `/login` in the browser while the data is refused by the server.

## Source layout

| Path | Purpose |
| --- | --- |
| [`server.js`](server.js) | Serves the web app and exposes the market and quote endpoints. |
| [`lib/accounts.js`](lib/accounts.js) and [`lib/account-http.js`](lib/account-http.js) | Store per-account plan defaults and API keys (hashed), and resolve a bearer credential to an account. |
| [`lib/data.js`](lib/data.js) | Fetches CoinGecko and Jupiter data, selects direct Solana pools, and caches upstream failures. |
| [`lib/history-store.js`](lib/history-store.js) | The market history database: prices, pool lists, hourly candles, trades, token snapshots, Jupiter quotes and exit plans. |
| [`lib/history-data.js`](lib/history-data.js) and [`lib/loaders.js`](lib/loaders.js) | Answer every market, trade and token request from the store, fetching only what is missing or stale. |
| [`lib/history-collector.js`](lib/history-collector.js) | Refreshes the tracked tokens every 15 minutes so their history has no gaps. |
| [`lib/insights.js`](lib/insights.js) | Builds exit insights from pool trade feeds, token info and pool concentration, and the Analyst-plan discovery list. |
| [`lib/rate-limit.js`](lib/rate-limit.js) | Per-address token bucket for the API and watch routes. |
| [`public/model.js`](public/model.js) | Calculates rolling capacity, P10, and the largest-pool outage scenario. |
| [`public/decision.js`](public/decision.js) | Applies the same exit decision policy in the web app and MCP tools. |
| [`public/sizing.js`](public/sizing.js) | Replays exits hour by hour and sizes positions under a loss budget. |
| [`mcp.js`](mcp.js) and [`lib/mcp.js`](lib/mcp.js) | Expose market discovery, exit assessment, and Jupiter quotes to MCP clients. |
| [`public/`](public/) | Contains the position controls, risk view, chart, and analysis export. |
| [`test/model.test.js`](test/model.test.js) | Tests the model with known inputs, missing data, and pool outages. |
| [`docs/`](docs/) | Contains screenshots, the demo script, and the [submission checklist](docs/submission.md). |

## Walkthrough

1. Open the JUP scenario. Set the position to **$5,000** and participation to **5%**.
2. Read the P10 budget and the fit status for the 1h, 6h, 24h and 72h windows. Click a window to inspect the rolling chart.
3. Enable **Largest pool offline** and compare the new budget with the baseline. The pool list identifies the removed Solana pool and shows its observed volume share.
4. Click **Get Jupiter quote** for a separate immediate quote. Jupiter can route through pools or RFQ liquidity outside the historical model.
5. Download the JSON report to inspect the input candles, included pool accounts, scenario settings and calculated windows.
6. Select a horizon to see the **Exit decision** with the outage-adjusted P10 budget and the first tested window that fits both scenarios.
7. In **Exit Risk Replay**, set a deadline, a dollar loss budget, and costs in basis points. Compare the baseline and outage limits, inspect the hourly replay, then apply the outage limit to the position planner.
8. Copy the Market Page URL for any supported mint; each tool has its own address under it. Open **Exit Ladder** to get quotes near your position size and compare them with historical capacity.
9. Start an **Exit Watch** with your deadline and quote tolerance. The background check records changes in capacity or quote quality. When accounts are enabled you are already signed in, so the same watch history shows on another device. In a local browser-only setup, return in the same browser. You can issue a new read-only MCP key from the watch.

Numbers change with source data. The screenshots below capture one observed session on Dec 3, 2026 UTC.

| Baseline | Largest pool offline |
| --- | --- |
| ![JUP with a six-hour fit in the historical baseline](docs/baseline.png) | ![JUP with a 24-hour fit after disabling the largest pool](docs/outage.png) |

<details>
<summary>Jupiter quote and narrow-screen layout</summary>

| Immediate route | Mobile layout |
| --- | --- |
| ![Live read-only Jupiter output estimate](docs/instant-route.png) | ![Position and historical model on a 390px screen](docs/mobile.png) |

</details>

## Use with an agent

Exit Window exposes read-only tools for Solana market discovery, historical capacity, risk sizing and live quote comparisons. A scoped Watch key opens a separate Streamable HTTP connection that can read that plan's decisions and recent alerts. [MCP setup and tool reference](docs/mcp.md)

## How CoinGecko API is used

- [Top Pools by Token Address](https://docs.coingecko.com/reference/top-pools-contract-address) supplies the first page of discoverable pools, exact token mints, reported TVL and 24-hour volume. Exit Window chooses up to four distinct direct token / canonical USDC pools, ranked by 24-hour volume.
- [Pool OHLCV by Pool Address](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) provides the hourly USD swap volumes and observed token closing prices used for exit capacity and risk replay. The lookback covers 672 completed hourly periods ending at the latest observed closed candle.
- [Token Data by Address](https://docs.coingecko.com/reference/token-data-contract-address) provides the USD mark and token decimals used to size the optional Jupiter route quote.
- [Trades by Pool Address](https://docs.coingecko.com/reference/pool-trades-contract-address) supplies the most recent swaps for each tracked pool. Exit insights classify each swap by its SPL mints, drop trades flagged `is_anomalous`, and sum buy and sell USD volume only inside the window that every tracked feed proves complete. The feed returns the latest trades, so the covered window is reported as `windowStart` and `windowEnd` and is often minutes rather than a day on the public API. The five largest recent sells are listed with transaction, pool and DEX. Live Proof uses the same endpoint to sample real purchases.
- [Token Info by Token Address](https://docs.coingecko.com/reference/token-info-contract-address) provides the GeckoTerminal trust score, holder count, top-10 holder share, and the mint and freeze authority status that drive the exit blockers.
- [Top Token Holders by Token Address](https://docs.coingecko.com/reference/top-token-holders-token-address) (Analyst plan) is the fallback for the top-10 holder share when token info has no distribution. Without an Analyst key the field stays `null` with a stated reason.
- [Megafilter for Pools](https://docs.coingecko.com/reference/pools-megafilter) (Analyst plan) backs `GET /api/discover`: Solana pools with at least $50,000 of reserve, grouped by base token, keeping tokens whose largest pool carries more than 70% of 24-hour volume. Results are cached for 15 minutes. Without an Analyst key the route answers 403.
- [Past 24 Hour Trades by Pool Address](https://docs.coingecko.com/reference/pool-trades-range-contract-address) (Analyst plan, `trades/range`) replaces the public feed for `flow24h` when the key is set. Exit Window reads up to 8 pages × 300 trades per tracked pool for the last 24 hours, sums buy and sell USD per UTC hour (`buckets`), lists the five largest sells with the selling wallet, and states the covered window honestly in `coverage` (`complete: false` plus a note such as "Fetched the last 4,680 trades, covering 00:05–01:50 UTC" when a busy pool has more trades than the page cap). The same rows feed the minute-level impact regression in `docs/methodology.md`.
- [Top Traders by Token Address](https://docs.coingecko.com/reference/top-traders-token-address) (Analyst plan) supplies `topTraders`: all-time realized PnL, buy and sell counts and USD per wallet. Exit Window labels the scope `all-time`, derives `sellDominance` (top-1 and top-3 share of the listed sell volume) and flags `botLike` wallets by trade count and buy/sell symmetry.
- [Token Holders Chart](https://docs.coingecko.com/reference/token-holders-chart-token-address) (Analyst plan, `holders_chart?days=7`) supplies `holdersTrend`: start and current holder counts, the 7-day change and direction, and at most 50 evenly sampled points.
- [Trades by Wallet Address](https://docs.coingecko.com/reference/wallet-trades-address) (Analyst plan) backs `GET /api/execution-report`: the wallet's latest 200 swaps, optionally filtered by `token_address`, from which sells are scored.
- [Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) at minute resolution (`ohlcv/minute?token=<mint>`) supplies the reference price for each scored sell: the close of the minute candle, in the pool where the sell filled. Candles are cached per pool and 1,000-minute chunk; a report reads at most 40 chunks.
- [Multiple Tokens Data](https://docs.coingecko.com/reference/tokens-data-contract-addresses) (`tokens/multi`) resolves symbols for the tokens in a wallet report, 30 mints per request, cached per mint.
- Derived models, not passthrough: the impact coefficient (minute regression of |return| on net sell USD), the UTC timing profile, the stampede detector and the 0–100 Exit Score are computed from those endpoints with fixed, documented formulas. See `docs/methodology.md`.
- Provider credentials stay on the server. Market data is written to the history store first and every page, API route, MCP tool, watch check and Live Proof scan reads it from there: prices and pool lists are refreshed after ten minutes, hourly candles when the hour turns, trades after ten minutes (only the new ones are fetched), token info and holders after an hour. A fresh market page costs 6 requests (token, pool list, 4 hourly candle series) plus 5 for insights (4 trade feeds, token info) on the public API; with the Analyst key insights cost up to 32 trade-range pages plus top traders and the holder chart, and `/api/exit-plan` adds two Jupiter quotes. Upstream failures, including 429, are cached for 45 seconds, or for the upstream `Retry-After` up to five minutes, so a failing provider is not retried on every page load. If a refresh is rate limited or the provider is down, the app shows the stored market, dated and marked as a snapshot, for up to 48 hours; on a snapshot the exit plan and the Blink answer `503` and a watch check reports capacity as unknown, so no verdict, plan alert or sell is based on old data.

On-chain data by CoinGecko API or its public GeckoTerminal API, as identified in the app. [Attribution guide](https://brand.coingecko.com/resources/attribution-guide)

## How Solana is used

The analysis uses actual swaps indexed by Solana mainnet pool account and checks each side by its SPL mint. Every pool links to its on-chain market record. The optional [Jupiter Swap V2 quote](https://developers.jup.ag/docs/swap/order-and-execute) uses those SPL mint addresses and the integer input amount. It requests an estimate without a connected taker wallet.

- **Wallet execution report.** `GET /api/execution-report?wallet=<address>&mint=<optional>&days=30` (MCP `wallet_execution_report`) reads the wallet's sells on Solana, prices each against the close of the same minute in the pool it filled in, and totals the hidden cost (`slippagePct = (ref − fill) / ref × 100`, `hiddenCostUsd = max(0, slippage × fillUsd)`). For tokens with three or more sells it quotes an Exit Window ladder of four slices at today's Jupiter prices for comparison. Coverage states how many trades were read and scored.
- **Blink.** `GET /actions.json` and `GET /actions/exit?mint=&usd=` publish a Solana Action that sells one Exit Window slice for USDC. The slice defaults to the 1-hour largest-pool-outage P10 and is capped at four times that slice and $50,000. `POST /actions/exit` with `{ "account": "<pubkey>" }` converts the USD amount to token base units with the token's decimals and current mark, asks Jupiter for an order with `taker=<account>`, and returns the unsigned `transaction` for the wallet to sign. Exit Window never holds keys or submits transactions, and refuses markets that carry a `block` warning. Responses carry the Solana Actions CORS and `X-Action-Version` / `X-Blockchain-Ids` headers.
- **Exit plan for bots.** `POST /api/exit-plan` (`GET` with `mint`, `size`, `maxLossPct`; MCP `plan_exit`) composes the capacity decision, the slice ladder with Jupiter quotes, the insights above, the impact coefficient, the UTC timing profile, the stampede level and the Exit Score into one response with `verdict`, `confidence`, `blockers` and Blink links. Exit Watch webhooks (`webhookUrl` on `POST /api/watches`, signed-in owners only) post HMAC-SHA256-signed JSON when the verdict, Exit Score band or stampede level changes or the P10 falls more than 25%, with three attempts (0 s, 30 s, 5 min). Contract: `docs/api-contract-v2.md`.

## Method

For each rolling window, sum hourly USD swap volume across the included pools and multiply the total by the chosen participation rate. For each tested horizon, P10 is the nearest-rank 10th percentile of complete rolling windows. Fit is the observed fraction of complete windows whose capacity met or exceeded the entered position. The app shows a P10 only when at least 30 windows and 80% coverage are available.

Explicit zero-volume candles and whole hours before known pool creation enter as zero. Unknown hours propagate through the rolling window. Pools with unavailable history are excluded and identified in the UI. The outage removes the pool with the largest contribution over hours observed by all tracked pools. The baseline and outage use the same observation windows to compare capacity. Pool membership is selected from the present-day pool list. Observed fit frequencies describe a historical sample of overlapping windows.

Recorded volume includes both trade directions and supplies a scheduling budget. Sell-side depth, fees, price movement and market impact can reduce actual proceeds. The Jupiter estimate shows a separate immediate route with its own quote time and distinct liquidity universe.

### Exit insights

`GET /api/insights?mint=` and the `insights` field of `GET /api/market` add the risk context that volume alone cannot show. Every group is independent: a failed source leaves its group `null` with a plain-language entry in `reasons` and never delays or breaks the market response.

- **Recent flow.** Buy and sell USD volume from the tracked pools' trade feeds, classified by SPL mint, excluding anomalous trades. The window starts at the newest "oldest trade" across the feeds and is capped at 24 hours, so the numbers describe only the period every pool proves complete. `sellShare` is sell volume divided by total volume in that window.
- **Sell-side participation hint.** The P10 budget counts both directions. The hint converts the chosen participation rate into its share of sell-side flow: each 1% of two-way volume equals `1 / sellShare` percent of observed sells. It explains the headline rather than changing the P10 formula.
- **Token card.** GeckoTerminal trust score, holder count, top-10 holder share, and whether the mint and freeze authorities are still active.
- **Concentration.** Each tracked pool's share of 28-day volume over commonly observed hours, the largest share, and the Herfindahl index of those shares.
- **Top traders, holder trend, impact and stampede** (Analyst key). All-time top traders with `sellDominance` and `botLike`, the 7-day holder trend, the realized impact coefficient and the stampede level, as specified in `docs/api-contract-v2.md` and derived in `docs/methodology.md`. Without the key these groups are `null` with a reason naming the Analyst key.

Warnings are rule-based and each one states its consequence for an exit.

| Code | Severity | Rule |
| --- | --- | --- |
| `mint_authority_active` | block | Token info reports an active mint authority. |
| `freeze_authority_active` | block | Token info reports an active freeze authority. |
| `honeypot_flagged` | block | Token info reports `is_honeypot: true`. |
| `sell_share_high` | warn | Sells exceed 60% of observed volume in the covered window. |
| `top10_holders_high` | warn | The top 10 holders control more than 50% of supply. |
| `single_pool_dominant` | warn | The largest tracked pool carried more than 70% of 28-day volume. |
| `SELL_DOMINANCE_HIGH` | warn | One wallet made more than 40% of the sells among the token's all-time top traders. |
| `HOLDERS_FALLING` | warn | Holders fell 5% or more over 7 days. |
| `FLOW_COVERAGE_PARTIAL` | info | The 24-hour trade window is not fully covered; `flow24h.coverage.note` states the real window. |
| `flow_window_short` | info | The public trade feed covers less than 24 hours. |
| `feed_partial` | info | Some tracked pool feeds were unavailable. |
| `feed_unavailable` | info | No trade feed or no market data was available. |

### Exit Risk Replay

For every complete rolling window, value the starting position at the previous completed hourly close. Each hour fills up to the participation share of reported USD volume, converted into tokens at the observed close. The reference mark is the volume-weighted median of available closing prices from tracked pools that recorded trades that hour. The outage removes the largest pool's volume for the whole window and uses the same price marks.

For each modeled sale, adverse cost equals tokens sold multiplied by the sum of the adverse change from the opening mark and the assumed fee and price-impact charge. Favorable price moves leave prior adverse cost intact. The policy fills the position as early as observed volume allows. A window's maximum size meets both the deadline and the specified loss budget. The app reports the 10th percentile of those sizes and shows the corresponding outage replay. The JSON export includes mark sources and the hourly trace.

Missing prices or volumes exclude the affected windows. A result needs at least 30 samples, 80% coverage, usable history for all selected pools, and a fresh capture. The limits describe historical scenarios conditional on the selected assumptions. The pool list reflects current discovery and the hourly replay approximates executions using recorded price marks.

## Deployment

Use a Node.js 24 web service with `npm ci` as the install command and `npm start` as the start command. The server honors `PORT` and binds to `0.0.0.0`. Configure CoinGecko and Jupiter credentials as server secrets. To expose MCP remotely, serve `/mcp` over HTTPS and configure `MCP_BEARER_TOKEN` in the service.

Exit Watch uses SQLite and a background worker inside the Node service. Set `WATCH_DB_PATH` on a persistent volume to retain plans and history across deployments. The market history store, `market-history.sqlite`, is kept in the same directory. Set `HISTORY_COLLECT=1` to run the collector: every 15 minutes it refreshes up to 12 tokens (the built-in markets, then watched tokens, then tokens requested with an account in the last 7 days), records Jupiter quotes at $1,000, $10,000 and $100,000 and a standard exit plan, and stops for the day once it has counted 11,000 CoinGecko calls. The collector also prunes: trades and hourly snapshots are kept for 90 days, everything else for good; a token as busy as JUP adds about 19 MB a day. `GET /api/history?mint=` reports what is stored for a token. A key issued by a watch can authenticate its scoped `/mcp` connection over HTTPS. Use the global MCP bearer for the general tools.

### Abuse limits

- `/api/*` and `/watch*` are rate limited per client address with a token bucket of 30 requests that refills at 30 per minute. Excess requests get `429` with a `Retry-After` header. The client address is the first entry of `x-forwarded-for`, which Caddy sets to the connecting peer; behind any other proxy, make sure it overwrites that header rather than trusting the client's value.
- `/api/quote` and `/api/ladder` round the requested size to three significant figures before quoting, so one position is one cache key. The response reports the quoted size.
- A malformed request target answers `400`; unexpected failures answer `500`; neither ends the process, and unhandled promise rejections are logged instead of exiting.
- Watches are limited to 5 active per owner, 10 per client address and 50 per server. A watch stops automatically after 7 days without activity; opening its Market Page or issuing a new key counts as activity. Stopped watches keep their history but their MCP key is revoked.

Set `POOL_PROOF_ENABLED=1` to run Live Proof at `/live-proof`. It samples public purchases from the built-in markets' tracked token/USDC pools and checks each sampled amount for 24 hours. The worker stores three days of observations in `pool-proof.sqlite` beside the watch database. The page lists the latest 120 checks.

### Accounts

Setting the Supabase variables turns sign-in on for the whole app: the pages under `/app` and the data API then need an account, while the landing page, `/bots`, `/live-proof`, `/api/sample` and the Blink stay open. Leave the variables unset to run open.

To enable Sign in with Solana, enable the Web3 Wallet provider in Supabase Auth. The wallet signs a message for the sign-in page, and Supabase accepts it only when both `https://example.com/login` and `https://example.com/` pass its redirect check: set the project's Site URL to the deployed host, or add `https://example.com/**` to the Redirect URLs. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SITE_URL` in the Node service. [Supabase Web3 setup](https://supabase.com/docs/guides/auth/auth-web3)

Existing browser watches can be imported after sign-in on the same hostname. Watch data, scoped MCP keys, plan defaults and API key hashes are stored in SQLite (`WATCH_DB_PATH`). An account holds up to five active API keys; a key is shown once, reads and plans on the REST API and `/mcp`, and cannot create keys or change settings.
