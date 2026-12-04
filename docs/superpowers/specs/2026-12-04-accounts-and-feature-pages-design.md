# Accounts, landing page and one page per feature

Date: 04/12/2026 · Status: built on `integrate/insights-ux`, awaiting the owner's review before production.

## Why

Exit Window grew into one long market page that mixes eight tools, and a home page that is half marketing and
half tool. The owner asked for three things: each feature clearly separated, a public landing page that
explains the product, and feature pages that require login, plus user settings.

## Goals

- A public landing page that shows what the product does with a live, read-only sample.
- Every feature has its own page, URL, title and nav entry.
- Feature pages and the APIs behind them need an account.
- User settings that change how the product behaves, and API keys so bots keep working once the API is gated.

Non-goals: new models, new CoinGecko calls, email or social login, team accounts, billing.

Anti-goal: a gate that only hides HTML. If the pages need login, the data behind them does too.

## Approaches

1. **Client-side gate only.** Pages redirect when there is no session; APIs stay open. Cheapest, but anyone
   can curl the data, so the gate is cosmetic. Rejected.
2. **Cookie session.** The server sets an HttpOnly cookie after sign-in and redirects page requests itself.
   Strongest page gate, but adds CSRF handling and a second session lifetime next to Supabase's. Too much
   machinery for static shells that hold no data.
3. **Bearer gate on the API, client redirect on the shell (chosen).** The existing Supabase session token
   already travels as `Authorization: Bearer`. The server refuses protected API routes without a valid session
   or API key; the static shells carry no data and redirect to `/login` on their own. Bots get API keys,
   because a browser session token expires hourly.

## Routes

Public: `/` landing, `/login`, `/live-proof`, `/bots` (integration guide), `/actions.json`, `/actions/exit`
(the Blink spec requires open access), static assets.

Login required (`/app…`):

| Page | URL |
|---|---|
| Markets (pick a token, start a plan) | `/app` |
| Overview: verdict, Exit Score, exit risk, blockers | `/app/markets/:mint` |
| Capacity: now / P10 / outage, history chart, pools | `/app/markets/:mint/capacity` |
| Timing: P10 by UTC hour, best windows | `/app/markets/:mint/timing` |
| Impact: realized impact curve with its 95% bound | `/app/markets/:mint/impact` |
| Flow: flow, large trades, stampede, traders, holders | `/app/markets/:mint/flow` |
| Execute: Jupiter quote, Exit Ladder, Blink | `/app/markets/:mint/execute` |
| Risk Replay: size a position to a loss budget | `/app/markets/:mint/replay` |
| Exit Watch: webhook and MCP watch | `/app/markets/:mint/watch` |
| Wallet report | `/app/wallet` |
| Settings | `/app/settings` |

Old links redirect: `/markets/:mint` → `/app/markets/:mint`, `/wallet` → `/app/wallet` (query kept).

The eight market pages share one document and one data load. The feature in the URL decides which panels
show; switching feature does not refetch. This keeps CoinGecko usage flat and the split low-risk.

## Server

- `authenticate(authorization)` returns `{ owner, via: 'session' | 'key' }` or null. `owner` is the same hash
  watches already use, so a key and a browser session of one account see the same watches.
- Public API: `/api/auth/config`, `/api/live-proof`, `/api/sample`. Everything else under `/api/` answers 401
  without a valid credential when accounts are configured.
- **Open mode:** when Supabase is not configured (local development, tests) the gate is off and the account
  routes answer 503. Production has Supabase configured, so the gate is on there.
- `GET /api/sample?mint=` returns the exit plan for a preset market at $5,000. Only the three presets are
  accepted; it feeds the landing page.
- `GET/PUT /api/settings`, `GET/POST /api/keys`, `POST /api/keys/:id/revoke`: session only. An API key cannot
  mint or revoke keys.
- API keys: `ew_live_` + 32 random bytes, stored as SHA-256, shown once, five active keys per account,
  `lastUsedAt` kept to the minute. Accepted on the REST API and on `/mcp`.
- Settings: `defaultSizeUsd` (100–10M, default 5,000), `maxLossPct` (0.5–20, default 3), `participationPct`
  (1–20, default 5), `horizonHours` (1/6/24/72, default 24), `webhookUrl` (https or empty).

## Client

- `session.js`: loads `/api/auth/config`, restores the Supabase session, redirects to `/login?next=` when a
  gated page has none, adds the bearer header to API calls, and drives the account menu.
- Settings prefill the position, participation, deadline and webhook URL, and send `maxLossPct` with the plan.

## Calls made by the builder (owner may overturn)

- `/bots` and `/live-proof` stay public: they are documentation and evidence, not tools.
- Sign-in stays Solana-wallet only. A judge without a wallet sees the landing page with the live sample, the
  integration guide and Live Proof, but not the app.
- The page gate is client-side; the data gate is server-side.

## Verification

Server gate, keys and settings by `node --test`; pages in the browser signed-out against a server with
Supabase configured, and in open mode for the feature pages. A real wallet sign-in cannot be automated here
and is the owner's check.
