# Market history store

Date: 04/12/2026 · Status: approved by the owner on 04/12/2026. Plan: `docs/superpowers/plans/2026-12-04-market-history-store.md`.

## Why

Today every page load asks CoinGecko and Jupiter directly. The server keeps the answer in memory for ten
minutes and one overwritten JSON file per token; nothing accumulates. SQLite only holds accounts, watches and
three days of Live Proof rows. The owner wants market data saved first and shown from the database, so that
history builds up and later work can mine it for patterns that drive routing decisions (when to sell, how to
slice, which hours and conditions to avoid).

Three kinds of data are lost for good unless they are saved when they happen: Jupiter quotes (slippage at a
point in time), our own model output (verdict, score, capacity — needed to compare forecast with outcome), and
trades and pool TVL beyond the window the API returns. That history is the part of the product nobody else
gets by calling the same API.

## Goals

- Market data the server fetches (price, pools, candles, trades, token and holder data, quotes) is written to
  SQLite, and requests are answered from SQLite.
- A background collector keeps a tracked set of tokens up to date when nobody is looking.
- Every exit plan the server computes is recorded, so forecasts can be scored against what happened.
- The CoinGecko quota is never exhausted by collection.
- It is visible, per token, how much history is stored.

Non-goals: the pattern analysis and the router changes themselves (next project; it reads this store), a
different database, backfilling further than CoinGecko returns, new models, new pages.

Not stored: wallet-report lookups (`/api/execution-report`) — they are about one person's wallet and stay
fetch-only — and the long-tail discovery pages (`/api/discover`), which are a ranking list, not a time series.

Anti-goals: a collector that takes the site down by spending the month's API credit; slower pages; showing old
data without saying how old it is.

## Approaches

1. **Record only.** Keep the fetch path and copy whatever passes through into SQLite. Smallest change, but the
   web still shows API responses, trades are only saved for tokens someone happens to open, and nothing gets
   cheaper. Rejected: it does not do what the owner asked.
2. **Store first (chosen).** One rule for every upstream call: if the stored copy is fresh, read it; if not,
   fetch what is missing, write it, then read it back. A collector applies the same rule on a timer. Trades are
   fetched as a delta since the last stored trade, so tracked tokens get full coverage and cost fewer calls
   than today's up to eleven pages per pool per insight build (eight for the full feed, three for the size-filtered
   large-trade feed).
3. **Separate collector service on Postgres/Timescale.** The right shape at scale, but it adds a database, a
   second process and a deployment to a single-container app eleven days before the deadline. Rejected.

## What is stored

One new file, `market-history.sqlite`, next to `watches.sqlite` in the `/data` volume (WAL, like the others).

| Data | Source | Fresh for | Kept |
|---|---|---|---|
| Tracked tokens: mint, symbol, why tracked, last requested, last collected | this server | — | forever |
| Token price | CoinGecko `tokens/:mint` | 10 min | forever, one per 10 min |
| Pool list with TVL and reported 24h volume | `tokens/:mint/pools` | 10 min | forever, one per pool per 10 min |
| Hourly candles per pool: volume, close | `pools/:pool/ohlcv/hour` | until the next hour closes | forever |
| Trades per pool: time, direction, USD value, token amounts, prices, transaction, wallet | `pools/:pool/trades/range` | 10 min, delta since the last stored trade | 90 days |
| Token info, top holders, top traders, holder chart | four `tokens/:mint/…` calls | 1 hour | 90 days, one per hour |
| Jupiter quotes: raw token amount, units, output, venues, and USD size and mark when known | Jupiter order | never reused (the ladder keeps its own 20 s cache) | forever |
| Exit plans: inputs, verdict, score, capacity, ladder, impact, timing, stampede, blockers, confidence | this server | — | forever, one per token, size and budget per 15 min |

Trades are deduplicated by transaction, direction and token amount. (The rule the code used within one response — transaction, direction, USD value — does not hold across fetches: measured on 04/12/2026, the provider re-priced 58 of about 78,000 stored swaps between fetches, which stored each twice.) Each pool
keeps one covered time range; a read inside that range is answered from the table, a read outside it fetches
the difference first. If a delta fetch hits its page cap before reaching the stored range, the gap is recorded
honestly: the covered range restarts at the oldest trade fetched, and the existing coverage note
("Covers the latest N trades, HH:MM–HH:MM UTC") reports it.

Large trades. Insights make a second, size-filtered trade call because the full feed cannot reach 24 hours on a
busy pool. When a pool's covered range spans the whole 24-hour window, both the full and the large-trade read
come from the table (the size filter is applied locally) and no upstream call is made. When it does not —
a token opened for the first time, or one that is not tracked — both upstream calls run as today; their rows are
stored, and only the full feed extends the covered range.

Backfill. When a token joins the tracked set, the collector fetches its last 24 hours of trades once, paced, up to
150 pages (about 100 calls for a JUP-sized token). From then on its covered range always spans 24 hours, so
tracked tokens show full-day flow instead of "the latest N trades".

Recorded at the lowest level. Quotes are recorded where every quote passes (`getQuoteForTokenAmount`), so Live
Proof's sell-back quotes are kept too. Live Proof's latest-trades rows are stored as trades without changing a
covered range; its selection logic is untouched.

The store replaces the per-token JSON snapshot files in `market-cache`.

## How requests use it

The model code does not change. `getMarket`, `getPoolTradesRange`, `getQuote` and the four slow token calls get
store-backed versions with the same signatures and return shapes, built once at startup and handed to every
entry point: HTTP routes, MCP, the watch worker and Live Proof.

- Fresh stored data is returned without an upstream call.
- Stale data triggers a fetch, a write, then a read from the store.
- Upstream failure behaves exactly as today, with the store in place of the JSON file: on a 429 or 502 the
  market is answered from stored data up to 48 hours old and flagged `isSnapshot`. That flag already turns the
  decision into "refresh data" (`public/decision.js`), puts watches in `data_unavailable` and makes the MCP
  sizing tools answer unknown. So old data is shown as history but never drives a verdict, a watch alert or a
  Blink transaction. Trades, token calls and quotes have no fallback: they fail as today.
- A token nobody tracks still works: the first request fetches, stores and answers, as today.

## Collector

Runs inside the server process, like the watch worker and Live Proof. Enabled with `HISTORY_COLLECT=1`
(production); off in tests and local runs unless set.

- Tracked set, at most 12 tokens, filled in this order: the three preset markets; tokens with active watches,
  most watches first, then most recently created; tokens requested in the last 7 days, most recent first.
  "Requested" means a plan, market or insights call that carried an account or API key (over HTTP or MCP). The
  public sample and unauthenticated Blink hits do not count, so nobody without an account can steer collection.
  In open mode (no accounts configured) every such call counts.
- Every 15 minutes, per tracked token: refresh price, pools and trades (delta), take three Jupiter quotes at
  fixed sizes ($1k, $10k, $100k) so slippage is comparable over time, and compute and record the standard plan
  ($5,000, 3% budget — the default settings), which quotes its own slice and reference size: about five Jupiter
  orders per token per cycle. Hourly: candles and the four slow token calls.
- Tokens are processed one after another with a pause between them, so collection never bursts.

Budget: about 6 CoinGecko calls per token per cycle plus 8 per hour, so 12 tokens cost roughly 9,300 calls a
day, about 280,000 a month of the 500,000 on the current key (497,938 remaining today, 500 per minute). The one-off
backfill of a newly tracked token is counted too. A daily counter stops collection at 11,000 collector calls
until midnight UTC; user requests are never blocked by it.

Storage: trades dominate. Measured on 04/12/2026 with a real collector cycle: the three presets' last 24 hours
were 65,393 trades (JUP 35,700 across four pools, JitoSOL 27,700, WIF 2,000) and took 32.7 MB, about 0.52 KB a
trade with its indexes. Trades are stored as columns, and pool, token and wallet addresses are stored once and
referenced by number (0.86 KB a trade before that). A JUP-sized token costs about 19 MB a day. The three presets are
about 1 GB a month and 3 GB at the 90-day limit; twelve JUP-sized tokens would be about 20 GB at the 90-day limit.
The volume has 47 GB free. A daily prune enforces the 90-day limits. At these rates a 15-minute
delta is one page per pool.

## Seeing it

- `GET /api/history?mint=` (account required): whether the token is tracked, and for each kind of data the row
  count and the first and last timestamp.
- One line on the token's overview page: "History: 12 days · 184,220 trades · 1,150 quotes", or "Not tracked
  yet — history starts now" on first open.
- README and `docs/api-contract-v2.md` describe the store, the collector, its environment variable and the
  endpoint.

## Rollout

Two commits, so history starts accumulating as early as possible:

1. Store, store-first loaders used by the collector only, collector, quote and plan recording for every entry
   point, request tracking, `/api/history`. Pages keep today's fetch path, so nothing visible changes and the
   collector is the first thing to run the store-first path in production. (Changed while planning: the first
   draft put user requests through the store in write-through mode in this commit.)
2. Every entry point answered from the store, snapshot files removed, the overview line, docs.

Each is deployed only with the owner's go-ahead. Rollback is the previous image; the new database file is
simply ignored by it.

## Risks

- The complimentary CoinGecko key belongs to the hackathon. If it stops, collection and live verdicts stop;
  what was stored stays in the database for analysis and is reported by `/api/history`.
- `/data` has no backup. The history becomes the asset, so a nightly `sqlite3 .backup` copy is worth adding
  after this lands (not in scope).
- Jupiter's unauthenticated quote endpoint is rate limited. The collector's orders are spaced out; on a 429 it
  skips quotes for that token in that cycle and continues.

## Left to the builder

Table and column names, indexes, whether the store-backed loaders live in `lib/data.js` or a new module, how the
plan JSON is trimmed (drop the embedded insights blob and action links), pause lengths between tokens, and test
structure. Tests use an in-memory database and injected upstream loaders and clock; `npm test` stays green.

## Calls made by Claude, not by the owner

Tracked-set rule and the cap of 12; the 15-minute cycle; the 90-day limit for trades and hourly snapshots;
fixed quote sizes; not storing wallet reports or discovery pages; not auto-tracking tokens from the long-tail
discovery list; the tracked-set order and what counts as a request; the one-off 24-hour backfill; and keeping
today's failure behaviour, so stored data never drives a verdict once it is stale.
