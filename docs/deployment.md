# Deployment and operations

Use a Node.js 24 web service with `npm ci` as the install command and `npm start` as the start command. The server honors `PORT` and binds to `0.0.0.0`. Configure CoinGecko and Jupiter credentials as server secrets. To expose MCP remotely, serve `/mcp` over HTTPS and configure `MCP_BEARER_TOKEN` in the service.

Exit Watch uses SQLite and a background worker inside the Node service. Set `WATCH_DB_PATH` on a persistent volume to retain plans and history across deployments. The market history store, `market-history.sqlite`, is kept in the same directory. Set `HISTORY_COLLECT=1` to run the collector: every 15 minutes it refreshes up to 12 tokens (the built-in markets, then watched tokens, then tokens requested with an account in the last 7 days), records Jupiter quotes at $1,000, $10,000 and $100,000 and a standard exit plan, and stops for the day once it has counted 11,000 CoinGecko calls. The collector also prunes: trades and hourly snapshots are kept for 90 days, everything else for good; a token as busy as JUP adds about 19 MB a day. `GET /api/history?mint=` reports what is stored for a token. A key issued by a watch can authenticate its scoped `/mcp` connection over HTTPS. Use the global MCP bearer for the general tools.

## Abuse limits

- `/api/*` and `/watch*` are rate limited per client address with a token bucket of 30 requests that refills at 30 per minute. Excess requests get `429` with a `Retry-After` header. The client address is the first entry of `x-forwarded-for`, which Caddy sets to the connecting peer; behind any other proxy, make sure it overwrites that header rather than trusting the client's value.
- `/api/quote` and `/api/ladder` round the requested size to three significant figures before quoting, so one position is one cache key. The response reports the quoted size.
- A malformed request target answers `400`; unexpected failures answer `500`; neither ends the process, and unhandled promise rejections are logged instead of exiting.
- Watches are limited to 5 active per owner, 10 per client address and 50 per server. A watch stops automatically after 7 days without activity; opening its Market Page or issuing a new key counts as activity. Stopped watches keep their history but their MCP key is revoked.

Set `POOL_PROOF_ENABLED=1` to run Live Proof at `/live-proof`. It samples public purchases from the built-in markets' tracked token/USDC pools and checks each sampled amount for 24 hours. The worker stores three days of observations in `pool-proof.sqlite` beside the watch database. The page lists the latest 120 checks.

## Accounts

Setting the Supabase variables turns sign-in on for the whole app: the pages under `/app` and the data API then need an account, while the landing page, `/bots`, `/live-proof`, `/api/sample` and the Blink stay open. Leave the variables unset to run open.

To enable Sign in with Solana, enable the Web3 Wallet provider in Supabase Auth. The wallet signs a message for the sign-in page, and Supabase accepts it only when both `https://example.com/login` and `https://example.com/` pass its redirect check: set the project's Site URL to the deployed host, or add `https://example.com/**` to the Redirect URLs. Configure `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_SITE_URL` in the Node service. [Supabase Web3 setup](https://supabase.com/docs/guides/auth/auth-web3)

Existing browser watches can be imported after sign-in on the same hostname. Watch data, scoped MCP keys, plan defaults and API key hashes are stored in SQLite (`WATCH_DB_PATH`). An account holds up to five active API keys; a key is shown once, reads and plans on the REST API and `/mcp`, and cannot create keys or change settings.

## CI/CD

[`.github/workflows/ci-cd.yml`](../.github/workflows/ci-cd.yml) builds the app and runs the test suite on every push and pull request. A push to `main` that passes also deploys: the workflow streams the commit to the production host over SSH, [`scripts/deploy.sh`](../scripts/deploy.sh) builds the image tagged with the short commit hash (the tests run inside the build) and restarts the container, and a final step checks that the live site answers. The workflow reads `DEPLOY_SSH_KEY`, `DEPLOY_KNOWN_HOSTS`, `DEPLOY_HOST`, `DEPLOY_PORT` and `DEPLOY_USER` from repository secrets.

