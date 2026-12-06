import { useEffect, useState } from 'react';
import { TOKEN_LOGO_BY_MINT, TOKEN_LOGO_BY_SYMBOL } from '@/lib/markets';
import { cn } from '@/lib/utils';

type TokenAvatarSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<TokenAvatarSize, string> = {
  xs: 'h-4 w-4 text-[8px]',
  sm: 'h-5 w-5 text-[9px]',
  md: 'h-7 w-7 text-[11px]',
  lg: 'h-10 w-10 text-sm',
};

const MONOGRAM_TONES = [
  'bg-[#1d2534] text-[#93c5fd] border-[#2f3746]',
  'bg-[#11241c] text-[#22c55e] border-[#1f3b2c]',
  'bg-[#261e10] text-[#f59e0b] border-[#3d2f14]',
  'bg-[#171e2e] text-[#cbd5e1] border-[#2f3746]',
  'bg-[#271519] text-[#ef4444] border-[#3f1f24]',
];

function toneFor(key: string): string {
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return MONOGRAM_TONES[hash % MONOGRAM_TONES.length];
}

function monogramFor(symbol?: string | null): string {
  const clean = (symbol ?? '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!clean) return '?';
  return clean.slice(0, 2);
}

/**
 * Circular token logo using CoinGecko CDN images with deterministic monogram fallback.
 */
export function TokenAvatar({
  symbol,
  mint,
  image,
  size = 'sm',
  className,
}: {
  symbol?: string | null;
  mint?: string | null;
  image?: string | null;
  size?: TokenAvatarSize;
  className?: string;
}) {
  const src =
    image ||
    (mint ? TOKEN_LOGO_BY_MINT[mint] : undefined) ||
    (symbol ? TOKEN_LOGO_BY_SYMBOL[symbol.toLowerCase()] : undefined) ||
    null;

  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#2f3746] bg-[#1d2534]',
          SIZE_CLASSES[size],
          className,
        )}
      >
        <img
          src={src}
          alt={symbol ? `${symbol} logo` : 'Token logo'}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  const label = monogramFor(symbol);
  const tone = toneFor(symbol || mint || label);

  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full border font-mono font-semibold leading-none tracking-tight select-none',
        SIZE_CLASSES[size],
        tone,
        className,
      )}
    >
      {label}
    </span>
  );
}
