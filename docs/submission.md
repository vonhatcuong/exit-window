# Long Tail submission draft

## Entry description

Exit Window is a Solana exit planner for spot traders and small treasuries sizing long-tail positions. It turns 28 days of CoinGecko hourly pool volume into a P10 exit budget across 1, 6, 24 and 72 hours. Switch off the busiest direct USDC pool to see whether the same size still fits. Every calculation can be reproduced from the downloadable report. An independent Jupiter quote shows the immediate route for the same position.

## Evidence for judges

| Track criterion | Where to look |
| --- | --- |
| Usefulness and visible risk | The [JUP baseline](baseline.png) and [pool outage](outage.png) compare the same $5,000 position at 5% volume participation. In the captured session, the shortest window that fit at P10 moved from 6 to 24 hours. |
| Meaningful use of CoinGecko API | [Data integration](../lib/data.js) pulls direct-pool metadata, hourly volume, and the token mark. [The model](../public/model.js) uses hourly volume to size each window. |
| Solana integration | The pool table links to specific Solana mainnet pools. [The quote](instant-route.png) uses the same token mint and canonical USDC mint. |
| Execution | Follow the [setup guide](../README.md#run-locally), run `npm test`, and download the JSON analysis from the app to inspect a result. |
| Design and demo | See the [walkthrough](../README.md#walkthrough), [mobile screenshot](mobile.png), and recording script below. |

For an agent demonstration, call `assess_exit_position` at the same selected horizon as the web app and compare the decision and P10 evidence. A second call to `quote_exit_route` shows the independent immediate estimate. [MCP setup](mcp.md)

To demonstrate position sizing, open **Exit Risk Replay** and set a 24-hour deadline, a $100 risk budget, and 30 bps of modeled costs. Lower the budget and compare what each scenario permits. Open the P10 outage window to inspect the observed marks, modeled hourly sales, and when accumulated adverse cost crossed the budget. The `size_exit_position` MCP tool returns the same limits.

In a live-data capture on Dec 3, 2026 at 03:53 UTC, the model replayed 648 complete 24-hour windows for JUP with 5% participation. Removing ZeroFi left a P10 position size of about $7,584 using volume alone and about $3,210 with the $100 loss budget and 30 bps of costs. The selected historical outage replay sold the full $5,000 position in the model and incurred about $165 in adverse cost, crossing the budget in the third hour.

## Demo narration

| Time | On screen | Narration |
| --- | --- | --- |
| 0:00–0:07 | Default JUP position | Exit Window gives Solana traders a way to size an exit before committing to a position. |
| 0:07–0:17 | Position size and initial result | For $5,000 of JUP at 5% participation, the quiet end of the historical sample supports a six-hour window. |
| 0:17–0:28 | Window cards and chart | Each card uses 28 days of CoinGecko hourly volumes from direct USDC pools. The chart shows the rolling budget over time. |
| 0:28–0:39 | Turn off the largest pool | The same position now needs a 24-hour window. The six-hour budget falls short. |
| 0:39–0:48 | Adjust participation and window | Adjust the share assumption or select another window. Gaps stay out of the calculation and coverage appears alongside the chart. |
| 0:48–0:59 | Request the Jupiter quote | Jupiter returns an independent instant quote. It can route through other liquidity on Solana. |
| 0:59–1:07 | Download analysis | Download the pool addresses, hourly volumes and assumptions to reproduce the result. |

## Organizer dates in Vietnam time

- Request the complimentary Analyst key by 06:59 on Dec 13, 2026. [Access form](https://tally.so/r/4arjxO)
- Submit by 06:59 on Dec 16, 2026. Results are scheduled for Dec 22. [Track listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/)

## Submission checklist

- [ ] Add a live app URL accessible to judges.
- [x] Make the GitHub repository public for judging and add its URL to the entry.
- [ ] Upload the demo video to YouTube, Loom, or X. Confirm it runs for three minutes or less and is viewable by anyone with the link.
- [x] Include [local setup and the environment template](../README.md#run-locally), [CoinGecko usage](../README.md#how-coingecko-api-is-used), [Solana usage](../README.md#how-solana-is-used), and [screenshots](../README.md#walkthrough).
- [x] Display CoinGecko or GeckoTerminal attribution with the market data.
