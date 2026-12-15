# Capacity model and exit insights

How the capacity budget, the exit insights and the Exit Risk Replay are computed. The four derived models behind `/api/exit-plan` are in [methodology.md](methodology.md).

## Capacity model

For each rolling window, sum hourly USD swap volume across the included pools and multiply the total by the chosen participation rate. For each tested horizon, P10 is the nearest-rank 10th percentile of complete rolling windows. Fit is the observed fraction of complete windows whose capacity met or exceeded the entered position. The app shows a P10 only when at least 30 windows and 80% coverage are available.

Explicit zero-volume candles and whole hours before known pool creation enter as zero. Unknown hours propagate through the rolling window. Pools with unavailable history are excluded and identified in the UI. The outage removes the pool with the largest contribution over hours observed by all tracked pools. The baseline and outage use the same observation windows to compare capacity. Pool membership is selected from the present-day pool list. Observed fit frequencies describe a historical sample of overlapping windows.

Recorded volume includes both trade directions and supplies a scheduling budget. Sell-side depth, fees, price movement and market impact can reduce actual proceeds. The Jupiter estimate shows a separate immediate route with its own quote time and distinct liquidity universe.

## Exit insights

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

## Exit Risk Replay

For every complete rolling window, value the starting position at the previous completed hourly close. Each hour fills up to the participation share of reported USD volume, converted into tokens at the observed close. The reference mark is the volume-weighted median of available closing prices from tracked pools that recorded trades that hour. The outage removes the largest pool's volume for the whole window and uses the same price marks.

For each modeled sale, adverse cost equals tokens sold multiplied by the sum of the adverse change from the opening mark and the assumed fee and price-impact charge. Favorable price moves leave prior adverse cost intact. The policy fills the position as early as observed volume allows. A window's maximum size meets both the deadline and the specified loss budget. The app reports the 10th percentile of those sizes and shows the corresponding outage replay. The JSON export includes mark sources and the hourly trace.

Missing prices or volumes exclude the affected windows. A result needs at least 30 samples, 80% coverage, usable history for all selected pools, and a fresh capture. The limits describe historical scenarios conditional on the selected assumptions. The pool list reflects current discovery and the hourly replay approximates executions using recorded price marks.
