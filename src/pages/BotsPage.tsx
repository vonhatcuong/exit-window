import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { BOT_LOGOS } from '@/lib/markets';

const MCP_SNIPPET = `{
  "mcpServers": {
    "exit-window": {
      "url": "https://exit-window.ahaform.tech/mcp",
      "headers": {
        "Authorization": "Bearer YOUR_EXIT_WINDOW_KEY"
      }
    }
  }
}`;

const REST_SNIPPET = `curl -s -X POST https://exit-window.ahaform.tech/api/exit-plan \\
  -H "Authorization: Bearer YOUR_EXIT_WINDOW_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"mint":"JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN","sizeUsd":5000}'`;

const WEBHOOK_SNIPPET = `// Create an Exit Watch with webhook alerts in Settings or POST /api/watches
{
  "mint": "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
  "positionUsd": 5000,
  "horizonHours": 24,
  "participationPct": 5,
  "webhookUrl": "https://your-bot.example.com/exit-alert"
}`;

export function BotsPage() {
  const [copied, setCopied] = useState('');

  function copy(id: string, text: string) {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(id);
    setTimeout(() => setCopied(''), 1800);
  }

  return (
    <div className="min-h-screen bg-[#0c101b] text-[#e6ebf2]">
      <Navbar />
      <main className="mx-auto max-w-[1080px] px-4 pt-20 pb-12 sm:px-6">
        <Badge variant="violet">Autonomous Execution · Read-only</Badge>
        <h1 className="mt-3 text-3xl font-medium tracking-[-0.03em] text-[#e6ebf2] sm:text-4xl">
          Connect Exit Window to your bots &amp; AI agents
        </h1>
        <p className="mt-3 max-w-[58ch] text-sm text-[#8a93a4] sm:text-base">
          Give OpenClaw, Muse, Claude Code, Cursor, Codex, Manus, elizaOS, or your Telegram/n8n workflows live pre-trade exit depth checks without touching wallet funds.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {BOT_LOGOS.map((bot) => (
            <div key={bot.name} className="flex items-center gap-2.5 rounded-[10px] border border-[#1d2433] bg-[#0e121d] px-3.5 py-3">
              <img src={bot.src} alt={bot.name} className="h-5 w-5 rounded object-contain" />
              <span className="text-sm font-medium text-[#e6ebf2]">{bot.name}</span>
            </div>
          ))}
        </div>

        <Card className="mt-8 p-5 sm:p-6">
          <Tabs defaultValue="mcp">
            <TabsList className="w-full justify-start overflow-x-auto">
              <TabsTrigger value="mcp">OpenClaw · Muse · MCP</TabsTrigger>
              <TabsTrigger value="rest">HTTP REST API</TabsTrigger>
              <TabsTrigger value="webhook">Telegram &amp; n8n Webhook</TabsTrigger>
            </TabsList>

            {[
              { id: 'mcp', title: 'Streamable MCP Server (/mcp)', code: MCP_SNIPPET },
              { id: 'rest', title: 'Single-call Exit Plan API', code: REST_SNIPPET },
              { id: 'webhook', title: 'Signed Alerts When Risk Changes', code: WEBHOOK_SNIPPET },
            ].map((item) => (
              <TabsContent key={item.id} value={item.id} className="mt-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <strong className="text-sm font-semibold text-[#e6ebf2]">{item.title}</strong>
                  <Button variant="outline" size="sm" onClick={() => copy(item.id, item.code)}>
                    {copied === item.id ? <Check className="h-3.5 w-3.5 text-[#22c55e]" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied === item.id ? 'Copied' : 'Copy'}</span>
                  </Button>
                </div>
                <pre className="overflow-x-auto rounded-[10px] border border-[#1d2433] bg-[#121827] p-4 font-mono text-xs leading-relaxed text-[#e6ebf2]">
                  {item.code}
                </pre>
              </TabsContent>
            ))}
          </Tabs>
        </Card>
      </main>
      <Footer />
    </div>
  );
}
