import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useSession, walletOf } from '@/lib/auth';
import { shortAddr } from '@/lib/markets';

const NAV_LINKS = [
  { to: '/app', label: 'Markets' },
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
    <Link to="/" className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap text-[15px] font-semibold tracking-tight text-[#171717]">
      <span className="pixel-mark" aria-hidden="true">
        <i className="p1" /><i className="p2" /><i className="p0" />
        <i className="p0" /><i className="p1" /><i className="p3" />
        <i className="p2" /><i className="p3" /><i className="p1" />
      </span>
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
    ? { kind: 'wallet' as const, to: '/app/settings', label: shortAddr(wallet, 4, 4) }
    : pathname === '/'
      ? { kind: 'button' as const, variant: 'default' as const, to: '/app', label: 'Launch app', withWalletIcon: false }
      : pathname === '/login'
        ? { kind: 'button' as const, variant: 'outline' as const, to: '/app', label: 'Back to app', withWalletIcon: false }
        : sessionState.mode === 'accounts'
          ? { kind: 'button' as const, variant: 'default' as const, to: '/login', label: 'Connect Solana', withWalletIcon: true }
          : inApp
            ? null
            : { kind: 'button' as const, variant: 'default' as const, to: '/app', label: 'Launch app', withWalletIcon: false };

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-[#e6e6e1] bg-[#f7f7f4]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1260px] items-center justify-between px-4 sm:px-6 lg:px-12">
        <div className="flex items-center gap-8">
          <PixelBrand />
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.to || (item.to === '/app' && pathname.startsWith('/app/markets'));
              const inApp = pathname.startsWith('/app');
  const primaryAction = wallet
    ? { kind: 'wallet' as const, to: '/app/settings', label: shortAddr(wallet, 4, 4) }
    : pathname === '/'
      ? { kind: 'button' as const, variant: 'default' as const, to: '/app', label: 'Launch app', withWalletIcon: false }
      : pathname === '/login'
        ? { kind: 'button' as const, variant: 'outline' as const, to: '/app', label: 'Back to app', withWalletIcon: false }
        : sessionState.mode === 'accounts'
          ? { kind: 'button' as const, variant: 'default' as const, to: '/login', label: 'Connect Solana', withWalletIcon: true }
          : inApp
            ? null
            : { kind: 'button' as const, variant: 'default' as const, to: '/app', label: 'Launch app', withWalletIcon: false };

  return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={cn(
                    'whitespace-nowrap text-sm font-medium transition-colors hover:text-[#171717]',
                    active ? 'text-[#171717] font-semibold' : 'text-[#5c5c5c]',
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          {primaryAction?.kind === 'wallet' ? (
            <Link
              to={primaryAction.to}
              className="hidden sm:inline-flex items-center gap-2 rounded-md border border-[#dfd9f6] bg-[#f3f0fc] px-3 py-1.5 font-mono text-xs font-medium text-[#5b45b8] transition-colors hover:border-[#c8bce8]"
            >
              <span className="h-2 w-2 rounded-full bg-[#0a7f56]" />
              {primaryAction.label}
            </Link>
          ) : primaryAction ? (
            <Button
              asChild
              variant={primaryAction.variant}
              size="sm"
              className="hidden shrink-0 whitespace-nowrap sm:inline-flex"
            >
              <Link to={primaryAction.to}>
                {primaryAction.withWalletIcon && <Wallet className="mr-1.5 h-3.5 w-3.5" />}
                {primaryAction.label}
              </Link>
            </Button>
          ) : null}

          {/* Responsive Mobile Drawer */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" className="md:hidden" aria-label="Open menu">
                <Menu className="h-4 w-4" />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <div className="mt-2 flex flex-col gap-5">
                <PixelBrand />
                <div className="flex flex-col gap-2 border-t border-[#e6e6e1] pt-4">
                  {NAV_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2 py-2 text-base font-medium text-[#171717] hover:bg-[#f1f1ec]"
                    >
                      {item.label}
                    </Link>
                  ))}
                  {EXTRA_MOBILE_LINKS.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setOpen(false)}
                      className="rounded-md px-2 py-2 text-base font-medium text-[#5c5c5c] hover:bg-[#f1f1ec]"
                    >
                      {item.label}
                    </Link>
                  ))}
                </div>
                {primaryAction && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-[#e6e6e1]">
                    {primaryAction.kind === 'wallet' ? (
                      <Button variant="outline" asChild onClick={() => setOpen(false)}>
                        <Link to={primaryAction.to} className="font-mono">
                          <span className="mr-2 h-2 w-2 rounded-full bg-[#0a7f56]" />
                          {primaryAction.label}
                        </Link>
                      </Button>
                    ) : (
                      <Button
                        variant={primaryAction.variant}
                        asChild
                        onClick={() => setOpen(false)}
                      >
                        <Link to={primaryAction.to}>
                          {primaryAction.withWalletIcon && <Wallet className="mr-1.5 h-3.5 w-3.5" />}
                          {primaryAction.label}
                        </Link>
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
