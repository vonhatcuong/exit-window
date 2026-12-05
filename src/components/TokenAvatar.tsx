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
  'bg-[#efeafd] text-[#5b45b8] border-[#dfd9f6]',
  'bg-[#eefaf4] text-[#0a7f56] border-[#bce6d4]',
  'bg-[#fffbeb] text-[#92400e] border-[#fde68a]',
  'bg-[#f1f5f9] text-[#334155] border-[#cbd5e1]',
  'bg-[#fdf2f2] text-[#b42318] border-[#f5c2c7]',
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
          'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#e6e6e1] bg-white',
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
