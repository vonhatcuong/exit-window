import { useState } from 'react';
import { Activity, ArrowLeftRight, Database, Maximize2, Pause, Play } from 'lucide-react';
import { BOT_LOGOS } from '@/lib/markets';
import { cn } from '@/lib/utils';

type ScenarioId = 'safe' | 'split' | 'outage';
type TelemetryTone = 'normal' | 'warn' | 'alert';

interface ScenarioSpec {
  id: ScenarioId;
  label: string;
  dotClass: string;
  pools: { text: string; tone: TelemetryTone };
  jupiter: { text: string; tone: TelemetryTone };
  helius: { text: string; tone: TelemetryTone };
  degradedPools: boolean;
  replay: string;
  outage: string;
  sizer: string;
  badge: string;
  verdict: string;
  windowLabel: string;
  agentStates: [string, string, string, string, string, string];
}

const SCENARIOS: Record<ScenarioId, ScenarioSpec> = {
  safe: {
    id: 'safe',
    label: 'JUP · Safe',
    dotClass: 'bg-[#22c55e]',
    pools: { text: '$316K TVL', tone: 'normal' },
    jupiter: { text: 'Quote 0.8%', tone: 'normal' },
    helius: { text: 'Top-10 64%', tone: 'normal' },
    degradedPools: false,
    replay: '24h room: $31,033',
    outage: 'Top pool drop: -18%',
    sizer: 'Max slip ≤ 0.24%',
    badge: 'Safe to sell',
    verdict: 'Score 89/100 · Split into 4 × $1,250',
    windowLabel: '14–17 UTC',
    agentStates: [
      'Armed · 4 chunks',
      'Streaming',
      'Tool ready',
      'Connected',
      'Polling 5s',
      'Listening',
    ],
  },
  split: {
    id: 'split',
    label: 'WIF · Split',
    dotClass: 'bg-[#f59e0b]',
    pools: { text: '$184K TVL', tone: 'warn' },
    jupiter: { text: 'Quote 2.1%', tone: 'warn' },
    helius: { text: 'Top-10 71%', tone: 'warn' },
    degradedPools: false,
    replay: '24h room: $14,200',
    outage: 'Top pool drop: -34%',
    sizer: 'Max slip ≤ 0.65%',
    badge: 'Split required',
    verdict: 'Score 72/100 · Split into 8 × $625',
    windowLabel: '13–16 UTC',
    agentStates: [
      'TWAP · 8 chunks',
      'Alert sent',
      'Split plan',
      'Connected',
      'Polling 2s',
      'Queued',
    ],
  },
  outage: {
    id: 'outage',
    label: 'Pool Outage',
    dotClass: 'bg-[#ef4444]',
    pools: { text: 'Orca Offline', tone: 'alert' },
    jupiter: { text: 'Quote 4.6%', tone: 'alert' },
    helius: { text: 'Whale Sell!', tone: 'alert' },
    degradedPools: true,
    replay: '24h room: $6,840',
    outage: 'Failover: Raydium',
    sizer: 'Max slip ≤ 1.40%',
    badge: 'Caution · Reroute',
    verdict: 'Score 51/100 · Pause 20m or 6 × $450',
    windowLabel: 'Hold window',
    agentStates: [
      'Paused · Safe',
      'Outage alert',
      'Reroute MCP',
      'Guard active',
      'Backoff 15s',
      'Triggered',
    ],
  },
};

const AGENT_META: Array<{
  name: string;
  protocol: string;
  iconBg: string;
}> = [
  { name: 'OpenClaw', protocol: 'MCP', iconBg: 'bg-[#dbeafe] border-[#bfdbfe]' },
  { name: 'Muse', protocol: 'Webhook', iconBg: 'bg-[#dcfce7] border-[#bbf7d0]' },
  { name: 'Claude', protocol: 'MCP', iconBg: 'bg-[#f5ebe0] border-[#e7d3be]' },
  { name: 'Cursor', protocol: 'MCP', iconBg: 'bg-[#e6ebf2] border-white/30' },
  { name: 'Codex', protocol: 'REST', iconBg: 'bg-[#e6ebf2] border-white/30' },
  { name: 'Manus', protocol: 'Webhook', iconBg: 'bg-[#e6ebf2] border-white/30' },
];

const TELEMETRY_TONE_CLASS: Record<TelemetryTone, string> = {
  normal: 'border-[#3b82f6]/25 bg-[#3b82f6]/10 text-[#93c5fd]',
  warn: 'border-[#f59e0b]/30 bg-[#f59e0b]/12 text-[#fcd34d]',
  alert: 'border-[#ef4444]/35 bg-[#ef4444]/15 text-[#fca5a5]',
};

const INGEST_PATHS = [
  { d: 'M100,0 C100,28 240,22 270,52', delayClass: '' },
  { d: 'M300,0 L300,52', delayClass: 'ew-delay-1' },
  { d: 'M500,0 C500,28 360,22 330,52', delayClass: 'ew-delay-2' },
];

const FANOUT_PATHS = [
  { d: 'M270,0 C240,34 100,32 100,68', delayClass: '' },
  { d: 'M300,0 L300,68', delayClass: 'ew-delay-1' },
  { d: 'M330,0 C360,34 500,32 500,68', delayClass: 'ew-delay-2' },
];

/**
 * Animated 3-stage Solana liquidity pipeline diagram showing live market feeds
 * flowing into the Exit Window Engine and dispatching verdicts to bots & AI agents.
 */
export function BotPipelineFlow() {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('safe');
  const [paused, setPaused] = useState(false);

  const scenario = SCENARIOS[scenarioId];

  return (
    <div
      data-scenario={scenario.id}
      className={cn(
        'ew-pipeline-card overflow-hidden rounded-[12px] border border-[#1d2433] bg-[#0e121d] shadow-[0_20px_48px_rgba(4,8,18,0.55)]',
        paused && 'is-paused',
      )}
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#1d2433] bg-[#141a28] px-3.5 py-2.5">
        <div className="inline-flex items-center gap-2 font-mono text-[10.5px] font-medium tracking-[0.03em] text-[#e6ebf2]">
          <span className="ew-live-dot h-2 w-2 shrink-0 rounded-full" aria-hidden="true" />
          <span>EXAMPLE FLOW</span>
          <span className="font-normal text-[#6b7587]">· SAMPLE NUMBERS</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Pipeline scenario"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-[7px] border border-[#1d2433] bg-[#101523] p-0.5"
          >
            {(Object.keys(SCENARIOS) as ScenarioId[]).map((key) => {
              const item = SCENARIOS[key];
              const active = scenarioId === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setScenarioId(key)}
                  className={cn(
                    'inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-[5px] px-2 font-mono text-[10.5px] font-medium transition-colors',
                    active ? 'bg-[#1d2534] text-white' : 'text-[#8a93a4] hover:text-[#e6ebf2]',
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', item.dotClass)} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setPaused((prev) => !prev)}
            title={paused ? 'Resume pipeline animation' : 'Pause pipeline animation'}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[6px] border border-[#2f3746] bg-[#101625] px-2.5 font-mono text-[10px] font-medium text-[#8a93a4] transition-colors hover:border-[#3b82f6] hover:text-[#e6ebf2]"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
            <span>{paused ? 'Play' : 'Pause'}</span>
          </button>
        </div>
      </div>

      {/* Architectural Grid Body */}
      <div className="ew-pipeline-grid-bg flex flex-col p-3.5 sm:p-4">
        {/* Stage 1: Ingest — Live Solana Feeds */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6b7587]">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border border-[#2f3746] bg-[#1d2534] text-[9.5px] text-[#e6ebf2]">
              1
            </span>
            Ingest — Live Solana Feeds
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[#8a93a4]">400ms slot ticks</span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {/* Feed 1: Solana Pools */}
          <div
            className={cn(
              'flex flex-col gap-1.5 rounded-[10px] border p-2.5 transition-colors',
              scenario.degradedPools
                ? 'border-[#ef4444]/45 bg-[#ef4444]/[0.06]'
                : 'border-[#1d2433] bg-[#121827] hover:border-[#2f3746] hover:bg-[#141a28]',
            )}
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#2f3746] bg-[#1d2534] text-[#e6ebf2]">
                <Database className="h-3.5 w-3.5" />
              </div>
              <span
                className={cn(
                  'whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                  TELEMETRY_TONE_CLASS[scenario.pools.tone],
                )}
              >
                {scenario.pools.text}
              </span>
            </div>
            <div>
              <div className="text-xs font-semibold leading-tight tracking-[-0.01em] text-[#e6ebf2]">
                Solana Pools
              </div>
              <div className="mt-0.5 font-mono text-[9.5px] leading-snug text-[#8a93a4]">
                Orca · Raydium · Meteora · ZeroFi
              </div>
            </div>
          </div>

          {/* Feed 2: Jupiter Quotes */}
          <div className="flex flex-col gap-1.5 rounded-[10px] border border-[#1d2433] bg-[#121827] p-2.5 transition-colors hover:border-[#2f3746] hover:bg-[#141a28]">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#2f3746] bg-[#1d2534] text-[#e6ebf2]">
                <ArrowLeftRight className="h-3.5 w-3.5" />
              </div>
              <span
                className={cn(
                  'whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                  TELEMETRY_TONE_CLASS[scenario.jupiter.tone],
                )}
              >
                {scenario.jupiter.text}
              </span>
            </div>
            <div>
              <div className="text-xs font-semibold leading-tight tracking-[-0.01em] text-[#e6ebf2]">
                Jupiter Quotes
              </div>
              <div className="mt-0.5 font-mono text-[9.5px] leading-snug text-[#8a93a4]">
                v6 Route · Depth &amp; Slippage
              </div>
            </div>
          </div>

          {/* Feed 3: Helius Whale Feed */}
          <div className="flex flex-col gap-1.5 rounded-[10px] border border-[#1d2433] bg-[#121827] p-2.5 transition-colors hover:border-[#2f3746] hover:bg-[#141a28]">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[6px] border border-[#2f3746] bg-[#1d2534] text-[#e6ebf2]">
                <Activity className="h-3.5 w-3.5" />
              </div>
              <span
                className={cn(
                  'whitespace-nowrap rounded-[4px] border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                  TELEMETRY_TONE_CLASS[scenario.helius.tone],
                )}
              >
                {scenario.helius.text}
              </span>
            </div>
            <div>
              <div className="text-xs font-semibold leading-tight tracking-[-0.01em] text-[#e6ebf2]">
                Helius Whale Feed
              </div>
              <div className="mt-0.5 font-mono text-[9.5px] leading-snug text-[#8a93a4]">
                Geyser · Holder Concentration
              </div>
            </div>
          </div>
        </div>

        {/* Animated Conduits: Stage 1 -> Stage 2 */}
        <div className="relative flex h-11 w-full items-center justify-center sm:h-[52px]" aria-hidden="true">
          <svg className="absolute inset-0 block h-full w-full overflow-visible" viewBox="0 0 600 52" preserveAspectRatio="none">
            {INGEST_PATHS.map((p, idx) => (
              <g key={idx}>
                <path className="ew-track-base" d={p.d} />
                <path className={cn('ew-track-flow', p.delayClass)} d={p.d} />
                <path className={cn('ew-track-packet', p.delayClass)} d={p.d} pathLength={100} />
              </g>
            ))}
          </svg>
          <span className="relative z-10 whitespace-nowrap rounded-full border border-[#2f3746] bg-[#101523] px-2.5 py-0.5 font-mono text-[9.5px] font-medium text-[#8a93a4] shadow-sm">
            Pool ticks &amp; quotes
          </span>
        </div>

        {/* Stage 2: Compute — Exit Window Engine */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6b7587]">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border border-[#2f3746] bg-[#1d2534] text-[9.5px] text-[#e6ebf2]">
              2
            </span>
            Compute — Exit Window Engine
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[#8a93a4]">Deterministic verdict</span>
        </div>

        <section
          aria-label="Exit Window Engine"
          className="ew-engine-hub flex flex-col gap-3 rounded-[12px] border bg-gradient-to-b from-[#131a2b] to-[#0f1524] p-3.5 transition-all"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-[#3b82f6]/35 bg-[#3b82f6]/15 text-white">
                <Maximize2 className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="text-[13.5px] font-semibold tracking-[-0.015em] text-white">
                  Exit Window Engine
                </div>
                <div className="font-mono text-[10px] text-[#8a93a4]">
                  Liquidity replay · stress simulation · chunk sizer
                </div>
              </div>
            </div>
            <div className="rounded-[5px] border border-[#1d2433] bg-[#101523] px-2 py-1 font-mono text-[10px] text-[#8a93a4]">
              Eval <strong className="font-medium text-[#e6ebf2]">42ms</strong>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="flex flex-col gap-0.5 rounded-[8px] border border-[#1d2433] bg-[#0e121d] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6ebf2]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3b82f6]" />
                <span>28d Slow-Day Replay</span>
              </div>
              <div className="font-mono text-[10px] text-[#8a93a4]">{scenario.replay}</div>
            </div>

            <div className="flex flex-col gap-0.5 rounded-[8px] border border-[#1d2433] bg-[#0e121d] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6ebf2]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3b82f6]" />
                <span>Outage Stress Test</span>
              </div>
              <div className="font-mono text-[10px] text-[#8a93a4]">{scenario.outage}</div>
            </div>

            <div className="flex flex-col gap-0.5 rounded-[8px] border border-[#1d2433] bg-[#0e121d] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#e6ebf2]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#3b82f6]" />
                <span>Split Sizer</span>
              </div>
              <div className="font-mono text-[10px] text-[#8a93a4]">{scenario.sizer}</div>
            </div>
          </div>

          <div className="ew-verdict-strip flex flex-wrap items-center justify-between gap-2 rounded-[8px] border bg-[#0c101b]/80 px-3 py-2 transition-colors">
            <div className="flex flex-wrap items-center gap-2">
              <span className="ew-verdict-badge inline-flex items-center rounded-[5px] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.04em]">
                {scenario.badge}
              </span>
              <span className="font-mono text-[11px] font-medium text-[#e6ebf2]">
                {scenario.verdict}
              </span>
            </div>
            <span className="font-mono text-[10px] text-[#6b7587]">{scenario.windowLabel}</span>
          </div>
        </section>

        {/* Animated Fan-out Conduits: Stage 2 -> Stage 3 */}
        <div className="relative flex h-14 w-full items-center justify-center sm:h-[68px]" aria-hidden="true">
          <svg className="absolute inset-0 block h-full w-full overflow-visible" viewBox="0 0 600 68" preserveAspectRatio="none">
            {FANOUT_PATHS.map((p, idx) => (
              <g key={idx}>
                <path className="ew-track-base" d={p.d} />
                <path className={cn('ew-track-flow ew-verdict-flow', p.delayClass)} d={p.d} />
                <path
                  className={cn('ew-track-packet ew-verdict-packet', p.delayClass)}
                  d={p.d}
                  pathLength={100}
                />
              </g>
            ))}
          </svg>
          <div className="relative z-10 inline-flex max-w-[calc(100%-16px)] flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 rounded-[12px] border border-[#2f3746] bg-[#0e121d] px-3 py-1 font-mono text-[9.5px] font-medium text-[#e6ebf2] shadow-[0_4px_16px_rgba(7,11,22,0.7)] sm:rounded-full">
            <span className="text-[#93c5fd]">MCP Server</span>
            <span className="text-[#4b5565]">·</span>
            <span>REST API</span>
            <span className="text-[#4b5565]">·</span>
            <span>Webhooks</span>
            <span className="text-[#4b5565]">·</span>
            <span>Solana Blinks</span>
          </div>
        </div>

        {/* Stage 3: Execute & Alert — Trading Bots & AI Agents */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#6b7587]">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-[4px] border border-[#2f3746] bg-[#1d2534] text-[9.5px] text-[#e6ebf2]">
              3
            </span>
            Execute &amp; Alert — Trading Bots &amp; AI Agents
          </span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[10px] text-[#8a93a4]">6 integrations</span>
        </div>

        <div className="grid grid-cols-1 gap-2 min-[430px]:grid-cols-2 sm:grid-cols-3">
          {AGENT_META.map((agent, idx) => {
            const botAsset = BOT_LOGOS.find((b) => b.name === agent.name);
            return (
              <div
                key={agent.name}
                className="ew-agent-card flex min-w-0 items-center gap-2.5 rounded-[10px] border border-[#1d2433] bg-[#121827] px-2.5 py-2.5 transition-all hover:-translate-y-px hover:border-[#2f3746] hover:bg-[#141a28]"
              >
                <div
                  className={cn(
                    'flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[7px] border p-1',
                    agent.iconBg,
                  )}
                >
                  {botAsset ? (
                    <img
                      src={botAsset.src}
                      alt={agent.name}
                      className="h-[18px] w-[18px] object-contain"
                    />
                  ) : (
                    <span className="font-mono text-xs font-semibold text-[#0c101b]">
                      {agent.name.slice(0, 1)}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-xs font-semibold tracking-[-0.01em] text-[#e6ebf2]">
                      {agent.name}
                    </span>
                    <span className="shrink-0 rounded-[4px] border border-[#2f3746] bg-[#1d2534] px-1.5 py-[1px] font-mono text-[9px] font-medium text-[#8a93a4]">
                      {agent.protocol}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 font-mono text-[9.5px] text-[#8a93a4]">
                    <span className="ew-status-pulse h-1.5 w-1.5 shrink-0 rounded-full" />
                    <span className="truncate">{scenario.agentStates[idx]}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1d2433] bg-[#071120] px-3.5 py-2 font-mono text-[10px] text-[#8a93a4]">
        <span>Read-only · Non-custodial · Signed payloads</span>
        <span>JSON / MCP v1</span>
      </div>
    </div>
  );
}
