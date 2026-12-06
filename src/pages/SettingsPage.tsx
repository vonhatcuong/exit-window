import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  Copy,
  KeyRound,
  LogOut,
  Plus,
  Settings2,
  Trash2,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { apiFetch, isLocalWalletSession, signOutSession, useSession, walletOf } from '@/lib/auth';
import { clearLocalWallet } from '@/lib/local-wallet';
import { shortAddr, timeAgo } from '@/lib/markets';
import { cn } from '@/lib/utils';

interface AccountSettings {
  defaultSizeUsd: number;
  maxLossPct: number;
  participationPct: number;
  horizonHours: 1 | 6 | 24 | 72;
  webhookUrl: string;
}

interface ApiKeyRow {
  id: string;
  label: string;
  hint: string;
  createdAt: string;
  lastUsedAt: string | null;
}

const HORIZONS = [1, 6, 24, 72] as const;

export default function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const sessionState = useSession();
  const wallet = walletOf(sessionState.session);

  const [settings, setSettings] = useState<AccountSettings>({
    defaultSizeUsd: 5000,
    maxLossPct: 3,
    participationPct: 5,
    horizonHours: 24,
    webhookUrl: '',
  });
  const [keys, setKeys] = useState<ApiKeyRow[]>([]);
  const [keyLimit, setKeyLimit] = useState(5);
  const [newKeyLabel, setNewKeyLabel] = useState('');
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  const loginHref = `/login?next=${encodeURIComponent(location.pathname)}`;

  const loadAccountData = useCallback(async () => {
    if (sessionState.mode === 'loading') return;
    if (sessionState.mode === 'accounts' && !wallet) return;

    setLoading(true);
    setErrorMsg(null);
    try {
      const [sRes, kRes] = await Promise.all([apiFetch('/api/settings'), apiFetch('/api/keys')]);
      if (sRes.ok) {
        const sData = await sRes.json();
        if (sData?.settings) setSettings(sData.settings);
      }
      if (kRes.ok) {
        const kData = await kRes.json();
        setKeys(Array.isArray(kData?.keys) ? kData.keys : []);
        if (typeof kData?.limit === 'number') setKeyLimit(kData.limit);
      }
    } catch {
      setErrorMsg('Failed to load your account preferences.');
    } finally {
      setLoading(false);
    }
  }, [sessionState.mode, wallet]);

  useEffect(() => {
    loadAccountData();
  }, [loadAccountData]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch('/api/settings', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          defaultSizeUsd: Number(settings.defaultSizeUsd),
          maxLossPct: Number(settings.maxLossPct),
          participationPct: Math.round(Number(settings.participationPct)),
          horizonHours: settings.horizonHours,
          webhookUrl: settings.webhookUrl.trim(),
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error ?? 'Could not save settings.');
        return;
      }
      if (data?.settings) setSettings(data.settings);
      setStatusMsg('Default exit preferences saved.');
    } catch {
      setErrorMsg('Network error while saving settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setRevealedSecret(null);
    try {
      const res = await apiFetch('/api/keys', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ label: newKeyLabel.trim() || 'Trading bot' }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setErrorMsg(data?.error ?? 'Could not create API key.');
        return;
      }
      setNewKeyLabel('');
      if (data?.secret) setRevealedSecret(data.secret);
      if (data?.key) setKeys((prev) => [data.key, ...prev]);
    } catch {
      setErrorMsg('Failed to generate API key.');
    }
  };

  const handleRevokeKey = async (id: string) => {
    try {
      const res = await apiFetch(`/api/keys/${id}/revoke`, { method: 'POST' });
      if (res.ok) {
        setKeys((prev) => prev.filter((k) => k.id !== id));
      }
    } catch {
      setErrorMsg('Could not revoke key.');
    }
  };

  const copySecret = async (secret: string) => {
    try {
      await navigator.clipboard.writeText(secret);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 1800);
    } catch {
      // Ignore
    }
  };

  const isLocal = isLocalWalletSession(sessionState.session);

  const handleSignOut = async () => {
    await signOutSession();
    navigate('/');
  };

  const handleResetLocal = async () => {
    clearLocalWallet();
    await signOutSession();
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />

      <main className="mx-auto max-w-[1080px] px-4 pt-20 pb-14 sm:px-6">
        <div className="flex flex-col gap-4 border-b border-[#1d2433] pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#6b7587]">
              Account & Bot Access
            </p>
            <h1 className="mt-1 text-[28px] font-medium tracking-[-0.9px] text-[#e6ebf2]">
              Settings &amp; API keys
            </h1>
            <p className="mt-1 text-sm text-[#8a93a4]">
              Set default order sizing, alert webhooks, and API keys for MCP agents or bots.
            </p>
          </div>
          {wallet && (
            <div className="flex flex-wrap items-center gap-2">
              {isLocal && (
                <span className="rounded-[6px] border border-[#f59e0b]/30 bg-[#f59e0b]/12 px-2.5 py-1 text-xs font-medium text-[#f59e0b]">
                  Local test wallet
                </span>
              )}
              <span className="rounded-[6px] border border-[#2f3746] bg-[#1d2534] px-3 py-1 font-mono text-xs font-medium text-[#e6ebf2]">
                {shortAddr(wallet, 6, 4)}
              </span>
              {isLocal && (
                <Button variant="outline" size="sm" onClick={handleResetLocal}>
                  Reset local wallet
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={handleSignOut}>
                <LogOut className="mr-1.5 h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          )}
        </div>

        {sessionState.mode === 'accounts' && !wallet ? (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Sign in required</CardTitle>
              <CardDescription>
                Connect your Solana wallet to manage your saved defaults, webhook URL, and bot API keys.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild>
                <Link to={loginHref}>Sign in with Solana</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="mt-6 space-y-5">
            {errorMsg && (
              <div className="rounded-[8px] border border-[#ef4444]/35 bg-[#ef4444]/10 px-4 py-3 text-sm text-[#fca5a5]">
                {errorMsg}
              </div>
            )}
            {statusMsg && (
              <div className="rounded-[8px] border border-[#22c55e]/30 bg-[#22c55e]/12 px-4 py-3 text-sm text-[#22c55e]">
                {statusMsg}
              </div>
            )}

            {/* Default Preferences */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Settings2 className="h-4 w-4 text-[#3b82f6]" />
                  Default exit preferences
                </CardTitle>
                <CardDescription>
                  Applied automatically when you check markets or create a new watch.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveSettings} className="space-y-5">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#8a93a4]">
                        Default position (USD)
                      </label>
                      <Input
                        type="number"
                        min={100}
                        max={10000000}
                        value={settings.defaultSizeUsd}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, defaultSizeUsd: Number(e.target.value) }))
                        }
                        className="font-mono"
                        disabled={loading}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#8a93a4]">
                        Max acceptable slip (%)
                      </label>
                      <Input
                        type="number"
                        step="0.5"
                        min={0.5}
                        max={20}
                        value={settings.maxLossPct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, maxLossPct: Number(e.target.value) }))
                        }
                        className="font-mono"
                        disabled={loading}
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#8a93a4]">
                        Market share cap (1–20%)
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={20}
                        value={settings.participationPct}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, participationPct: Number(e.target.value) }))
                        }
                        className="font-mono"
                        disabled={loading}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <label className="mb-1.5 block text-xs font-medium text-[#8a93a4]">
                        Default exit window
                      </label>
                      <div className="flex rounded-[8px] border border-[#1d2433] bg-[#141a28] p-1">
                        {HORIZONS.map((h) => (
                          <button
                            key={h}
                            type="button"
                            onClick={() => setSettings((s) => ({ ...s, horizonHours: h }))}
                            className={cn(
                              'flex-1 rounded-[6px] py-1.5 font-mono text-xs font-medium transition-colors',
                              settings.horizonHours === h
                                ? 'bg-[#1d2534] text-[#e6ebf2]'
                                : 'text-[#8a93a4] hover:text-[#e6ebf2]',
                            )}
                          >
                            {h}h
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="sm:col-span-7">
                      <label className="mb-1.5 block text-xs font-medium text-[#8a93a4]">
                        Alert webhook URL (optional HTTPS)
                      </label>
                      <Input
                        type="url"
                        value={settings.webhookUrl}
                        onChange={(e) => setSettings((s) => ({ ...s, webhookUrl: e.target.value }))}
                        placeholder="https://your-bot.example.com/exit-alert"
                        className="font-mono text-xs"
                        disabled={loading}
                      />
                    </div>
                  </div>

                  <Button type="submit" disabled={saving || loading}>
                    {saving ? 'Saving…' : 'Save preferences'}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* API Keys */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <KeyRound className="h-4 w-4 text-[#3b82f6]" />
                  Bot &amp; MCP API keys ({keys.length}/{keyLimit})
                </CardTitle>
                <CardDescription>
                  Pass as <code className="font-mono text-xs text-[#e6ebf2]">Authorization: Bearer &lt;key&gt;</code>{' '}
                  in Claude, Cursor, OpenClaw, n8n, or your custom bot.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {sessionState.mode === 'open' ? (
                  <p className="text-sm text-[#8a93a4]">
                    This local server is running in open mode without wallet accounts. Use{' '}
                    <Link to="/bots" className="font-medium text-[#3b82f6] underline">
                      the MCP guide
                    </Link>{' '}
                    to connect directly without an API key.
                  </p>
                ) : (
                  <>
                    <form onSubmit={handleCreateKey} className="flex flex-col gap-3 sm:flex-row">
                      <Input
                        value={newKeyLabel}
                        onChange={(e) => setNewKeyLabel(e.target.value)}
                        placeholder="Key label (e.g. Claude Desktop, OpenClaw)"
                        maxLength={40}
                      />
                      <Button type="submit" disabled={keys.length >= keyLimit}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        Create API key
                      </Button>
                    </form>

                    {revealedSecret && (
                      <div className="rounded-[10px] border border-[#22c55e]/30 bg-[#22c55e]/10 p-4">
                        <p className="text-xs font-medium text-[#22c55e]">
                          Copy this key now — it will not be shown again:
                        </p>
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-[8px] border border-[#22c55e]/30 bg-[#0e121d] px-3 py-2">
                          <code className="overflow-x-auto font-mono text-xs text-[#e6ebf2]">
                            {revealedSecret}
                          </code>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => copySecret(revealedSecret)}
                          >
                            {copiedSecret ? (
                              <Check className="h-3.5 w-3.5 text-[#22c55e]" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </Button>
                        </div>
                      </div>
                    )}

                    {keys.length > 0 ? (
                      <div className="divide-y divide-[#1d2433] rounded-[10px] border border-[#1d2433] bg-[#121827]">
                        {keys.map((k) => (
                          <div
                            key={k.id}
                            className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-medium text-[#e6ebf2]">{k.label}</span>
                                <code className="rounded bg-[#1d2534] px-2 py-0.5 font-mono text-xs text-[#8a93a4]">
                                  {k.hint}
                                </code>
                              </div>
                              <p className="mt-0.5 text-xs text-[#6b7587]">
                                Created {timeAgo(k.createdAt)}
                                {k.lastUsedAt ? ` · Last used ${timeAgo(k.lastUsedAt)}` : ' · Unused'}
                              </p>
                            </div>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleRevokeKey(k.id)}
                              className="text-[#ef4444] hover:border-[#ef4444]/40 hover:bg-[#ef4444]/10 hover:text-[#ef4444]"
                            >
                              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                              Revoke
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-[#6b7587]">
                        No active API keys yet. Create one above when you want a bot to check Exit Window autonomously.
                      </p>
                    )}
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
