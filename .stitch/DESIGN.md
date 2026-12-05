# Design System: Exit Window — Obsidian Quant Terminal
**Project ID:** 16254280697352053279

## 1. Visual Theme & Atmosphere
Exit Window is an institutional Solana DeFi quantitative exit-planning and liquidity-risk terminal. Its aesthetic blends **precision minimalism**, **frosted glassmorphism**, and **hardware-grade dark layering** so quantitative traders, treasury managers, and bot operators can read high-density market telemetry, capacity bounds, and slippage curves without eye strain or visual noise.

Surfaces step through deliberate dark obsidian tonal layers separated by `1px` hairline slate borders and subtle `1px` top-edge inner sheens (`inset 0 1px 0 rgba(243, 242, 250, 0.06)`), accented by soft radial violet and emerald ambient lighting across the top canvas.

## 2. Color Palette & Roles
* **Deep Obsidian Canvas (`#0c0e16`):** Primary page background and recessed numeric/code input wells, anchoring high contrast for telemetry and charts.
* **Elevated Slate Panel (`#131622`):** Primary structural containers, workspace panels, tour bento cards, and sticky sidebar cards.
* **Raised Interactive Surface (`#1a1e2e`):** Hover states, secondary buttons, metric sub-tiles, segmented switcher tracks, and active table row highlights.
* **Hairline Slate Border (`#272c40`):** Crisp, low-contrast 1px structural dividers and card outlines (`#363c54` on form controls).
* **Crisp White (`#f3f2fa`):** Primary headlines, active values, and high-priority numerical readouts.
* **Soft Slate (`#c4c7da`):** Secondary body descriptions, navigation labels, and list copy.
* **Muted Slate (`#989db5`):** Axis ticks, timestamps, captions, and inactive metadata.
* **Electric Lavender (`#b6a2ff`, hover `#d0c2ff`):** Primary CTA fill (paired with `#110d1f` dark text for high contrast), active tool pill accents, focus rings (`0 0 0 3px rgba(182, 162, 255, 0.16)`), and primary brand highlight.
* **Emerald Mint (`#62dcad` / `#6ee7b7`):** Positive exit verdicts (`FITS`, `OPEN`), live mainnet status pulse, peak UTC timing windows, and healthy capacity bars.
* **Amber Caution (`#f5b971`):** Concentration warnings, outage capacity deltas, elevated sell pressure, and slippage alerts.
* **Coral Block (`#f87171`):** Blocked exit verdicts, avoid-hour warnings, stampede alerts, and error states.

## 3. Typography Rules
* **Display & Section Headlines — Space Grotesk (`600`–`700`):** Used on hero titles (`clamp(2.1rem, 4.6vw, 3.6rem)`), section headings, and panel titles with tight negative letter-spacing (`-0.025em` to `-0.05em`) for an engineered, institutional voice.
* **UI Body & Navigation — Inter (`400`–`650`):** Governs navigation links, explanatory copy, form labels, and table descriptions with clean `1.5` line height.
* **Financial Telemetry, Addresses & Code — JetBrains Mono (`400`–`700`):** Used for dollar capacities, BPS impacts, mint addresses, step badges (`01`–`08`), uppercase micro-labels (`0.6875rem`, `0.05em` tracking), and API/MCP snippets, always paired with `font-variant-numeric: tabular-nums` so columns align vertically without jitter.

## 4. Component Stylings
* **Buttons:** Gently rounded (`8px`) click targets (`42px`–`46px` standard height). Primary CTAs use Electric Lavender (`#b6a2ff`) with Deep Obsidian (`#110d1f`) text and a crisp inner highlight; secondary buttons use Raised Interactive (`#1a1e2e`) with Hairline Slate (`#272c40`) borders and subtle tactile press feedback (`translateY(1px)`).
* **Cards & Terminal Panels:** Elevated Slate (`#131622`) containers with gently rounded (`10px`–`14px`) corners, `1px` Hairline Slate border, `1px` top-edge inner sheen, and wide low-opacity ambient shadows on focal cards (Hero Live Card, Verdict Banner, Login Card, Methodology Modal).
* **Pills, Status Tags & Segmented Controls:** Full pill rounding (`9999px`) or compact `8px` segmented tracks (`#0c0e16` outer well with `#302642` / `#b6a2ff` active thumb). Semantic verdict/status badges pair a 12%–16% tinted background with matching hairline border and `JetBrains Mono` uppercase label (`FITS`, `OPEN`, `none blocking`).
* **Inputs, Presets & Dropdowns:** Recessed `#0c0e16` background with `#363c54` border, `8px` radius, `JetBrains Mono` tabular figures, and electric lavender focus glow. Quick position presets (`$1k`, `$5k`, `$25k`, `$100k`) sit directly under the position field as a 4-column monospace button strip. Custom `<select>` controls suppress native OS arrows and render a single crisp right-aligned chevron.
* **Data Tables & Charts:** High-density tabular rows with `1px` hairline dividers, uppercase tracked headers, subtle lavender row hover tint, circular SVG points (preserving aspect ratio), gradient area fills, and interactive keyboard/pointer hour inspection on the 24h UTC timing bar strip.

## 5. Layout Principles
* **Sticky Frosted Navigation & Tool Bar:** Topbar (`68px`, `rgba(12, 14, 22, 0.82)` with `backdrop-filter: blur(16px)`) and 8-tool segmented navigation stay anchored while scrolling; narrow viewports (`<= 640px`) apply a clean right-edge fade mask on horizontally scrollable nav links.
* **Asymmetric 2-Column Workspace:** Desktop (`>= 741px`) pairs a wide `2.05fr` main evidence column (Verdict Banner, side-by-side Exit Score gauge + 6 factor bars, Exit Blockers, 2-column Go Deeper launcher grid, charts, and Live Proof strip) with a sticky `1fr` (`>= 300px`) Exit Plan control sidebar.
* **Responsive Stacking:** Below `980px`, hero splits, tour cards, and 3-column strips collapse cleanly; below `740px`, the evidence column promotes above or stacks cleanly with zero horizontal document overflow down to `300px`–`375px`.
