# Exit Window

Exit Window helps Solana spot traders and treasury operators set an exit horizon before sizing a long-tail position. Enter a USD position value and a share of historical volume you expect to participate in. The planner shows the shortest tested window that fits at the 10th percentile of historical capacity. Switch off the largest pool to see how concentration changes the result.

Built from scratch for the [CoinGecko × Superteam Long Tail Trading & Financial Markets track](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/).

Read the [product and business specification](docs/product-spec.md) for Market Page, Exit Ladder, and Exit Watch.

## Run locally

Requires Node.js 24 or later and outbound HTTPS access.

```sh
npm ci
cp .env.example .env
npm start
```

Open `http://localhost:3000`. The default JUP scenario uses live public GeckoTerminal data without an API key. For the hackathon's Analyst plan, set `COINGECKO_PRO_API_KEY` in `.env`. A CoinGecko Demo key can be set as `COINGECKO_DEMO_API_KEY` instead. Set `JUPITER_API_KEY` if your environment needs authenticated quote access. In a network with an HTTPS proxy, run `NODE_USE_ENV_PROXY=1 npm start`.

Run `npm test` to verify P10, gap handling, outage decisions, and MCP tool access.

## Source layout

| Path | Purpose |
| --- | --- |
| [`server.js`](server.js) | Serves the web app and exposes the market and quote endpoints. |
| [`lib/data.js`](lib/data.js) | Fetches CoinGecko and Jupiter data, selects direct Solana pools, and caches market snapshots. |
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
8. Copy the public Market Page URL for any supported mint. Open **Exit Ladder** to get quotes near your position size and compare them with historical capacity.
9. Start an **Exit Watch** with your deadline and quote tolerance. The background check records changes in capacity or quote quality. Sign in with a Solana wallet to see the same watch history on another device when accounts are enabled. In a local browser-only setup, return in the same browser. You can issue a new read-only MCP key from the watch.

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
- Provider credentials stay on the server. Token marks and markets are cached for ten minutes. If a refresh fails, the app can display an explicitly dated, previously verified market snapshot for up to 48 hours.

On-chain data by CoinGecko API or its public GeckoTerminal API, as identified in the app. [Attribution guide](https://brand.coingecko.com/resources/attribution-guide)

## How Solana is used

The analysis uses actual swaps indexed by Solana mainnet pool account and checks each side by its SPL mint. Every pool links to its on-chain market record. The optional [Jupiter Swap V2 quote](https://developers.jup.ag/docs/swap/order-and-execute) uses those SPL mint addresses and the integer input amount. It requests an estimate without a connected taker wallet.

## Method

For each rolling window, sum hourly USD swap volume across the included pools and multiply the total by the chosen participation rate. For each tested horizon, P10 is the nearest-rank 10th percentile of complete rolling windows. Fit is the observed fraction of complete windows whose capacity met or exceeded the entered position. The app shows a P10 only when at least 30 windows and 80% coverage are available.

Explicit zero-volume candles and whole hours before known pool creation enter as zero. Unknown hours propagate through the rolling window. Pools with unavailable history are excluded and identified in the UI. The outage removes the pool with the largest contribution over hours observed by all tracked pools. The baseline and outage use the same observation windows to compare capacity. Pool membership is selected from the present-day pool list. Observed fit frequencies describe a historical sample of overlapping windows.

Recorded volume includes both trade directions and supplies a scheduling budget. Sell-side depth, fees, price movement and market impact can reduce actual proceeds. The Jupiter estimate shows a separate immediate route with its own quote time and distinct liquidity universe.

### Exit Risk Replay

For every complete rolling window, value the starting position at the previous completed hourly close. Each hour fills up to the participation share of reported USD volume, converted into tokens at the observed close. The reference mark is the volume-weighted median of available closing prices from tracked pools that recorded trades that hour. The outage removes the largest pool's volume for the whole window and uses the same price marks.

For each modeled sale, adverse cost equals tokens sold multiplied by the sum of the adverse change from the opening mark and the assumed fee and price-impact charge. Favorable price moves leave prior adverse cost intact. The policy fills the position as early as observed volume allows. A window's maximum size meets both the deadline and the specified loss budget. The app reports the 10th percentile of those sizes and shows the corresponding outage replay. The JSON export includes mark sources and the hourly trace.

Missing prices or volumes exclude the affected windows. A result needs at least 30 samples, 80% coverage, usable history for all selected pools, and a fresh capture. The limits describe historical scenarios conditional on the selected assumptions. The pool list reflects current discovery and the hourly replay approximates executions using recorded price marks.

## Deployment

Use a Node.js 24 web service with `npm ci` as the install command and `npm start` as the start command. The server honors `PORT` and binds to `0.0.0.0`. Configure CoinGecko and Jupiter credentials as server secrets. The optional `MARKET_CACHE_DIR` points to a writable directory for recent market snapshots. To expose MCP remotely, serve `/mcp` over HTTPS and configure `MCP_BEARER_TOKEN` in the service.

Exit Watch uses SQLite and a background worker inside the Node service. Set `WATCH_DB_PATH` on a persistent volume to retain plans and history across deployments. A key issued by a watch can authenticate its scoped `/mcp` connection over HTTPS. Use the global MCP bearer for the general tools.

Set `POOL_PROOF_ENABLED=1` to run Live Proof at `/live-proof`. It samples public purchases from the built-in markets' tracked token/USDC pools and checks each sampled amount for 24 hours. The worker stores three days of observations in `pool-proof.sqlite` beside the watch database. The page lists the latest 120 checks.

### Exit Watch accounts

To enable Sign in with Solana, enable the Web3 Wallet provider in Supabase Auth and allow the deployed Market Page URLs (for example, `https://example.com/markets/**`). Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SITE_URL` in the Node service. [Supabase Web3 setup](https://supabase.com/docs/guides/auth/auth-web3)

Existing browser watches can be imported after sign-in on the same hostname. Watch data and scoped MCP keys are stored in SQLite.
