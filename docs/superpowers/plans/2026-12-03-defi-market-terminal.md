# DeFi market terminal implementation plan

**Goal** — Bring the approved dark, chart-led layout to Market Page and expose the existing MCP setup from each Exit Watch.

**Architecture** — Keep the current vanilla browser modules and API contracts. Reuse the two model scenarios for the shared chart and decision. Add a keyboard-accessible evidence tab list and use the existing watch key lifecycle.

**Checks**

- [x] Plot both scenarios on one scale and keep the position line. Drive a chart regression test with zero values and missing observations.
- [x] Put the market identity above the two-column terminal and Sign in in the header. Verify Capacity, Live quotes and Risk Replay, including keyboard navigation and existing direct links.
- [x] Show the same horizon in the plan, result and new watch draft. Verify that the draft survives a signed-out watch attempt and that only the header opens wallet sign-in.
- [x] Expose the MCP URL and read-only key from Exit Watch. Exercise key issue and rotation and check the existing access boundary.
- [x] Run the full Node suite and check desktop and narrow mobile layouts in Chromium.
