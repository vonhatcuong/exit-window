# Connect an agent to Exit Window

The MCP server uses the same Solana market data, P10 decision policy, exit risk replay, and quote ladder as the web app. The tools return structured JSON with source timestamps. A scoped connection can also read one saved Exit Watch.

## Local MCP over stdio

Run `npm ci` in the repository. From the repo directory, register the server in Codex using absolute paths to the script and optional environment file.

```sh
codex mcp add exit-window -- node "--env-file-if-exists=$PWD/.env" "$PWD/mcp.js"
```

A client that accepts standard MCP subprocess configuration can use this equivalent entry.

```json
{
  "mcpServers": {
    "exit-window": {
      "command": "node",
      "args": [
        "--env-file-if-exists=/absolute/path/to/exit-window/.env",
        "/absolute/path/to/exit-window/mcp.js"
      ]
    }
  }
}
```

If you run the client on a network that supplies an HTTPS proxy, add `--use-env-proxy` to the Node arguments and preserve your proxy environment.

## MCP over Streamable HTTP

Run `npm start` and point an MCP client to `http://127.0.0.1:3000/mcp` for local use. Remote clients send `Authorization: Bearer <credential>` over HTTPS. The credential is one of:

- an account API key (`ew_live_…`), created under **Settings → API keys** on a deployment with accounts enabled. It can be revoked there at any time.
- the server-wide `MCP_BEARER_TOKEN`, a server secret for deployments without accounts.
- a scoped Watch key (`ew_watch_…`), which opens the read-only connection described under [Read a saved Exit Watch](#read-a-saved-exit-watch).

These stay separate from the market data credentials. A reverse proxy or hosting portal may enforce its own access rules.

For Codex, store the key in a client environment variable such as `EXIT_WINDOW_KEY`.

```sh
codex mcp add exit-window-http --url https://your-app.example/mcp --bearer-token-env-var EXIT_WINDOW_KEY
```

## Tools

| Tool | Input | Output |
| --- | --- | --- |
| `list_exit_markets` | None | Preset markets and Solana mints. |
| `assess_exit_position` | `token`, `positionUsd`, `participationPct`, `horizonHours` | Decision and reason, P10 capacity with and without the largest pool, sample coverage, size shortfall, first tested window that passes both scenarios, and data provenance. |
| `size_exit_position` | `token`, `participationPct`, `horizonHours`, `lossBudgetUsd`, `costBps`, optional `positionUsd` | Baseline and outage position limits, size estimate using volume alone, observed pass rates for the proposed size, and a summary of the P10 outage replay. |
| `quote_exit_route` | `token`, `positionUsd` | Immediate Jupiter estimate in USDC, input units, route venues, and quote timestamp. |
| `quote_exit_ladder` | `token`, `positionUsd` | Jupiter estimates at a smaller reference size, the target size, and a larger sampled size. Each row includes the quote or its failure, timestamp, route, and price-per-token gap to the reference. |
| `plan_exit` | `token`, `positionUsd`, optional `maxLossPct` (0.5–20, default 3) | One call for a bot: `verdict` (`fits`, `tight`, `blocked`) with text, `capacity` (now, 24-hour P10 with and without the largest pool, the 1-hour P10 pair, loss budget), a Jupiter slice `ladder`, the full `insights` object, `impact` (realized coefficient, curve, capacity for the loss budget, gap to the quote), `timing` (capacity by UTC hour, best windows, worst hours, next best start), `stampede`, `exitScore` (0–100, band, per-factor contributions, Live Proof calibration), `blockers`, `confidence` and Blink / dial.to / watch links. |
| `wallet_execution_report` | `wallet`, optional `token`, optional `days` (1–90, default 30) | The wallet's sells on Solana priced against the same-minute pool close: per-trade slippage and hidden cost, totals with the worst fill, per-token groups, a four-slice ladder comparison at today's Jupiter quotes, and honest coverage. Needs the Analyst key on the server. |
| `token_exit_insights` | `token` | Recent buy and sell flow with the exact covered window, the five largest recent sells, token authorities and holder concentration, pool volume concentration, a sell-side participation hint, and rule-based warnings with `info`, `warn` or `block` severity. Groups that a source cannot supply are `null` with a reason. |

Start with `plan_exit`; the other tools break its parts out. Formulas and weights are in `docs/methodology.md`; the response shape is `docs/api-contract-v2.md`. Example:

```json
{
  "token": "JUP",
  "positionUsd": 5000,
  "maxLossPct": 3
}
```

To review a wallet's past exits:

```json
{
  "wallet": "HJET2UTj71Maj2vW2hPr5DSD3hXLeEFXrHUTJ92Ukrv5",
  "days": 7
}
```

Use a preset symbol or an SPL mint. Position size accepts $100 to $10 million. Participation accepts 1 to 20 percent. The tested horizons are 1, 6, 24 and 72 hours.

`token_exit_insights` complements the capacity tools. Its `flow24h.windowStart` and `windowEnd` state how much time the public trade feed actually covered; on the public API this is often minutes, not a day, and the `flow_window_short` warning says so. A `block` warning (`mint_authority_active`, `freeze_authority_active`, `honeypot_flagged`) means the exit should not be relied on regardless of capacity. The thresholds are listed under [Exit insights](capacity-model.md#exit-insights).

```json
{
  "token": "JUP"
}
```

Try asking your agent to assess a $5,000 JUP position over six hours at 5% participation, identify the largest-pool outage risk, and compare the historical budget with a fresh Jupiter quote. The assessment tool arguments are:

```json
{
  "token": "JUP",
  "positionUsd": 5000,
  "participationPct": 5,
  "horizonHours": 6
}
```

To compare position sizes under a loss budget, ask the agent to run `size_exit_position` for JUP over 24 hours, with a $100 loss budget, 30 bps of costs, and 5% participation. Include a proposed `positionUsd` to get its observed pass rates as well. The larger web export carries the replay trace for each hour.

## Interpret the decision

| Status | Meaning |
| --- | --- |
| `fits_under_stress` | The position fits both P10 budgets at the target horizon. |
| `pool_dependent` | Baseline P10 covers the position. Outage P10 falls short. |
| `reduce_size_or_extend_window` | Baseline P10 falls short. Check the stressed budget and the longer tested horizons. |
| `refresh_data` | The market is served from a saved snapshot or the latest completed candle is over six hours old. Wait for a fresh capture before using a size conclusion. |
| `insufficient_data` | A selected pool has no usable history or the target horizon fails the minimum sample and coverage checks. |

The baseline and outage use the same historical observation windows. The stressed budget is the smaller of the two P10 estimates. The estimate is conditional on the participation input and available direct USDC pool data. An immediate Jupiter quote can use a broader liquidity universe and is evaluated independently. The tools provide analysis and quote data for the user to review.

## Read a saved Exit Watch

Create a watch in the web app and copy its read-only key. Save it in a client environment variable. Keep the key in the client's authorization configuration.

```sh
codex mcp add exit-watch --url https://your-app.example/mcp --bearer-token-env-var EXIT_WATCH_KEY
```

The local URL is `http://127.0.0.1:3000/mcp`. A watch key advertises only `read_exit_watch`. The tool takes no arguments and returns the watch plan, latest capacity and quote checks, source times, next scheduled check, and alert or recovery events. Issuing a new key or stopping the watch invalidates the previous key. Hosted preview portals can require additional access beyond the bearer.
