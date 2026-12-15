# Methodology: derived exit models

The capacity model (28-day hourly volume, nearest-rank P10, largest-pool outage) and the Exit Risk Replay are unchanged and described in [capacity-model.md](capacity-model.md). This document covers the four derived models in `lib/exit-model.js` that `GET /api/exit-plan`, `plan_exit`, `insights.impact` and `insights.stampede` return. All four are pure functions over plain data, deterministic for identical inputs, and answer `null` with a reason instead of guessing when inputs are missing.

Shares are 0–1. Fields ending in `Pct` are 0–100.

## 1. Impact coefficient (`impact`, method `minute-regression-v1`)

Input: the 24-hour `trades/range` rows of every tracked token / USDC pool. GeckoTerminal can index one swap twice (same transaction, direction and USD value under two row ids); such repeats are counted once.

1. Group trades by pool and minute. For each minute keep `sellUsd`, `buyUsd` and `closeUsd` = the token's USD price on the last trade of that minute in that pool. Anomalous trades are dropped.
2. For consecutive minutes `m−1 → m` in the same pool, take `y = |ln(close_m / close_{m−1})| × 100` and `x = (sellUsd_m − buyUsd_m) / 1000`. Only minutes with net selling (`x > 0`) are used; minutes whose absolute return exceeds 20% are treated as data errors and skipped.
3. Ordinary least squares of `y` on `x` with intercept, pooled across all tracked pools. `lambdaPctPerKUsd` is the slope: expected percent price move per $1,000 of net selling in one minute. `r2` is the coefficient of determination of that fit; it is usually low because most minute moves are noise, and it is reported so the reader can weigh the coefficient.
4. Guards: fewer than 60 usable minutes → `null`, reason states the count. A non-positive slope → `null`, reason "price moves did not grow with net sells".
5. Uncertainty: `lambdaUpperPctPerKUsd = lambda + 1.645 × SE(lambda)` is the one-sided 95% upper bound of the slope, with `SE = sqrt(residual sum of squares / (n − 2) / Sxx)`. `fit` is `strong` (R² ≥ 0.3), `moderate` (≥ 0.1) or `weak`. `maxObservedNetSellUsd` is the largest net-selling minute in the sample.
6. Derived: `curve` carries `expectedImpactPct = lambda × size / 1000` and `upperImpactPct` (same with the upper bound) for $1,000, $5,000 and $25,000. Sizing uses the bound, not the point estimate: `capacityForBudgetUsd = maxLossPct / lambdaUpper × 1000` (the single-minute sell whose bounded move equals the loss budget), and `extrapolated` is true when that capacity exceeds `maxObservedNetSellUsd`. A noisy fit therefore shrinks the capacity instead of hiding behind a low R². In `/api/exit-plan`, `quoteGapPct` = Jupiter's quoted impact for the recommended slice minus the curve estimate for the same size.

This is realized impact measured from history, not an instant quote. The two numbers are shown together so the gap is visible.

## 2. Timing profile (`timing`)

Input: the same 28-day hourly history the market load already carries (combined tracked-pool volume per hour, `null` where any tracked pool lacks the hour), and the participation share (default 5%).

1. Capacity of an hour = combined volume × share. Group hours by UTC hour of day; an hour of day needs at least 7 observed days or its entries are `null`.
2. `profile[h].medianCapacityUsd` and `p10CapacityUsd` are the nearest-rank 50th and 10th percentiles of that hour's samples. The profile is `null` unless all 24 hours qualify.
3. `bestWindows`: contiguous runs of at least two hours whose P10 stays at or above a level, with levels descending from the best hour down to the median of the 24 hourly P10s; at most three windows, ranked by their level. `endUtc` is exclusive (`13 → 17` means 13:00–16:59 UTC).
4. `worstHours`: the three hours with the lowest P10. `nextBestStart`: the next hour start (including the current hour) that falls inside the top window.

## 3. Stampede detector (`stampede`)

Input: the flow buckets, the day's large sells with their trader addresses, the all-time top traders, and the 7-day holder trend.

- Buckets: hourly when the trade feed covers the full day. For a busy token the feed cap (8 pages × 300 trades per pool) covers less, so the covered window is cut into the widest of 30, 15, 10 or 5-minute buckets that leaves at least 6 buckets with ≥ 5 trades (`flow24h.detail`, `stampede.bucketMinutes`, `stampede.baselineBuckets`).
- Large trades: a second `trades/range` call per pool with a size floor (`largeFlow24h.minUsd` = 2% of the market's median hourly volume, between $250 and $5,000, two significant figures) reaches the whole day in one to three pages. It feeds `largeFlow24h` (24 hourly buckets), `largeSells` and the cluster below.

- `currentHourSellShare` = sells / (buys + sells) of the latest bucket, whatever its width (needs ≥ 5 trades; otherwise not scored). `baselineSellShare` and its standard deviation (floored at 0.02) come from the other buckets with ≥ 5 trades; at least 3 such buckets are required, otherwise `null` with a reason. `zScore = (current − baseline) / std`.
- `largeSellCluster.count` = large sells in the last 60 minutes. `threshold` = the 90th percentile of the hourly large-sell counts over the covered hours before that (up to 23, `baselineHours`), never below 2; `baselineMedian` is the median of the same counts. A cluster has to beat a busy hour of this market, not a fixed number. With fewer than 3 covered hours there is no baseline: `threshold` is `null` and the cluster adds nothing to the score.
- Signals: `SELL_SHARE_SPIKE` when `zScore ≥ 2` and the current share ≥ 0.55; `TOP_TRADER_SELLING` when a large recent sell came from an address in the top-traders list; `HOLDERS_FALLING` when the 7-day holder change ≤ −5%.
- `score = 0.4 × clamp(z / 3) + 0.25 × clamp(count / (2 × threshold)) + 0.2 × topTraderSelling + 0.15 × holdersFalling`, clamped to 0–1.
- `level`: `stampede` ≥ 0.6, `elevated` ≥ 0.3, otherwise `calm`.

## 4. Exit Score (`exitScore`, 0–100)

Fixed weights. Each factor maps an input to a 0–1 fraction, multiplied by its weight and rounded. A factor without data scores 0 points and adds `reasons.<factor>`.

| Factor | Max | Fraction |
| --- | --- | --- |
| `size_vs_p10` | 35 | `1 − sizeUsd / p10Usd` (24-hour baseline P10 at the chosen participation), clamped |
| `impact` | 20 | `1 − upperImpactPct / maxLossPct`, where the bounded impact = `lambdaUpper × sizeUsd / 1000` |
| `dominance` | 15 | 1 at `top1 ≤ 0.20`, 0 at `top1 ≥ 0.80`, linear between (top-trader sell dominance) |
| `holders` | 10 | 1 at a 7-day change ≥ −2%, 0 at ≤ −10%, linear between |
| `concentration` | 10 | 1 at `largestPoolShare ≤ 0.50`, 0 at 1.00, linear between |
| `stampede` | 10 | `1 − stampede.score` |

Bands: `open` ≥ 70, `narrow` 45–69, `closing` 25–44, `shut` < 25. A `block` warning (active mint or freeze authority, honeypot flag) caps the score at 24, so a blocked market is always `shut`.

`calibration` comes from Live Proof: among real purchases that fit under the outage P10 at the time, the share whose immediate Jupiter sell-back quote stayed within 1% of the mark. It reports `samples` and `withinBandShare` (null when there are no samples).

## Composition in `/api/exit-plan`

- `capacity.nowUsd` = the trailing 24 hours of combined volume × share, on the same horizon as the P10 pair (`hourlyNowUsd` is the latest hour alone); `p10Usd` and `p10OutageUsd` are the baseline and largest-pool-outage P10 at the market page's default 24-hour horizon (`horizonHours`); `hourlyP10Usd` and `hourlyP10OutageUsd` are the same at the 1-hour horizon; `lossBudgetUsd = sizeUsd × maxLossPct / 100`.
- `verdict`: `blocked` when insights carry a `block` warning; `fits` when `sizeUsd ≤ p10OutageUsd`; otherwise `tight` (including unknown capacity).
- `ladder.recommendedSliceUsd` = the 1-hour outage P10 (1-hour baseline P10 if the outage is unavailable; $500 when neither exists), bounded between $100 and the position, rounded to three significant figures; the position is split into equal slices of at most that size (at most 20 slices). Slices are quoted on Jupiter at that size with a smaller reference order for `gapBps`. The Blink uses the same slice and caps one action at 4× that slice and $50,000.
- `confidence`: `high` when history ≥ 21 days, the flow window is complete and quotes succeeded; `medium` with one missing; `low` with two or more.

## Execution-quality report (`/api/execution-report`)

- Reference price of a sell = the close of the pool's latest minute candle before the sell's own minute, looking back at most 15 minutes (`refSource: "pool-prior-minute-close"`). This is an arrival price: a large sell usually prints the close of its own minute, so the same-minute close would let it set its own reference and report no cost. The same-minute close is used only when no earlier candle exists (`"pool-minute-close"`); with no candle at all the sell is unscored.
- `slippagePct = (ref − fill) / ref × 100`, signed. `hiddenCostUsd = max(0, slippagePct / 100 × fillUsd)`: a fill above the arrival price is not counted as a gain.
