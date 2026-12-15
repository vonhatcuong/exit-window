# Exit Window

[![CI](https://github.com/vonhatcuong/exit-window/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/vonhatcuong/exit-window/actions/workflows/ci-cd.yml)

**Know your exit before you enter.** Exit Window tells Solana traders and trading bots how much of a long-tail token they can sell, how fast, and what changes when the largest pool disappears. It turns CoinGecko on-chain pool data and Jupiter quotes into one verdict that you can read in a browser, call over REST, query from an MCP client, or sign as a Solana Blink.

- **Live app:** [exit-window.54-255-185-127.sslip.io](https://exit-window.54-255-185-127.sslip.io). The landing page, `/bots`, `/live-proof`, `/kols`, `/radar` and the Blink are open; `/app` asks you to sign in with a Solana wallet. Judges can reach every public page and the public API routes below without an account.
- **For agents:** [MCP setup and tool reference](docs/mcp.md)
- **Built for** the [CoinGecko × Superteam Long Tail Trading & Financial Markets track](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/).

## Screenshots

| Live Proof: real purchases re-checked against Jupiter | KOL exit leaderboard |
| --- | --- |
| ![Live Proof page with forecast accuracy and per-token checks](docs/screenshots/live-proof.png) | ![KOL leaderboard with hidden slippage per public wallet](docs/screenshots/kols.png) |

<details>
<summary>Capacity planner, Jupiter quote and narrow-screen layout</summary>

| Baseline | Largest pool offline |
| --- | --- |
| ![JUP with a six-hour fit in the historical baseline](docs/baseline.png) | ![JUP with a 24-hour fit after disabling the largest pool](docs/outage.png) |

| Immediate route | Mobile layout |
| --- | --- |
| ![Live read-only Jupiter output estimate](docs/instant-route.png) | ![Position and historical model on a 390px screen](docs/mobile.png) |

</details>

Numbers change with source data. The Live Proof and KOL screenshots were captured from the live app on Dec 15, 2026 UTC; the capacity-planner images are from an earlier build on Dec 3. A guided tour of the same scenario is in the [walkthrough](docs/walkthrough.md).

## Features

- **Capacity planner.** Enter a position size and the share of historical volume you expect to take. The planner shows the shortest tested window (1h, 6h, 24h, 72h) that fits at the 10th percentile of 28 days of hourly volume, and the same answer with the largest pool switched off.
- **Seven tools per market.** `capacity`, `timing`, `impact`, `flow`, `execute`, `replay` and `watch`, each on its own page and sharing one data load.
- **Exit plan for bots.** `GET`/`POST /api/exit-plan` returns a `verdict`, `confidence`, `blockers`, a slice ladder with live Jupiter quotes, an Exit Score (0–100) and Blink links.
- **Exit Watch.** Saves a plan, rechecks it in the background, records changes in capacity or quote quality, and can post signed webhooks.
- **Blink.** `/actions/exit` publishes a Solana Action that sells one Exit Window slice for USDC. Exit Window never holds keys or submits transactions.
- **MCP server.** Read-only tools for market discovery, exit assessment, quotes and saved watches, over stdio or Streamable HTTP.
- **Live Proof.** Samples real public purchases from the built-in markets and checks each sampled amount against the model for 24 hours.
- **Wallet execution report.** Scores a wallet's past sells against the pool price at the same minute to estimate the hidden cost of exiting.
- **KOL leaderboard and Whale Radar.** Slippage paid by public KOL wallets, large realized exits and holders with heavy bags.
- **Market history.** Everything the server fetches or computes is stored in SQLite first and every surface reads from there, so history accumulates for later analysis.

## How it works

```
CoinGecko on-chain API ─┐
Jupiter quotes ─────────┼─▶ history store (SQLite) ─▶ models ─▶ web app · REST API · MCP · Blink · Exit Watch
Helius (optional) ──────┘
```

Every request is answered store-first: a fresh stored copy is read, a stale one is refetched, written and read back. If the provider is rate limited or down, the app shows the stored market, dated and marked as a snapshot, for up to 48 hours. On a snapshot the exit plan and the Blink answer `503`, so no verdict or sell is based on old data. The formulas are in [docs/capacity-model.md](docs/capacity-model.md) and [docs/methodology.md](docs/methodology.md).

## How CoinGecko API is used

Every market figure comes from the [CoinGecko on-chain API](https://docs.coingecko.com/reference/introduction) (Pro key with Analyst endpoints, kept on the server). Nothing is a passthrough: the endpoints feed the capacity, impact, timing and risk models.

| Need | CoinGecko endpoints | Used for |
| --- | --- | --- |
| Pools and marks | Top Pools by Token, Token Data, Multiple Tokens Data | Which pools to track, TVL and 24h volume, USD mark and decimals |
| 28-day liquidity baseline | Pool OHLCV (hourly) | P10 exit capacity per hour, the outage stress test, the UTC timing profile |
| Reference price | Pool OHLCV (minute) | Price at the same minute as each sell in the wallet execution report |
| Flow and large sells | Trades by Pool, Past 24 Hour Trades | 24h buy/sell flow, the five largest sells, the impact regression, stampede detection |
| Token risk | Token Info, Top Token Holders, Token Holders Chart | Trust score, top-10 concentration, mint and freeze authority, 7-day holder trend |
| Who is selling | Top Traders, Trades by Wallet, Megafilter | Top-trader sell dominance, wallet reports, `/api/discover` |

Responses are written to a SQLite history store before any page reads them, so a repeat view costs no extra CoinGecko calls and history accumulates for later analysis. The full endpoint list with parameters is in [docs/data-sources.md](docs/data-sources.md). The footer credits CoinGecko with a link and every API response carries an `attribution` field.

## How Solana is used

- **Swaps and pools on Solana mainnet.** Analysis runs on real swaps indexed by pool account, with each side checked by its SPL mint.
- **Jupiter Swap V2 quotes.** The slice ladder uses live Jupiter routes, and every Live Proof check re-quotes a sell-back of a real purchase, all without a taker wallet.
- **Solana Actions (Blink).** `/actions/exit` builds an unsigned swap for one Exit Window slice; the user signs it in their own wallet. Exit Window never holds keys or submits transactions.
- **Wallet execution report.** Scores a wallet's real past sells against the pool price at the same minute.
- **Sign in with Solana.** Account features (saved plans, watches, API keys) use a wallet signature through Supabase.

Details and request shapes are in [docs/data-sources.md](docs/data-sources.md#how-solana-is-used).

## Built during the hackathon

The repository starts on Dec 3, 2026 (first commit `5c925c1`) and every commit is dated on or after that day, so all of the work was done inside the hackathon window. The suite has 176 tests and CI runs the build and the tests on every push.

## Run locally

Requires Node.js 24 or later and outbound HTTPS access.

```sh
npm ci
cp .env.example .env
npm run build
npm start
```

Open `http://localhost:3000`. `npm run build` compiles the React app into `dist/`; without it the server falls back to the static pages in `public/`. For frontend work, run `npm run dev:ui` next to `npm start`.

Without Supabase variables the app runs open: no sign-in, and the settings and API key routes answer `503`. Without a CoinGecko key it uses the public GeckoTerminal API (about 30 requests per minute). Behind an HTTPS proxy, start with `NODE_USE_ENV_PROXY=1 npm start`.

## Configuration

All variables are optional. Copy [`.env.example`](.env.example) to `.env`; it documents each one.

| Variable | Purpose |
| --- | --- |
| `COINGECKO_PRO_API_KEY` | CoinGecko Analyst plan key. Enables the 24-hour trade window, top traders, holder chart, discovery, impact model and wallet report. |
| `COINGECKO_DEMO_API_KEY` | CoinGecko Demo key, used instead of the public API. |
| `JUPITER_API_KEY` | Jupiter key for quotes and Blink orders. The public endpoint works without it. |
| `HELIUS_API_KEY`, `SOLANA_RPC_URL` | Helius RPC for live big sells, holder exit suggestions and wallet holdings. |
| `HELIUS_WEBHOOK_SECRET` | Shared bearer secret checked on `POST /api/webhooks/helius`. |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SITE_URL` | Turn on Sign in with Solana and gate `/app` and the data API. |
| `MCP_BEARER_TOKEN` | Enables remote MCP at `/mcp` over HTTPS. |
| `WATCH_DB_PATH` | SQLite file for watches, accounts and API keys. The history, KOL and Whale Radar databases are created in the same directory. |
| `HISTORY_COLLECT=1` | Run the history collector (every 15 minutes, up to 12 tokens). |
| `POOL_PROOF_ENABLED=1` | Run Live Proof sampling. Also starts the KOL tracker unless `KOL_TRACKER_ENABLED=0`. |
| `KOL_TRACKER_ENABLED`, `KOL_DB_PATH`, `WHALE_RADAR_DB_PATH` | Force the KOL tracker on or off and override the two database paths. |
| `PUBLIC_BASE_URL` | Public origin for action links and the Blink icon when the request host is not the public one. |
| `PORT` | Listening port, `3000` by default. |

Never commit `.env`. Provider keys stay on the server.

## Pages and API

| Page | Access | What it is |
| --- | --- | --- |
| `/` | open | Landing page with a live $5,000 sample plan. |
| `/login` | open | Sign in with a Solana wallet. |
| `/bots`, `/live-proof`, `/kols`, `/radar` | open | Integration guide, evidence board, KOL leaderboard, Whale Radar. |
| `/app` | account | Markets: pick a token and a size. |
| `/app/markets/<mint>[/<tool>]` | account | Overview and the seven tools of one market. |
| `/app/wallet`, `/app/settings` | account | Wallet report; plan defaults, API keys, account. |

| Endpoint | Access | Purpose |
| --- | --- | --- |
| `GET /api/market`, `/api/insights`, `/api/ladder`, `/api/quote`, `/api/history` | account | Market data, exit insights, quote ladder, single quote, stored history. |
| `GET`/`POST /api/exit-plan` | account | The verdict, ladder, Exit Score and Blink links. |
| `/api/watches`, `/api/settings`, `/api/keys` | account | Exit Watch, plan defaults, API keys. |
| `GET /api/sample`, `/api/discover`, `/api/search`, `/api/trending` | open | Landing sample, discovery, token search, trending feed. |
| `GET /api/execution-report`, `/api/wallet/holdings` | open | Wallet execution report and holdings. |
| `GET /api/live-proof`, `/api/kol-tracker`, `/api/whale-radar` | open | Live Proof, KOL leaderboard, Whale Radar. |
| `GET /actions.json`, `GET`/`POST /actions/exit` | open | Solana Blink. |
| `/mcp` | bearer | MCP over Streamable HTTP. |

When accounts are enabled, account routes need `Authorization: Bearer` with a session token or an API key (`ew_live_…`, created in Settings) and answer `401` without one. Old links `/markets/<mint>` and `/wallet` answer `302` to their `/app` address. The response shapes are in [docs/api-contract-v2.md](docs/api-contract-v2.md).

## Use with an agent

Exit Window exposes read-only tools for Solana market discovery, historical capacity, risk sizing and live quote comparisons. A scoped Watch key opens a separate connection that reads one plan's decisions and recent alerts. See [docs/mcp.md](docs/mcp.md).

## Project structure

| Path | Purpose |
| --- | --- |
| [`server.js`](server.js) | HTTP server: pages, REST API, Blink, MCP endpoint and background workers. |
| [`mcp.js`](mcp.js), [`lib/mcp.js`](lib/mcp.js), [`lib/mcp-http.js`](lib/mcp-http.js) | MCP server over stdio and Streamable HTTP. |
| [`lib/data.js`](lib/data.js), [`lib/insights.js`](lib/insights.js), [`lib/ladder.js`](lib/ladder.js) | CoinGecko and Jupiter fetching, exit insights, quote ladder. |
| [`lib/history-store.js`](lib/history-store.js), [`lib/history-data.js`](lib/history-data.js), [`lib/loaders.js`](lib/loaders.js), [`lib/history-collector.js`](lib/history-collector.js) | The market history store, the store-first loaders and the collector. |
| [`lib/exit-plan.js`](lib/exit-plan.js), [`lib/exit-model.js`](lib/exit-model.js), [`lib/execution-report.js`](lib/execution-report.js) | Verdict, derived models and the wallet execution report. |
| [`public/model.js`](public/model.js), [`public/decision.js`](public/decision.js), [`public/sizing.js`](public/sizing.js) | Capacity model, decision policy and loss-budget sizing, shared by the browser and the server. |
| [`lib/accounts.js`](lib/accounts.js), [`lib/account-http.js`](lib/account-http.js), [`lib/watch-*.js`](lib/), [`lib/webhook.js`](lib/webhook.js), [`lib/rate-limit.js`](lib/rate-limit.js) | Accounts, API keys, Exit Watch, webhooks and rate limiting. |
| [`lib/actions.js`](lib/actions.js), [`lib/pool-proof.js`](lib/pool-proof.js), [`lib/helius.js`](lib/helius.js), [`lib/holdings.js`](lib/holdings.js), [`lib/whale-radar.js`](lib/whale-radar.js), [`lib/kol-tracker.js`](lib/kol-tracker.js) | Blink, Live Proof, Helius access, wallet holdings, Whale Radar and the KOL tracker. |
| [`src/`](src/) | React app (Vite, Tailwind): landing, `/app`, wallet, settings, KOLs, radar. |
| [`public/`](public/) | Static pages and shared browser modules; served when `dist/` is absent. |
| [`test/`](test/) | Test suite (`node --test`). |
| [`docs/`](docs/) | Documentation, screenshots and design notes. |
| [`Dockerfile`](Dockerfile), [`scripts/deploy.sh`](scripts/deploy.sh), [`.github/workflows/`](.github/workflows/) | Container image, deploy script and CI. |

## Documentation

- [Walkthrough](docs/walkthrough.md): a guided tour of the JUP scenario.
- [Capacity model and exit insights](docs/capacity-model.md): P10, outage scenario, warning rules, Exit Risk Replay.
- [Methodology](docs/methodology.md): impact coefficient, timing profile, stampede detector, Exit Score.
- [Data sources](docs/data-sources.md): every CoinGecko endpoint used, and how Solana and Jupiter are used.
- [Deployment and operations](docs/deployment.md): hosting, history collector, abuse limits, accounts, CI/CD.
- [MCP setup and tools](docs/mcp.md) and [API contract](docs/api-contract-v2.md).
- [Product and business specification](docs/product-spec.md) and the [submission draft](docs/submission.md).

## Testing

```sh
npm test
```

The suite covers the capacity model and P10, gap handling, outage decisions, the exit plan, accounts and API keys, the history store, Exit Watch and MCP tool access. GitHub Actions runs the build and the suite on every push and pull request.

## Data attribution

On-chain data by CoinGecko API or its public GeckoTerminal API, as identified in the app. [Attribution guide](https://brand.coingecko.com/resources/attribution-guide). Swap quotes come from [Jupiter](https://developers.jup.ag/docs/swap/order-and-execute).
