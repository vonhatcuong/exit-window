import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Send, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { formatUsd, shortAddr } from '@/lib/markets';

export type SharePayload =
  | {
      kind: 'kol';
      name: string;
      handle: string;
      wallet: string;
      days: number;
      sells: number;
      soldUsd: number;
      hiddenCostUsd: number;
      hiddenCostPct: number | null;
      ladderSavingsUsd: number;
      worstHiddenCostUsd?: number | null;
      worstTx?: string | null;
    }
  | {
      kind: 'wallet';
      wallet: string;
      days: number;
      sells: number;
      soldUsd: number;
      hiddenCostUsd: number;
      hiddenCostPct: number | null;
      ladderSavingsUsd: number;
    }
  | {
      kind: 'market';
      symbol: string;
      name: string;
      mint: string;
      sizeUsd: number;
      verdictLabel: string;
      scoreValue: number | null;
      safeLimitUsd: number | null;
      bestHours: string;
      simulateOutage: boolean;
      slicesCount: number;
      recommendedSliceUsd: number | null;
      blinkUrl?: string;
    };

interface ShareCardDialogProps {
  open: boolean;
  onClose: () => void;
  payload: SharePayload | null;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawBrandMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const colors = [
    ['#635bff', '#a5a1ff', '#e4e2fc'],
    ['#e4e2fc', '#635bff', '#0a7f56'],
    ['#a5a1ff', '#0a7f56', '#635bff'],
  ];
  const cell = 8;
  const gap = 3;
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      ctx.fillStyle = colors[row][col];
      roundRect(ctx, x + col * (cell + gap), y + row * (cell + gap), cell, cell, 2);
      ctx.fill();
    }
  }
}

function drawStatBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  value: string,
  sub: string,
  valueColor = '#171717',
) {
  ctx.fillStyle = '#f7f7f4';
  roundRect(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = '#e6e6e1';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#737373';
  ctx.font = '500 18px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(label, x + 22, y + 36);

  ctx.fillStyle = valueColor;
  ctx.font = '600 40px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText(value, x + 22, y + 88);

  ctx.fillStyle = '#5c5c5c';
  ctx.font = '400 16px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText(sub, x + 22, y + 120);
}

function renderCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: SharePayload,
  opts: { hideWallet: boolean; hideAmounts: boolean },
) {
  const W = 1200;
  const H = 675;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Outer warm paper background
  ctx.fillStyle = '#f7f7f4';
  ctx.fillRect(0, 0, W, H);

  // Inner editorial card
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, 40, 36, W - 80, H - 72, 22);
  ctx.fill();
  ctx.strokeStyle = '#e6e6e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Top header strip
  drawBrandMark(ctx, 78, 72);
  ctx.fillStyle = '#171717';
  ctx.font = '600 24px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('Exit Window', 120, 96);

  const badgeText =
    payload.kind === 'kol'
      ? `${payload.days}-DAY KOL AUDIT`
      : payload.kind === 'wallet'
        ? `${payload.days}-DAY SLIPPAGE RECEIPT`
        : payload.simulateOutage
          ? 'EXIT CHECK · TOP POOL OFFLINE'
          : 'SOLANA EXIT CHECK';

  ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
  const badgeW = ctx.measureText(badgeText).width + 28;
  ctx.fillStyle = '#f3f0fc';
  roundRect(ctx, W - 78 - badgeW, 70, badgeW, 34, 999);
  ctx.fill();
  ctx.strokeStyle = '#dfd9f6';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#5b45b8';
  ctx.fillText(badgeText, W - 78 - badgeW + 14, 92);

  // Divider line
  ctx.strokeStyle = '#ecece7';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(78, 126);
  ctx.lineTo(W - 78, 126);
  ctx.stroke();

  const cardY = 250;
  const cardW = 328;
  const cardH = 144;
  const gap = 28;

  if (payload.kind === 'kol') {
    ctx.fillStyle = '#171717';
    ctx.font = '600 44px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(`${payload.name}  @${payload.handle}`, 78, 184);

    ctx.fillStyle = '#737373';
    ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(`Wallet ${shortAddr(payload.wallet, 8, 6)} · ${payload.sells} sells audited`, 78, 218);

    const slipPctText =
      typeof payload.hiddenCostPct === 'number'
        ? `${payload.hiddenCostPct.toFixed(2)}% below pre-trade price`
        : 'Measured vs pool close';

    drawStatBox(
      ctx,
      78,
      cardY,
      cardW,
      cardH,
      `Sold (${payload.days}d)`,
      formatUsd(payload.soldUsd),
      'Verified on-chain sells',
    );
    drawStatBox(
      ctx,
      78 + cardW + gap,
      cardY,
      cardW,
      cardH,
      'Hidden slippage paid',
      payload.hiddenCostUsd > 0 ? `-${formatUsd(payload.hiddenCostUsd)}` : '$0',
      slipPctText,
      payload.hiddenCostUsd > 0 ? '#b42318' : '#171717',
    );
    drawStatBox(
      ctx,
      78 + (cardW + gap) * 2,
      cardY,
      cardW,
      cardH,
      '4-slice savings est.',
      payload.ladderSavingsUsd > 0 ? `+${formatUsd(payload.ladderSavingsUsd)}` : '$0',
      'With Jupiter split orders',
      '#0a7f56',
    );

    // Insight strip
    const hasWorst = Boolean(payload.worstHiddenCostUsd && payload.worstHiddenCostUsd > 0);
    const hasSells = payload.sells > 0;
    ctx.fillStyle = hasWorst ? '#fdf2f2' : '#f7f7f4';
    roundRect(ctx, 78, 424, W - 156, 72, 12);
    ctx.fill();
    ctx.strokeStyle = hasWorst ? '#f5c2c7' : '#e6e6e1';
    ctx.stroke();
    ctx.fillStyle = hasWorst ? '#7a271a' : '#5c5c5c';
    ctx.font = '500 20px "Plus Jakarta Sans", -apple-system, sans-serif';
    const worstLine = hasWorst
      ? `Worst single sell cost ${formatUsd(payload.worstHiddenCostUsd)} in avoidable slippage (${shortAddr(payload.worstTx, 6, 4)}).`
      : hasSells
        ? `All ${payload.sells} recent sells scored cleanly against pre-trade pool liquidity.`
        : `No on-chain sells recorded for this public wallet in the last ${payload.days} days.`;
    ctx.fillText(worstLine, 102, 467);
  } else if (payload.kind === 'wallet') {
    ctx.fillStyle = '#171717';
    ctx.font = '600 42px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(
      opts.hideWallet ? 'My Solana Wallet Audit' : `Wallet ${shortAddr(payload.wallet, 8, 6)}`,
      78,
      184,
    );

    ctx.fillStyle = '#737373';
    ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `${payload.sells} verified sells over ${payload.days} days · Solana mainnet`,
      78,
      218,
    );

    const slipPct =
      typeof payload.hiddenCostPct === 'number' ? `${payload.hiddenCostPct.toFixed(2)}%` : '0.00%';

    drawStatBox(
      ctx,
      78,
      cardY,
      cardW,
      cardH,
      `Volume sold (${payload.days}d)`,
      opts.hideAmounts ? `${payload.sells} trades` : formatUsd(payload.soldUsd),
      opts.hideAmounts ? 'Amount hidden' : `Across ${payload.sells} sells`,
    );
    drawStatBox(
      ctx,
      78 + cardW + gap,
      cardY,
      cardW,
      cardH,
      'Hidden exit slippage',
      opts.hideAmounts ? slipPct : `-${formatUsd(payload.hiddenCostUsd)}`,
      opts.hideAmounts ? 'Avg slip vs pool close' : `${slipPct} average slip`,
      '#b42318',
    );
    drawStatBox(
      ctx,
      78 + (cardW + gap) * 2,
      cardY,
      cardW,
      cardH,
      'Split into 4 orders',
      opts.hideAmounts
        ? 'Check savings'
        : payload.ladderSavingsUsd > 0
          ? `+${formatUsd(payload.ladderSavingsUsd)}`
          : 'Optimal',
      'Jupiter 4-slice quote comparison',
      '#0a7f56',
    );

    ctx.fillStyle = '#eefaf4';
    roundRect(ctx, 78, 424, W - 156, 72, 12);
    ctx.fill();
    ctx.strokeStyle = '#bce6d4';
    ctx.stroke();
    ctx.fillStyle = '#0a7f56';
    ctx.font = '500 20px "Plus Jakarta Sans", -apple-system, sans-serif';
    ctx.fillText(
      'Check how much slippage your wallet paid before splitting sells → opensci.space/app/wallet',
      102,
      467,
    );
  } else {
    ctx.fillStyle = '#171717';
    ctx.font = '600 44px "Plus Jakarta Sans", -apple-system, sans-serif';
    const titleStr = payload.name ? `${payload.symbol} (${payload.name})` : payload.symbol;
    ctx.fillText(titleStr, 78, 184);

    ctx.fillStyle = '#737373';
    ctx.font = '400 18px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillText(
      `Position ${formatUsd(payload.sizeUsd)} · Mint ${shortAddr(payload.mint, 8, 6)}`,
      78,
      218,
    );

    // Status pill right aligned
    const isWarn = payload.verdictLabel.toLowerCase().includes('caution');
    const isSplit = payload.verdictLabel.toLowerCase().includes('split');
    ctx.font = '600 18px "Plus Jakarta Sans", -apple-system, sans-serif';
    const vw = ctx.measureText(payload.verdictLabel).width + 32;
    ctx.fillStyle = isWarn ? '#fdf2f2' : isSplit ? '#fffbeb' : '#eefaf4';
    roundRect(ctx, W - 78 - vw, 152, vw, 40, 999);
    ctx.fill();
    ctx.strokeStyle = isWarn ? '#f5c2c7' : isSplit ? '#fde68a' : '#bce6d4';
    ctx.stroke();
    ctx.fillStyle = isWarn ? '#b42318' : isSplit ? '#92400e' : '#0a7f56';
    ctx.fillText(payload.verdictLabel, W - 78 - vw + 16, 178);

    drawStatBox(
      ctx,
      78,
      cardY,
      cardW,
      cardH,
      'Exit safety score',
      payload.scoreValue !== null ? `${Math.round(payload.scoreValue)} / 100` : '—',
      '28d pool depth & flow',
      payload.scoreValue !== null && payload.scoreValue >= 70 ? '#0a7f56' : '#171717',
    );
    drawStatBox(
      ctx,
      78 + cardW + gap,
      cardY,
      cardW,
      cardH,
      payload.simulateOutage ? 'Slow-day room (no top pool)' : '24h slow-day exit room',
      formatUsd(payload.safeLimitUsd),
      'Quietest 10% of trading days',
    );
    drawStatBox(
      ctx,
      78 + (cardW + gap) * 2,
      cardY,
      cardW,
      cardH,
      'Best trading window',
      payload.bestHours,
      'Deepest Solana liquidity',
      '#5b45b8',
    );

    ctx.fillStyle = '#f7f7f4';
    roundRect(ctx, 78, 424, W - 156, 72, 12);
    ctx.fill();
    ctx.strokeStyle = '#e6e6e1';
    ctx.stroke();
    ctx.fillStyle = '#171717';
    ctx.font = '500 20px "Plus Jakarta Sans", -apple-system, sans-serif';
    const planMsg =
      payload.slicesCount > 1 && payload.recommendedSliceUsd
        ? `Plan: Split ${formatUsd(payload.sizeUsd)} into ${payload.slicesCount} orders of ${formatUsd(payload.recommendedSliceUsd)} to protect your fill.`
        : `Plan: ${formatUsd(payload.sizeUsd)} fits cleanly in a single order around ${payload.bestHours}.`;
    ctx.fillText(planMsg, 102, 467);
  }

  // Footer hairline inside card
  ctx.strokeStyle = '#ecece7';
  ctx.beginPath();
  ctx.moveTo(78, 536);
  ctx.lineTo(W - 78, 536);
  ctx.stroke();

  ctx.fillStyle = '#171717';
  ctx.font = '600 18px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillText('opensci.space', 78, 578);

  ctx.fillStyle = '#737373';
  ctx.font = '400 17px "Plus Jakarta Sans", -apple-system, sans-serif';
  const footerRight = 'Know your exit before you enter · Verified via Solscan & Jupiter';
  const fw = ctx.measureText(footerRight).width;
  ctx.fillText(footerRight, W - 78 - fw, 578);
}

export function ShareCardDialog({ open, onClose, payload }: ShareCardDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hideWallet, setHideWallet] = useState(true);
  const [hideAmounts, setHideAmounts] = useState(false);
  const [copiedState, setCopiedState] = useState<'image' | 'text' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !payload || !canvasRef.current) return;
    renderCardToCanvas(canvasRef.current, payload, { hideWallet, hideAmounts });
  }, [open, payload, hideWallet, hideAmounts]);

  const shareMeta = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://opensci.space';
    if (!payload) return { url: origin, tweet: '', telegram: '', filename: 'exit-window.png' };

    if (payload.kind === 'kol') {
      const url = `${origin}/app/wallet?wallet=${encodeURIComponent(payload.wallet)}&days=${payload.days}`;
      const slipPct =
        typeof payload.hiddenCostPct === 'number' ? ` (${payload.hiddenCostPct.toFixed(2)}%)` : '';
      const tweet = `${payload.name} (@${payload.handle}) ${payload.days}d Solana exit audit on @ExitWindow:\n• Sold: ${formatUsd(payload.soldUsd)}\n• Hidden slippage: ${formatUsd(payload.hiddenCostUsd)}${slipPct}\n${payload.ladderSavingsUsd > 0 ? `• 4-slice split could save ~${formatUsd(payload.ladderSavingsUsd)}\n` : ''}\nFull audit & leaderboard:`;
      const telegram = `${payload.name} (@${payload.handle}) — ${payload.days}d Exit Audit\nSold: ${formatUsd(payload.soldUsd)} (${payload.sells} sells)\nHidden slippage: ${formatUsd(payload.hiddenCostUsd)}${slipPct}\n4-slice savings: ${formatUsd(payload.ladderSavingsUsd)}\n${url}`;
      return { url, tweet, telegram, filename: `exit-window-${payload.handle}.png` };
    }

    if (payload.kind === 'wallet') {
      const url = `${origin}/app/wallet`;
      const slipPct =
        typeof payload.hiddenCostPct === 'number' ? `${payload.hiddenCostPct.toFixed(2)}%` : '0%';
      const summaryLine = hideAmounts
        ? `• Avg slippage paid: ${slipPct} across ${payload.sells} sells`
        : `• Sold: ${formatUsd(payload.soldUsd)}\n• Hidden slippage: ${formatUsd(payload.hiddenCostUsd)} (${slipPct})`;
      const tweet = `My ${payload.days}-day Solana exit slippage receipt:\n${summaryLine}\n\nCheck how much slippage your sells cost:`;
      const telegram = `Solana ${payload.days}d Slippage Receipt\n${summaryLine}\nCheck yours: ${url}`;
      return { url, tweet, telegram, filename: `exit-window-receipt-${payload.days}d.png` };
    }

    const qs = new URLSearchParams({
      size: String(payload.sizeUsd),
      ...(payload.simulateOutage ? { outage: '1' } : {}),
    });
    const url = `${origin}/app/markets/${payload.mint}?${qs.toString()}`;
    const tweet = `${payload.symbol} exit check for ${formatUsd(payload.sizeUsd)}:\n• Status: ${payload.verdictLabel}\n• Slow-day 24h room: ${formatUsd(payload.safeLimitUsd)}${payload.simulateOutage ? ' (top pool offline)' : ''}\n• Best hours: ${payload.bestHours}\n\nLive liquidity & Jupiter split plan:`;
    const telegram = `${payload.symbol} Exit Check (${formatUsd(payload.sizeUsd)})\nStatus: ${payload.verdictLabel}\n24h slow-day limit: ${formatUsd(payload.safeLimitUsd)}\nBest hours: ${payload.bestHours}\n${url}`;
    return { url, tweet, telegram, filename: `exit-window-${payload.symbol.toLowerCase()}.png` };
  }, [payload, hideAmounts]);

  if (!open || !payload) return null;

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = shareMeta.filename;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handleCopyImage = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setNotice(null);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/png'),
      );
      if (!blob || typeof ClipboardItem === 'undefined') {
        handleDownload();
        setNotice('Clipboard image copy unavailable — downloaded PNG instead.');
        return;
      }
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopiedState('image');
      setTimeout(() => setCopiedState(null), 1800);
    } catch {
      handleDownload();
      setNotice('Browser blocked image clipboard — downloaded PNG instead.');
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(shareMeta.telegram);
      setCopiedState('text');
      setTimeout(() => setCopiedState(null), 1800);
    } catch {
      setNotice('Could not copy text to clipboard.');
    }
  };

  const xIntentHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareMeta.tweet,
  )}&url=${encodeURIComponent(shareMeta.url)}`;

  const blinkHref =
    payload.kind === 'market' && payload.blinkUrl
      ? `https://dial.to/?action=${encodeURIComponent(`solana-action:${payload.blinkUrl}`)}`
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Share card preview"
    >
      <div
        className="w-full max-w-2xl rounded-2xl border border-[#e6e6e1] bg-white p-5 shadow-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-[#171717]">
              Share on X or Telegram
            </h2>
            <p className="text-xs text-[#737373]">
              Copy the PNG straight into a post or share a verified on-chain summary.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="rounded-lg border border-[#e6e6e1] p-1.5 text-[#5c5c5c] hover:bg-[#f7f7f4] hover:text-[#171717]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Privacy Controls for Personal Wallet Audits */}
        {payload.kind === 'wallet' && (
          <div className="mt-4 flex flex-wrap gap-3 rounded-xl border border-[#e6e6e1] bg-[#f7f7f4] px-3.5 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#171717]">
              <Switch checked={hideWallet} onCheckedChange={setHideWallet} />
              <span>Mask wallet address</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#171717]">
              <Switch checked={hideAmounts} onCheckedChange={setHideAmounts} />
              <span>Hide USD amounts (% only)</span>
            </label>
          </div>
        )}

        {/* Canvas Preview */}
        <div className="mt-4 overflow-hidden rounded-xl border border-[#e6e6e1] bg-[#f7f7f4]">
          <canvas ref={canvasRef} className="block aspect-[16/9] w-full" />
        </div>

        {notice && <p className="mt-2.5 text-xs text-[#5c5c5c]">{notice}</p>}

        {/* Action Buttons */}
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <Button type="button" onClick={handleCopyImage} className="w-full">
            {copiedState === 'image' ? (
              <>
                <Check className="mr-1.5 h-4 w-4 text-[#86efac]" /> Copied PNG
              </>
            ) : (
              <>
                <Copy className="mr-1.5 h-4 w-4" /> Copy image
              </>
            )}
          </Button>

          <Button type="button" variant="outline" onClick={handleDownload} className="w-full">
            <Download className="mr-1.5 h-4 w-4" /> Download
          </Button>

          <Button type="button" variant="outline" onClick={handleCopyText} className="w-full">
            {copiedState === 'text' ? (
              <>
                <Check className="mr-1.5 h-4 w-4 text-[#0a7f56]" /> Copied text
              </>
            ) : (
              <>
                <Send className="mr-1.5 h-4 w-4" /> Telegram text
              </>
            )}
          </Button>

          <Button asChild variant="outline" className="w-full">
            <a href={xIntentHref} target="_blank" rel="noreferrer">
              <ExternalLink className="mr-1.5 h-4 w-4" /> Post on X
            </a>
          </Button>
        </div>

        {blinkHref && (
          <div className="mt-3 flex items-center justify-between rounded-lg border border-[#dfd9f6] bg-[#f3f0fc] px-3.5 py-2.5 text-xs">
            <span className="font-medium text-[#5b45b8]">
              Let followers execute this split size straight from an X post:
            </span>
            <a
              href={blinkHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#5b45b8] hover:underline"
            >
              <Sparkles className="h-3.5 w-3.5" /> Open X Blink
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
