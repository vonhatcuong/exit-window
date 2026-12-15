# Walkthrough

A guided tour of the JUP market in the web app. Screenshots of one observed session are in the [README](../README.md#screenshots).

1. Open the JUP scenario. Set the position to **$5,000** and participation to **5%**.
2. Read the P10 budget and the fit status for the 1h, 6h, 24h and 72h windows. Click a window to inspect the rolling chart.
3. Enable **Largest pool offline** and compare the new budget with the baseline. The pool list identifies the removed Solana pool and shows its observed volume share.
4. Click **Get Jupiter quote** for a separate immediate quote. Jupiter can route through pools or RFQ liquidity outside the historical model.
5. Download the JSON report to inspect the input candles, included pool accounts, scenario settings and calculated windows.
6. Select a horizon to see the **Exit decision** with the outage-adjusted P10 budget and the first tested window that fits both scenarios.
7. In **Exit Risk Replay**, set a deadline, a dollar loss budget, and costs in basis points. Compare the baseline and outage limits, inspect the hourly replay, then apply the outage limit to the position planner.
8. Copy the Market Page URL for any supported mint; each tool has its own address under it. Open **Exit Ladder** to get quotes near your position size and compare them with historical capacity.
9. Start an **Exit Watch** with your deadline and quote tolerance. The background check records changes in capacity or quote quality. When accounts are enabled you are already signed in, so the same watch history shows on another device. In a local browser-only setup, return in the same browser. You can issue a new read-only MCP key from the watch.
