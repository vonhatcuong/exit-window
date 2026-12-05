import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { cn } from '@/lib/utils';
import { useSession, walletOf } from '@/lib/auth';
import { shortAddr } from '@/lib/markets';

const NAV_LINKS = [
  { to: '/#tax', label: 'How it works' },
  { to: '/kols', label: 'KOLs' },
  { to: '/live-proof', label: 'Live proof' },
  { to: '/bots', label: 'For bots' },
  { to: '/app', label: 'Markets' },
  { to: '/app/wallet', label: 'Wallet check' },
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

  return (
    <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-[#e6e6e1] bg-[#f7f7f4]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1260px] items-center justify-between px-4 sm:px-6 lg:px-12">
        <div className="flex items-center gap-8">
          <PixelBrand />
          <nav className="hidden md:flex items-center gap-6" aria-label="Primary">
            {NAV_LINKS.map((item) => {
              const active = item.to !== '/#tax' && pathname.startsWith(item.to);
              return item.to.startsWith('/#') ? (
                <a
                  key={item.to}
                  href={item.to}
                  className="whitespace-nowrap text-sm font-medium text-[#5c5c5c] transition-colors hover:text-[#171717]"
                >
                  {item.label}
                </a>
              ) : (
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
          {wallet ? (
            <Link
              to="/app/settings"
              className="hidden sm:inline-flex items-center rounded-md border border-[#dfd9f6] bg-[#f3f0fc] px-2.5 py-1 font-mono text-xs font-medium text-[#5b45b8]"
            >
              {shortAddr(wallet, 4, 4)}
            </Link>
          ) : sessionState.mode === 'accounts' && pathname !== '/login' ? (
            <Link
              to="/login"
              className="hidden sm:inline-flex text-sm font-medium text-[#5c5c5c] hover:text-[#171717] px-2"
            >
              Sign in
            </Link>
          ) : null}

          <Button asChild size="sm" className="hidden shrink-0 whitespace-nowrap sm:inline-flex">
            <Link to="/app">Launch app</Link>
          </Button>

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
                  {NAV_LINKS.map((item) =>
                    item.to.startsWith('/#') ? (
                      <a
                        key={item.to}
                        href={item.to}
                        onClick={() => setOpen(false)}
                        className="rounded-md px-2 py-2 text-base font-medium text-[#171717] hover:bg-[#f1f1ec]"
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setOpen(false)}
                        className="rounded-md px-2 py-2 text-base font-medium text-[#171717] hover:bg-[#f1f1ec]"
                      >
                        {item.label}
                      </Link>
                    ),
                  )}
                  <Link
                    to="/app/settings"
                    onClick={() => setOpen(false)}
                    className="rounded-md px-2 py-2 text-base font-medium text-[#5c5c5c] hover:bg-[#f1f1ec]"
                  >
                    Settings &amp; API keys
                  </Link>
                </div>
                <div className="flex flex-col gap-2 pt-2 border-t border-[#e6e6e1]">
                  <Button asChild onClick={() => setOpen(false)}>
                    <Link to="/app">Launch app</Link>
                  </Button>
                  {sessionState.mode === 'accounts' && !wallet && (
                    <Button variant="outline" asChild onClick={() => setOpen(false)}>
                      <Link to="/login">Sign in with Solana</Link>
                    </Button>
                  )}
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
