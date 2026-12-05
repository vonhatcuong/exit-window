import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { safeNext, signInWithSolana, useSession } from '@/lib/auth';

export function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  const sessionState = useSession();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  async function handleSignIn() {
    setErr('');
    if (sessionState.mode === 'open') {
      navigate(next, { replace: true });
      return;
    }
    setBusy(true);
    try {
      await signInWithSolana();
      navigate(next, { replace: true });
    } catch (e: any) {
      setErr(e?.message ?? 'Could not sign in with wallet.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#171717]">
      <Navbar />
      <main className="mx-auto flex min-h-[75vh] max-w-md items-center px-4 pt-20">
        <Card className="w-full p-6 sm:p-8">
          <Badge variant="emerald">Read-only Solana sign-in</Badge>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">Sign in to Exit Window</h1>
          <p className="mt-2 text-sm leading-relaxed text-[#5c5c5c]">
            {sessionState.mode === 'open'
              ? 'Sign-in is optional on this server. Open the app directly below.'
              : 'Signing a message proves you own the wallet. Exit Window never asks for approvals and cannot move funds.'}
          </p>

          {err ? (
            <div className="mt-4 rounded-lg border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-sm text-[#dc2626]">
              {err}
            </div>
          ) : null}

          <Button className="mt-6 w-full" size="lg" disabled={busy || sessionState.mode === 'loading'} onClick={handleSignIn}>
            {sessionState.mode === 'open'
              ? 'Open app'
              : busy
                ? 'Waiting for wallet…'
                : 'Sign in with Solana'}
          </Button>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
