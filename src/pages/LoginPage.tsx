import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, Wallet } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { safeNext, signInWithLocalWallet, signInWithSolana, useSession } from '@/lib/auth';
import { getSavedLocalWalletAddress } from '@/lib/local-wallet';
import { shortAddr } from '@/lib/markets';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const sessionState = useSession();
  const [busyMode, setBusyMode] = useState<'wallet' | 'local' | null>(null);
  const [err, setErr] = useState('');
  const savedLocal = getSavedLocalWalletAddress();

  async function handleSignIn() {
    setErr('');
    if (sessionState.mode === 'open') {
      navigate(next, { replace: true });
      return;
    }
    setBusyMode('wallet');
    try {
      await signInWithSolana();
      navigate(next, { replace: true });
    } catch (e: any) {
      setErr(e?.message ?? 'Could not sign in with wallet.');
    } finally {
      setBusyMode(null);
    }
  }

  async function handleLocalSignIn() {
    setErr('');
    setBusyMode('local');
    try {
      await signInWithLocalWallet();
      navigate(next, { replace: true });
    } catch (e: any) {
      setErr(e?.message ?? 'Could not sign in with local test wallet.');
    } finally {
      setBusyMode(null);
    }
  }

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />
      <main className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 pt-20 pb-12">
        <Card className="w-full p-6 sm:p-8">
          <Badge variant="emerald">Read-only Solana sign-in</Badge>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#e6ebf2]">
            Sign in to Exit Window
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#8a93a4]">
            {sessionState.mode === 'open'
              ? 'Sign-in is optional on this server. Open the app directly below.'
              : 'Signing a message proves you own the wallet. Exit Window never asks for approvals and cannot move funds.'}
          </p>

          {err ? (
            <div className="mt-4 rounded-lg border border-[#ef4444]/35 bg-[#ef4444]/10 px-3.5 py-2.5 text-sm text-[#fca5a5]">
              {err}
            </div>
          ) : null}

          {sessionState.mode === 'elsewhere' && sessionState.config?.siteUrl ? (
            <Button asChild className="mt-6 w-full" size="lg">
              <a href={`${sessionState.config.siteUrl}/login?next=${encodeURIComponent(next)}`}>
                <Wallet className="mr-2 h-4 w-4" />
                Continue on {new URL(sessionState.config.siteUrl).host}
              </a>
            </Button>
          ) : (
            <>
              <Button
                className="mt-6 w-full"
                size="lg"
                disabled={busyMode !== null || sessionState.mode === 'loading'}
                onClick={handleSignIn}
              >
                <Wallet className="mr-2 h-4 w-4" />
                {sessionState.mode === 'open'
                  ? 'Open app'
                  : busyMode === 'wallet'
                    ? 'Waiting for wallet…'
                    : 'Sign in with Solana (Phantom / Solflare)'}
              </Button>

              {sessionState.mode === 'accounts' && (
                <div className="mt-5 border-t border-[#1d2433] pt-5">
                  <div className="mb-2.5 text-center text-xs text-[#6b7587]">
                    No browser extension? Test all connected features locally
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    size="lg"
                    disabled={busyMode !== null}
                    onClick={handleLocalSignIn}
                  >
                    <KeyRound className="mr-2 h-4 w-4 text-[#3b82f6]" />
                    {busyMode === 'local'
                      ? 'Signing in locally…'
                      : savedLocal
                        ? `Connect local test wallet (${shortAddr(savedLocal, 4, 4)})`
                        : 'Create & connect local test wallet'}
                  </Button>
                  <p className="mt-2.5 text-center text-[11px] leading-relaxed text-[#6b7587]">
                    Generates a real Ed25519 Solana keypair stored only in this browser to unlock custom
                    mints, live holdings preview, 5-minute alerts, and bot API keys.
                  </p>
                </div>
              )}
            </>
          )}
        </Card>
      </main>
      <Footer />
    </div>
  );
}
