# Live pool proof implementation plan

**Goal** — Show how an observed Solana purchase would look under an immediate Jupiter quote and under Exit Window's historical liquidity scenarios, then collect new observations for that same token amount.

- [x] Reuse the supported USDC pools and read their indexed swaps. Select a recent eligible USDC-to-token purchase and keep the sample fixed for 24 hours.
- [x] Quote the sampled token amount and reuse the existing assessment model. Keep a missing quote independent of the capacity decision.
- [x] Keep a bounded SQLite history and a public board for the sampled checks. Show source transaction, check time, market data time and methods.
- [x] Verify source filtering, stable sample windows, missing data, persistence and a real upstream scan without a trade or wallet prompt.
