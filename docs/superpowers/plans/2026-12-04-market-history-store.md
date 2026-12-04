# Market History Store Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Save market data, quotes and exit plans in SQLite, keep a tracked set of tokens collected in the background, and answer requests from the store.

**Architecture:** `lib/history-store.js` owns one SQLite file and all SQL. `lib/history-data.js` wraps the upstream calls of `lib/data.js` with one rule: fresh in the store → read; stale → fetch the missing part, write, read back. `lib/history-collector.js` runs that rule on a timer for the tracked tokens. Quotes and plans are recorded through two hooks at the lowest level, so every entry point is covered without rewiring.

**Tech Stack:** Node ≥ 24 ESM, `node:sqlite` (`DatabaseSync`, WAL), `node --test`. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-04-market-history-store-design.md`

## Global Constraints

- Database file `market-history.sqlite` next to `watches.sqlite` (`dirname(WATCH_DB_PATH)`), `:memory:` when `WATCH_DB_PATH=:memory:`, else `.data/market-history.sqlite`.
- Freshness: token price and pool list 10 min; candles until the next hour closes; trades 10 min; token info, top holders, top traders, holder chart 1 hour.
- Retention: trades and hourly token snapshots 90 days; everything else forever.
- Collector: `HISTORY_COLLECT=1`, every 15 min, at most 12 tokens, quotes at $1,000 / $10,000 / $100,000, standard plan $5,000 at 3%, daily cap 11,000 CoinGecko calls (UTC day), first-time trade backfill of 24 hours with at most 150 pages per token.
- Failure behaviour is today's: only the market has a fallback (429 or 502 → stored data up to 48 hours old with `isSnapshot: true`). Trades, token calls and quotes fail as today.
- Trade dedupe key: `tx_hash`, `from_token_address`, `volume_in_usd` (the string as received). Rows without `tx_hash` are not stored.
- Return shapes of `getMarket`, `getPoolTradesRange`, `getPoolTrades`, `getQuote` and the four token calls do not change. Model code (`public/*.js`, `lib/exit-model.js`) is not touched.
- Keys never appear in code, tests, logs or commits. `npm test` stays green after every task. Two commits (Task 6 and Task 9); no push and no deploy without the owner's yes.

## Change to the spec's rollout (builder's call)

Commit 1 does not put user requests through the store. It ships the store, the store-first loaders used by the collector only, both recorders (quotes, plans), request tracking and `/api/history`. So in production the collector exercises the store-first path first, while pages keep today's fetch path untouched. A token someone opens is tracked within one cycle, so the only data not saved between the two commits is from a 13th-and-later untracked token. Commit 2 switches every entry point to the store-first loaders. The spec's Rollout section is updated to say this.

## Review Focus

1. A delta trade fetch that hits its page cap before reaching the stored range: coverage must restart at the oldest fetched trade and the answer must say `exhausted: false` (Task 3 test).
2. Upstream 429 while stored market data is 49 hours old: the error must surface, not old data (Task 3 test).
3. One pool's candle fetch fails while the others succeed: that pool gets the `error` text as today, even though older candles for it are stored (Task 3 test).
4. The daily cap is reached mid-cycle: the collector stops before the next token and user loaders are unaffected (Task 4 test).
5. A recorder that throws (disk full, locked database) must not fail a quote or a plan (Task 5 test).

## File Structure

| File | Responsibility |
|---|---|
| `lib/history-store.js` (new) | Schema, writes, reads, coverage merge, prune, summary. No network. |
| `lib/history-data.js` (new) | Store-first versions of the upstream loaders. |
| `lib/history-collector.js` (new) | Tracked set, one collection cycle, timer, daily cap. |
| `lib/loaders.js` (new) | Builds `loadMarket`, `loadQuote`, `loadLadder`, `loadInsights` from a history-data instance. |
| `lib/data.js` | Exports the fetch primitives and `assembleMarket`; quote recorder hook. Commit 2: snapshot files removed. |
| `lib/exit-plan.js` | Plan recorder hook. |
| `lib/ladder.js` | `quoteSampler(loadQuote)` so a ladder can run on any quote loader. |
| `lib/watch-store.js` | `watchedMints()`. |
| `server.js`, `lib/mcp-http.js`, `lib/mcp.js`, `lib/pool-proof.js` | Wiring, request tracking, `/api/history`. |
| `public/history-line.js` (new), `public/app.js`, `public/app.html` | The overview line. |

---

### Task 1: Fetch primitives in `lib/data.js`

**Files:** Modify `lib/data.js`. Test: `test/history-data.test.js` (new, first test only).

**Interfaces — produces:**
- `fetchToken(mint) → Promise<{ mint, symbol, name, image, decimals, price }>` (the body of today's `getMark`, uncached; `getMark` becomes `cached(markCache, mint, () => fetchToken(mint))`).
- `fetchPools(mint) → Promise<Array<{ address, dex, tvl, reported24hVolume, createdAt }>>` (`poolList` of `tokens/:mint/pools`, all matches, sorted as today).
- `fetchCandles(pool, mint, hour) → Promise<Map<number, { volume, closeUsd }>>` (`hour` = start of the current hour in unix seconds, today's `getCandles` with `pool.address` replaced by the address string).
- `assembleMarket({ token, matches, candleMaps, provider, capturedAt, failure = null }) → market`. `candleMaps` is aligned with `matches.slice(0, MAX_POOLS)`, each entry a `Map` or `null`. No usable candle → throws `failure` when given, else `PublicError('No completed hourly candles are available for these pools.', 422)`. Empty `matches` → `PublicError('No direct token / USDC pools were found on the first page of top pools.', 422)`.
- `MAX_POOLS` exported. `fetchMarket` is rewritten on these four; `getMarket` behaves exactly as before.

- [ ] **Step 1:** Test `assembleMarket builds the same market shape from candle maps`: two pools, the second with `null` candles → `market.pools[1].error === 'Hourly data unavailable. Excluded from the model.'`, `market.timeline.length === HISTORY_HOURS`, `market.latestHourEnd === newestHour + HOUR`, `market.hourlyMarks.at(-1)` equals `{ closeUsd, pool }` of the only traded pool, `market.matchedPools === 2`. Second assertion: all-`null` maps with `failure = new PublicError('x', 429)` rejects with status 429.
- [ ] **Step 2:** Run `node --test test/history-data.test.js` → fails: `assembleMarket` is not exported.
- [ ] **Step 3:** Refactor `fetchMarket`/`getMark`/`getCandles` into the four exports. No behaviour change.
- [ ] **Step 4:** `npm test` → all pass (104 existing + 1).

### Task 2: `lib/history-store.js`

**Files:** Create `lib/history-store.js`. Test: `test/history-store.test.js`.

**Interfaces — produces** `openHistoryStore(path = defaultPath()) →` an object with (all synchronous, times in epoch ms unless named `hour`, which is unix seconds):

| Method | Result |
|---|---|
| `saveToken(token, at)` / `token(mint)` | upserts metadata and one price per 10-min bucket / `{ mint, symbol, name, image, decimals, price, pricedAt } \| null` (latest) |
| `savePools(mint, pools, at)` / `pools(mint)` | one row per pool per 10-min bucket, with rank / `{ at, pools } \| null` (latest bucket, rank order, same fields as `fetchPools`) |
| `saveCandles(pool, mint, candles, hour)` / `candles(pool, mint, fromHour)` / `candlesHour(pool, mint)` | upsert rows and remember `hour` as fetched / `Map` / `number \| null` |
| `saveTrades(pool, rows, { from, to, exhausted, covers })` | inserts unseen rows, returns the count; when `covers`, merges the coverage |
| `trades(pool, { from, to, minUsd = null })` / `coverage(pool)` | API-shaped rows, newest first, each with `pool_address` / `{ from, to } \| null` |
| `saveSnapshot(mint, kind, value, at)` / `snapshot(mint, kind)` | one JSON per kind per hour / `{ at, value } \| null` (latest). Kinds: `info`, `top_holders`, `top_traders`, `holders_chart` |
| `saveQuote({ mint, rawAmount, outputUsdc, receivedAt, venues, sizeUsd = null, units = null, mark = null })` | one row per quote |
| `savePlan(plan)` | `INSERT OR IGNORE` per `(mint, sizeUsd, maxLossPct, floor(asOf / 15 min))`; columns `verdict`, `exit_score`, `p10_usd`; JSON is the plan without `insights` and `actions` |
| `touchRequested(mint, at)` / `requestedSince(at)` | / mints, most recent first |
| `setTracked([{ mint, reason }])` / `tracked()` | replaces the tracked flags / `[{ mint, reason }]` |
| `markCollected(mint, at)`, `markBackfilled(mint, at)`, `backfilledAt(mint)` | |
| `addCalls(day, n)` / `callsOn(day)` | collector call counter per UTC day (`'2026-12-04'`) |
| `prune(now)` | deletes trades and snapshots older than 90 days, moves each coverage `from` up to the cutoff |
| `summary(mint)` | `{ mint, tracked, trackedReason, lastCollectedAt, data: { prices, pools, candles, trades, snapshots, quotes, plans } }`, each `{ rows, first, last }` with ISO strings or `null` |
| `close()` | |

Coverage merge (the only non-obvious algorithm): the fetched interval is `F = [exhausted ? from : oldest inserted-or-seen row time, to]`. No stored coverage → `F`. `F` overlaps or touches the stored interval `C` (`F.from <= C.to && F.to >= C.from`) → their union. Otherwise → `F` (the gap is recorded by restarting).

Trade columns: `pool, at, tx_hash, kind, from_token_address, to_token_address, from_token_amount, to_token_amount, price_from_in_usd, price_to_in_usd, volume_in_usd` (text, as received), `usd` (real), `tx_from_address`, `is_anomalous`. Unique index on `(tx_hash, from_token_address, volume_in_usd)`; index on `(pool, at)`.

- [ ] **Step 1:** Tests, one per behaviour, on `openHistoryStore(':memory:')`:
  - `a price is kept once per ten minutes and the latest wins`: two `saveToken` 3 min apart, one 11 min later → `summary.data.prices.rows === 2`, `token(mint).price` is the last.
  - `pools come back in rank order from the latest bucket`.
  - `candles upsert and report the fetched hour`.
  - `the same swap is stored once`: the same row twice plus a row with another `volume_in_usd` → 2 rows; a row without `tx_hash` → not stored.
  - `coverage grows across touching fetches and restarts across a gap`: `[100,200]` exhausted, then `[190,300]` exhausted → `{from:100,to:300}`; then rows at 500–600 with `exhausted:false`, `to:600` → `{from:500,to:600}`.
  - `rows from a non-covering fetch leave coverage alone` (`covers:false`).
  - `trades reads newest first and applies the size floor` (`minUsd: 250` keeps only `usd > 250`).
  - `a plan is kept once per token, size and budget per fifteen minutes and drops insights and actions`.
  - `prune removes 91-day-old trades and snapshots and lifts coverage`.
  - `summary counts rows per kind and reports tracking`.
  - `the collector call counter adds up per day`.
- [ ] **Step 2:** `node --test test/history-store.test.js` → fails: module not found.
- [ ] **Step 3:** Implement. Pragmas as in `lib/pool-proof.js` (`busy_timeout = 3000`, WAL), `mkdirSync(..., { mode: 0o700 })`, `chmodSync(path, 0o600)`. Multi-row writes (`saveCandles`, `saveTrades`, `savePools`) run inside one transaction.
- [ ] **Step 4:** `node --test test/history-store.test.js` → pass.

### Task 3: `lib/history-data.js` and `lib/loaders.js`

**Files:** Create `lib/history-data.js`, `lib/loaders.js`. Modify `lib/ladder.js`. Test: `test/history-data.test.js`.

**Interfaces — consumes:** Task 1 exports, Task 2 store.
**Produces:**
- `createHistoryData({ store, upstream = <the data.js functions>, now = Date.now }) → { getMarket, getQuote, getQuoteForTokenAmount, getPoolTrades, getPoolTradesRange, getTokenInfo, getTopHolders, getTopTraders, getHoldersChart }` with today's signatures. `upstream` keys: `fetchToken, fetchPools, fetchCandles, assembleMarket, providerLabel, getPoolTrades, getPoolTradesRange, getTokenInfo, getTopHolders, getTopTraders, getHoldersChart, getQuoteForTokenAmount`.
- `quoteSampler(loadQuote)` in `lib/ladder.js`: the 20 s cached quote function (`sampleQuote = quoteSampler(getQuote)`).
- `createLoaders(data, { insights = getInsights } = {}) → { loadMarket, loadQuote, loadLadder, loadInsights, loadTrades, loadTokenQuote }` in `lib/loaders.js`. `loadInsights = mint => insights(mint, { loadMarket, loadTrades, loadTradesRange, loadTokenInfo, loadTopHolders, loadTopTraders, loadHoldersChart })`; `loadLadder = (mint, size, options) => getQuoteLadder(mint, size, { ...options, quote: quoteSampler(data.getQuote) })` (sampler built once).

Rules:
- `getMarket(mint)`: token and pool list are refetched when older than 10 min; candles per selected pool when `candlesHour !== current hour` (`allSettled`); then the market is assembled from the store. A selected pool whose `candlesHour` is not the current hour is passed as `null` (gets the error text). `capturedAt` is the older of the price time and the pool-list time. On a `PublicError` 429 or 502 during the refresh: assemble from whatever is stored (candles regardless of hour) and return it with `isSnapshot: true` when its `capturedAt` is at most 48 hours old; otherwise rethrow. Concurrent calls for one mint share one promise (`cached` with `ttlMs: 5000`, which also keeps the 45 s error cache).
- `getQuote(mint, notional)`: today's checks and arithmetic, mark from the store-first token, then `upstream.getQuoteForTokenAmount(mint, raw, { sizeUsd: notional, units, mark })`.
- `getPoolTradesRange(address, { from, to, maxPages = 8, perPage = 300, minUsd = null })`:
  1. Coverage reaches `from` and its `to` is within 10 min of the requested `to` → answer from the table, `{ trades, pages: 0, exhausted: true }`.
  2. Else with `minUsd > 0` → upstream call as given, rows saved with `covers: false`, upstream result returned.
  3. Else no coverage → upstream `[from, to]`, saved with `covers: true`.
  4. Else: when stale, a forward fetch `[max(from, coverage.to − 60 s), to]`; then, when coverage still starts after `from` and pages remain, a backward fetch `[from, coverage.from]` with `maxPages − pages used`. Both saved with `covers: true`.
  5. After 3 or 4: answer from the table over `[max(from, coverage.from), to]`, `pages` = pages used, `exhausted` = coverage reaches `from`.
- `getPoolTrades(address)`: upstream rows, saved with `covers: false`, returned unchanged.
- Token calls: stored value younger than 1 hour → returned; else fetched and saved. `getHoldersChart(mint, days)` uses the store only for `days === 7`.

- [ ] **Step 1:** Tests with a fake upstream that counts calls and a settable clock:
  - `a second market request inside ten minutes makes no upstream call` (call counts 1/1/n-pools, then unchanged after advancing 6 s).
  - `candles are refetched only after the hour turns` (advance 11 min: token and pools +1, candles +0; advance past the hour: candles +1 each).
  - `the market read from the store equals the market assembled from the fetched parts` (`deepEqual` except `capturedAt`).
  - `a pool whose candle fetch fails is excluded with the error text although older candles are stored`.
  - `a 429 answers from the store as a snapshot, and after 48 hours it is an error`.
  - `trades inside fresh coverage make no upstream call and report exhausted`.
  - `stale coverage fetches only the delta` (upstream called once with `from === coverage.to − 60_000`).
  - `a delta that hits the page cap restarts coverage and reports not exhausted`.
  - `coverage that starts too late is extended backwards with the pages left`.
  - `the size-filtered read is local when coverage spans the window and upstream otherwise; upstream large rows do not change coverage`.
  - `token info is refetched after one hour`.
  - `getQuote passes size, units and mark to the quote call`.
- [ ] **Step 2:** run → fail (module not found).
- [ ] **Step 3:** Implement `lib/history-data.js`, `quoteSampler`, `lib/loaders.js`.
- [ ] **Step 4:** `npm test` → pass.

### Task 4: `lib/history-collector.js`

**Files:** Create `lib/history-collector.js`. Modify `lib/watch-store.js`. Test: `test/history-collector.test.js`.

**Interfaces — consumes:** store, `createHistoryData`, `createLoaders`, `buildInsights`, `buildExitPlan`.
**Produces:**
- `watchedMints()` on the watch store: mints with active watches, most watches first, then newest watch first.
- `trackedTokens({ presets = MARKETS, watched = [], requested = [], limit = 12 }) → [{ mint, reason: 'preset' | 'watch' | 'requested' }]`, no duplicates, in that order.
- `countingUpstream(upstream, add)`: each CoinGecko function adds 1 per call; `getPoolTradesRange` adds `result.pages` (1 on failure); `getQuoteForTokenAmount`, `assembleMarket`, `providerLabel` add nothing.
- `startHistoryCollector({ store, watches, upstream, loadProofRows = () => [], enabled = process.env.HISTORY_COLLECT === '1', now = Date.now, wait = delay, intervalMs = 15 min, pauseMs = 5000, dailyCap = 11_000 }) → { runOnce(), stop() }`. `runOnce` resolves to `{ collected: [mint…], skipped: 'daily cap' | null }`.

One cycle: stop if `callsOn(today) >= dailyCap`; compute and store the tracked set (`requestedSince(now − 7 days)`); per token, in order, with `wait(pauseMs)` between tokens and the cap checked before each: load the market (skip the token when `isSnapshot`); per usable pool `getPoolTradesRange(pool, { from: now − 24 h, to: now, maxPages: backfilled ? 8 : ceil(150 / pools) })`, then `markBackfilled` the first time; quotes at the three sizes one after another, stopping this token's quotes on a 429; `buildExitPlan(mint, { sizeUsd: 5000, maxLossPct: 3, now }, { loadMarket, loadLadder, loadInsights, loadProofRows })` with `loadInsights` built on `buildInsights` (not the shared cache); `markCollected`. A failing token is logged by error name and does not stop the cycle. `prune` runs on the first cycle of each UTC day. The collector calls `store.savePlan(plan)` itself; once the plan recorder of Task 5 is also set, the second insert of the same plan is ignored.

- [ ] **Step 1:** Tests:
  - `tracked tokens are presets, then watched, then requested, capped at twelve, without duplicates`.
  - `watchedMints orders by watch count, then newest`.
  - `a cycle stores price, pools, candles, trades, three quotes and a plan for each tracked token` (fake upstream; `summary` rows > 0 for each kind; quote rows include sizes 1000, 10000, 100000).
  - `the first cycle backfills with the larger page budget and later cycles do not` (assert `maxPages` seen by the fake).
  - `the cycle stops at the daily cap and leaves the remaining tokens for tomorrow` (`dailyCap: 5`).
  - `a token whose market fails does not stop the others`.
  - `a 429 on a quote skips the rest of that token's quotes and still records the plan`.
  - `a disabled collector schedules nothing`.
- [ ] **Step 2:** run → fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass.

### Task 5: Recorders, request tracking, `/api/history`

**Files:** Modify `lib/data.js`, `lib/exit-plan.js`, `server.js`, `lib/mcp-http.js`, `lib/mcp.js`. Tests: `test/history-data.test.js`, `test/exit-plan.test.js`, `test/server.test.js`.

**Produces:**
- `setQuoteRecorder(fn)` in `lib/data.js`; `getQuoteForTokenAmount(mint, rawAmount, meta = {})` calls `fn({ mint, rawAmount, ...result, ...meta })` after a successful quote; `getQuote` passes `{ sizeUsd: notional, units, mark }`. A throwing recorder is logged (`console.error('Quote recording failed:', error.name)`) and the quote is returned.
- `setPlanRecorder(fn)` in `lib/exit-plan.js`, same contract, called with the finished plan.
- `createApp({ history = null, … })`: `GET /api/history?mint=` → `history.summary(checkMint(mint))`, or `PublicError('History is not configured on this server.', 503)`; behind the account gate like every other route. `history.touchRequested(mint, Date.now())` on `/api/exit-plan` (GET and POST), `/api/market`, `/api/insights` when the request carried an identity or the gate is off, after the mint passed `checkMint`. `/api/sample` and `/actions/*` never touch. The app object gains `proofRows()`.
- `createExitMcp({ onRequest, … })` calls `onRequest?.(mint)` in `plan_exit`, `token_exit_insights`, `assess_exit_position`, `size_exit_position`. `handleMcp(request, response, makeServer, lookupWatch, lookupKey, tracking = null)` with `tracking = { touch, countAll }` passes `onRequest: account || tracking?.countAll ? tracking.touch : undefined`.
- `server.js` main block: `const history = openHistoryStore(); setQuoteRecorder(history.saveQuote); setPlanRecorder(history.savePlan); const app = createApp({ history }); startHistoryCollector({ store: history, watches: app.watches, loadProofRows: app.proofRows })`.

- [ ] **Step 1:** Tests:
  - `every Jupiter quote reaches the recorder with its size and mark` (`t.mock.method(globalThis, 'fetch', …)` answering the token call and the order call) and `a throwing quote recorder does not fail the quote`.
  - `a finished plan reaches the plan recorder and a throwing recorder does not fail the plan`.
  - `/api/history needs an account, reports stored rows and answers 503 without a store`.
  - `signed-in plan, market and insights calls mark the token as requested; the public sample and the Blink do not`.
  - `in open mode every plan call counts`.
- [ ] **Step 2:** run → fail.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** `npm test` → pass.

### Task 6: Verify commit 1 for real, then commit

- [ ] **Step 1:** Local run against the live API with the key from the scratchpad file passed through the environment (never printed): `HISTORY_COLLECT=1`, a temp `WATCH_DB_PATH`, one collector cycle. Expected: `/api/history?mint=<JUP>` shows rows for prices, pools, candles, trades, quotes and plans; the log has no error; the call counter matches the expected order of magnitude (first cycle with backfill ≈ 100–150 calls for JUP, a second cycle ≈ 6 per token).
- [ ] **Step 2:** Open the app in the preview and confirm pages render as before (commit 1 changes nothing visible).
- [ ] **Step 3:** Update the spec's Rollout section as described above. Commit:
  `git add -A -- . ':!node_modules' && git commit -m "Add the market history store, its collector and /api/history"`

### Task 7: Every entry point reads through the store

**Files:** Modify `server.js`, `lib/data.js`, `lib/pool-proof.js`, `lib/mcp-http.js`. Tests: `test/server.test.js`, existing suites.

**Produces:**
- `buildRuntime({ history, upstream } = {}) → { app, loaders }` exported from `server.js`: one `createHistoryData({ store: history, upstream })`, one `createLoaders`, passed to `createApp` (`loadMarket`, `loadQuote`, `loadLadder`, `loadInsights`), to Live Proof (`startPoolProof({ loaders: { loadMarket, loadTrades, loadQuote: loaders.loadTokenQuote } })`), to MCP (`createApp({ mcpLoaders })` → `handleMcp(…, options => createExitMcp({ ...options, ...mcpLoaders, loadProofRows }))`) and to the watch worker (`evaluate: plan => evaluateWatch(plan, { loadMarket, loadLadder, loadPlan: (mint, input) => buildExitPlan(mint, input, planDependencies) })`). The main block uses it. The collector keeps its own counted instance.
- `lib/data.js`: `readSnapshot`, `writeSnapshot`, `snapshotDir`, `MARKET_CACHE_DIR` removed. `getMarket` stays as the plain cached fetch for callers that inject nothing (the stdio MCP in `mcp.js`, unit tests).

- [ ] **Step 1:** Tests: `the running app answers the market from the store` (`buildRuntime` with `:memory:` store and a counting fake upstream: two `/api/market` calls → `fetchToken` called once, `summary` has candle rows) and `a 429 after a stored market answers with isSnapshot` through HTTP. Remove `MARKET_CACHE_DIR` from the spawn test's env.
- [ ] **Step 2:** run → fail (`buildRuntime` missing).
- [ ] **Step 3:** Implement the wiring and the removal.
- [ ] **Step 4:** `npm test` → pass.

### Task 8: The overview line and the docs

**Files:** Create `public/history-line.js`. Modify `public/app.js`, `public/app.html`, `README.md`, `docs/api-contract-v2.md`. Test: `test/history-line.test.js`.

**Produces:** `historyLine(summary, now = Date.now()) → string`:
- no price rows → `Not tracked yet — history starts now`
- else `History: <span> · <n> trades · <n> quotes`, numbers through `count()`, `<span>` from the earliest `first` of prices and trades: under 1 hour `under an hour`, under 48 hours `<n> hours`, else `<n> days`.

- [ ] **Step 1:** Tests for the four cases (`History: 12 days · 184,220 trades · 1,150 quotes` is one of them).
- [ ] **Step 2:** run → fail.
- [ ] **Step 3:** Implement; `public/app.html` gets `<p id="history-line" class="muted" hidden></p>` under the overview's tool list; `public/app.js` fetches `/api/history?mint=` with `api()` after a market loads and fills it, hiding it on any error.
- [ ] **Step 4:** README: module table rows for the three new files, `HISTORY_COLLECT`, the data-flow paragraph (requests answered from the store, freshness, 48-hour snapshot), `MARKET_CACHE_DIR` removed. `docs/api-contract-v2.md`: section 10, `GET /api/history?mint=` with the response shape of `summary`.
- [ ] **Step 5:** `npm test` → pass.

### Task 9: Verify commit 2 for real, then commit

- [ ] **Step 1:** Local run with the live key: open a preset market twice → the second load makes no CoinGecko call (collector off, call log or fake counter); Flow shows a full 24 hours after one backfilled cycle; the overview line reads `History: …`; no console errors.
- [ ] **Step 2:** `npm test`, then commit:
  `git add -A -- . ':!node_modules' && git commit -m "Answer market requests from the history store"`
- [ ] **Step 3:** Report to the owner; ask before any deploy (which also needs `HISTORY_COLLECT=1` in `/opt/exit-window/compose.yaml`) and before any push.
