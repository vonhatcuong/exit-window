# Long Tail submission pack

Text for each field of the Superteam submission form, a three-minute demo script and the state of the checklist. Numbers marked *as of Dec 15, 2026* come from the live app and move with the market.

## Form fields

**Link to your submission**
The live app: https://exit-window.ahaform.tech (landing, `/live-proof`, `/kols`, `/radar`, `/bots` and the public API open without an account).

**Public GitHub repository**
https://github.com/vonhatcuong/exit-window

**Project name and one-line pitch**
Exit Window: know your exit before you enter. It tells Solana bot traders how much of a long-tail token they can actually sell on a slow day, what the exit will cost, and what breaks when the biggest pool disappears.

**What role does CoinGecko API play in your project?**
CoinGecko's on-chain API is the data layer under every number in the app. Hourly and minute pool OHLCV give the 28-day liquidity baseline, the P10 exit capacity per hour and the reference price for each scored sell. Trades by Pool and Past 24 Hour Trades give buy and sell flow, the largest sells and the impact regression. Token Info, Top Token Holders and the holders chart give trust score, holder concentration, mint and freeze authority and the 7-day holder trend. Top Traders, Trades by Wallet and Megafilter give top-trader sell dominance, the wallet execution report and token discovery. Twelve endpoints in total, listed in `docs/data-sources.md`. Nothing is passed through: the capacity model, the impact coefficient, the UTC timing profile, the stampede detector and the 0-100 Exit Score are computed from them with documented formulas. Responses are stored in SQLite first and every page, API route and MCP tool reads from the store, so a repeat view costs no CoinGecko calls and history builds up for later analysis. The footer links to CoinGecko and every API response carries an `attribution` field.

**How does your project use Solana?**
Exit Window analyses real swaps on Solana mainnet pools, checking each side by its SPL mint. Jupiter Swap V2 quotes size the slice ladder and re-check a sell-back for every sampled purchase in Live Proof (every five minutes). `/actions/exit` is a Solana Action (Blink): it builds an unsigned swap for one slice and the user signs it in their own wallet; Exit Window never holds keys or submits transactions. The wallet execution report scores any wallet's real past sells against the pool price at the same minute, and accounts use Sign in with Solana (a wallet signature) through Supabase.

**Team members' X handles**
To be filled in by the team.

**Any feedback on building with CoinGecko API?**
The Analyst endpoints made this project possible: `trades/range`, top traders, holders chart and wallet trades turned a recent-trades view into a 24-hour picture. Things we hit while building:
- The same swap can come back with a different `volume_in_usd` on a later fetch, and a swap is sometimes indexed twice. In the history store we dedupe on token amount (58 duplicates in about 78,000 trades).
- The public trades feed covers minutes on busy pools, not a day, so the window it proves complete has to be reported instead of assumed.
- `trades/range` caps pages per request, so a full 24 hours on a busy pool needs several pages. A documented page limit and a cursor would help.
- A rate limit answers 429; a `Retry-After` header would let a client back off precisely instead of guessing.

**Anything else?**
The track lens is "are the numbers right and is the risk handled", so the app prefers saying "unknown" to guessing: a token with under 28 days of hourly history shows no P10 and a "tight" verdict rather than an invented limit. Live Proof checks the forecast against reality: *as of Dec 15, 2026*, 129 of 134 "safe to sell" checks received a Jupiter sell-back quote within 1% of the mark (96%) across 240 live checks on 10 tokens. The landing page marks its worked examples as examples. Everything was built from Dec 3, 2026 (first commit `5c925c1`), with 176 passing tests and CI on every push. Agents can use the same data through the MCP server (`docs/mcp.md`).

## Demo script (about 2:40)

Record the live app at 1080p. Use public pages for most of it and sign in with a wallet once.

| Time | On screen | Say |
| --- | --- | --- |
| 0:00-0:15 | Landing page hero | Exit Window answers one question before a bot trades a long-tail token: how much can I sell on a slow day, and what does it cost? |
| 0:15-0:30 | Scroll to the proof section | The first tabs are worked examples with sample numbers. The Live checks tab is real. |
| 0:30-1:10 | `/app`, sign in with a Solana wallet, open JUP | The verdict comes from 28 days of CoinGecko hourly pool volume. Here is the P10 capacity, the best UTC hours and the Exit Score with each reason. |
| 1:10-1:35 | Toggle the largest pool off | Same position with the biggest pool removed. If capacity drops below the position, the verdict says so. |
| 1:35-1:55 | Slice ladder | Live Jupiter quotes size each slice, so the plan shows what splitting saves over one swap. |
| 1:55-2:15 | `/live-proof` | Every five minutes real purchases are re-checked against a live Jupiter sell-back. This is how the forecast is held to account. |
| 2:15-2:30 | `/bots` and the Blink | The same plan is an API, an MCP tool and a Solana Action that the user signs. Exit Window never holds keys. |
| 2:30-2:40 | `/kols` or the footer | Data by CoinGecko and Jupiter. Open source, 176 tests. |

## Tweet draft

> Built Exit Window for the @coingecko_api x @superteam Long Tail track: know how much of a Solana long-tail token you can actually sell on a slow day, what it costs, and what happens if the biggest pool leaves. 12 CoinGecko on-chain endpoints, live Jupiter quotes, MCP + Blink for bots. Demo: <video link> Live: https://exit-window.ahaform.tech

## Checklist

- [x] Public repository, no keys in the tree or in history (secret scan of all commits)
- [x] README with setup steps, `.env.example`, "How CoinGecko API is used", "How Solana is used", screenshots and the build period
- [x] CoinGecko attribution with a link in the footer
- [x] Live app answering on `https://exit-window.ahaform.tech`
- [x] `exit-window.ahaform.tech` points at the server with a valid certificate, so Blink links and share cards resolve
- [ ] Record and upload the demo video (three minutes at most, viewable by anyone)
- [ ] Post the tweet tagging @coingecko_api and @superteam and copy its link
- [ ] Fill in the form, tick the confirmation and submit by 06:59 Vietnam time on Dec 16, 2026 (Dec 15, 23:59 UTC)

Results are scheduled for Dec 22. [Track listing](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/)
