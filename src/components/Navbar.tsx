import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useSession, walletOf } from '@/lib/auth';
import { shortAddr } from '@/lib/markets';

const NAV_LINKS = [
  { to: '/app', label: 'Markets' },
  { to: '/radar', label: 'Whale Radar' },
  { to: '/app/wallet', label: 'Wallet' },
  { to: '/kols', label: 'KOLs' },
  { to: '/live-proof', label: 'Live Proof' },
];

const EXTRA_MOBILE_LINKS = [
  { to: '/bots', label: 'For bots & MCP' },
  { to: '/app/settings', label: 'Settings & API keys' },
];

export function PixelBrand() {
  return (
    <Link
      to="/"
      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-[13px] font-semibold tracking-[-0.01em] text-[#e6ebf2] hover:text-white"
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#e6ebf2"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="3" y="3" width="18" height="18" rx="3" />
        <polyline points="14 6 18 6 18 10" />
        <line x1="13" y1="11" x2="18" y2="6" />
        <polyline points="10 18 6 18 6 14" />
        <line x1="11" y1="13" x2="6" y2="18" />
      </svg>
      <span>Exit Window</span>
    </Link>
  );
}

export function Navbar() {
  const { pathname } = useLocation();
  const sessionState = useSession();
  const [open, setOpen] = useState(false);
  const wallet = walletOf(sessionState.session);

  const inApp = pathname.startsWith('/app');
  const primaryAction = wallet
    ? { kind: 'wallet' as const, to: '/app/settings', label: shortAddr(wallet, 4, 4), live: true }
    : pathname === '/'
      ? { kind: 'cta' as const, to: '/app', label: 'Launch app' }
      : pathname === '/login'
        ? { kind: 'button' as const, to: '/app', label: 'Back to app' }
        : sessionState.mode === 'accounts'
          ? { kind: 'wallet' as const, to: '/login', label: 'Connect Solana', live: true }
          : inApp
            ? null
            : { kind: 'cta' as const, to: '/app', label: 'Launch app' };

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-[52px] border-b border-[#1d2433] bg-[#0c101b]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1080px] items-center justify-between gap-5 px-4 sm:px-6">
        <PixelBrand />

        <nav className="hidden items-center gap-6 md:flex" aria-label="Primary">
          {NAV_LINKS.map((item) => {
            const active =
              pathname === item.to || (item.to === '/app' && pathname.startsWith('/app/markets'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  'whitespace-nowrap text-[12px] font-medium transition-colors hover:text-[#e6ebf2]',
                  active ? 'text-[#e6ebf2]' : 'text-[#8a93a4]',
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          {primaryAction?.kind === 'wallet' ? (
            <Link
              to={primaryAction.to}
              className="hidden h-[30px] items-center gap-[7px] rounded-[6px] border border-[#2f3746] bg-[#101625] px-3 text-[12px] font-medium text-[#e6ebf2] transition-colors hover:border-[#3b82f6] sm:inline-flex"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
              <span className={wallet ? 'font-mono text-[11.5px]' : ''}>{primaryAction.label}</span>
            </Link>
          ) : primaryAction?.kind === 'cta' ? (
            <Button asChild size="sm" className="hidden h-[30px] shrink-0 whitespace-nowrap rounded-[6px] px-3 text-[12px] sm:inline-flex">
              <Link to={primaryAction.to}>{primaryAction.label}</Link>
            </Button>
          ) : primaryAction?.kind === 'button' ? (
            <Link
              to={primaryAction.to}
              className="hidden h-[30px] items-center rounded-[6px] border border-[#2f3746] bg-[#101625] px-3 text-[12px] font-medium text-[#e6ebf2] transition-colors hover:border-[#3b82f6] sm:inline-flex"
            >
              {primaryAction.label}
            </Link>
          ) : null}

          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="h-8 w-8 md:hidden" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <div className="mt-2 flex flex-col gap-5">
                <PixelBrand />
                <div className="flex flex-col gap-1 border-t border-[#1d2433] pt-4">
                  {NAV_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2.5 py-2 text-sm font-medium text-[#e6ebf2] hover:bg-[#141a28]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  {EXTRA_MOBILE_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2.5 py-2 text-sm font-medium text-[#8a93a4] hover:bg-[#141a28] hover:text-[#e6ebf2]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
                {primaryAction && (
                  <div className="flex flex-col gap-2 border-t border-[#1d2433] pt-3">
                    {primaryAction.kind === 'wallet' ? (
                      <Button variant="outline" asChild onClick={() => setOpen(false)}>
                        <Link to={primaryAction.to} className="justify-center">
                          <span className="mr-2 h-1.5 w-1.5 rounded-full bg-[#22c55e]" />
                          <span className={wallet ? 'font-mono' : ''}>{primaryAction.label}</span>
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        variant={primaryAction.kind === 'cta' ? 'default' : 'outline'}
                        asChild
                        onClick={() => setOpen(false)}
                      >
                        <Link to={primaryAction.to}>{primaryAction.label}</Link>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
