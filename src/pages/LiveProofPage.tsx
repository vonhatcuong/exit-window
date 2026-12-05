import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { formatUsd, shortAddr, timeAgo, type LiveProofRow } from '@/lib/markets';

export function LiveProofPage() {
  const [rows, setRows] = useState<LiveProofRow[]>([]);
  const [filter, setFilter] = useState<string>('ALL');
  const [everyMin, setEveryMin] = useState(5);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/live-proof')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.checkEveryMinutes) setEveryMin(data.checkEveryMinutes);
        if (Array.isArray(data?.rows)) setRows(data.rows);
      })
      .finally(() => setLoading(false));
  }, []);

  const filtered = filter === 'ALL' ? rows : rows.filter((r) => r.symbol === filter);

  return (
    <div className="min-h-screen bg-[#f7f7f4] text-[#171717]">
      <Navbar />
      <main className="mx-auto max-w-[1260px] px-4 pt-24 pb-12 sm:px-6 lg:px-12">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <Badge variant="emerald">Live Proof · Every {everyMin} min</Badge>
            <h1 className="mt-3 text-3xl font-normal tracking-[-0.028em] sm:text-4xl">
              Real purchases, re-checked live
            </h1>
            <p className="mt-2 max-w-[56ch] text-sm text-[#5c5c5c] sm:text-base">
              Our server automatically tracks real USDC buys on Solana and compares immediate Jupiter quotes with stressed exit depth—zero synthetic numbers.
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-[#e6e6e1] bg-white p-1 self-start">
            {['ALL', 'JUP', 'JitoSOL', 'WIF'].map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => setFilter(sym)}
                className={`rounded-md px-3 py-1 text-xs font-semibold cursor-pointer ${
                  filter === sym ? 'bg-[#171717] text-white' : 'text-[#5c5c5c] hover:text-[#171717]'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>

        <Card className="mt-6 p-4 sm:p-6">
          {loading ? (
            <p className="text-sm text-[#5c5c5c]">Loading live checks…</p>
          ) : !filtered.length ? (
            <p className="text-sm text-[#5c5c5c]">No checks recorded yet for this market filter.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Checked</TableHead>
                  <TableHead>Token</TableHead>
                  <TableHead>Real buy tx</TableHead>
                  <TableHead>Buy size</TableHead>
                  <TableHead>Live Jupiter quote</TableHead>
                  <TableHead>Pool</TableHead>
                  <TableHead>Result</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.slice(0, 30).map((row, idx) => {
                  const ok = row.assessment?.verdict === 'fits_under_stress';
                  return (
                    <TableRow key={`${row.symbol}-${row.checkedAt}-${idx}`}>
                      <TableCell>{timeAgo(row.checkedAt)}</TableCell>
                      <TableCell><b className="text-[#171717]">{row.symbol}</b></TableCell>
                      <TableCell>
                        {row.sample?.tx ? (
                          <a
                            href={`https://solscan.io/tx/${row.sample.tx}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-[#dfd9f6] bg-[#f3f0fc] px-2 py-0.5 font-mono text-xs text-[#5b45b8]"
                          >
                            {shortAddr(row.sample.tx, 8, 5)} <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : '—'}
                      </TableCell>
                      <TableCell>{formatUsd(row.sample?.inputUsdc)}</TableCell>
                      <TableCell>{row.quote?.outputUsdc ? formatUsd(row.quote.outputUsdc) : 'Pending'}</TableCell>
                      <TableCell className="font-mono text-xs">{row.sample?.dex ?? '—'} ({shortAddr(row.sample?.pool, 5, 4)})</TableCell>
                      <TableCell>
                        <Badge variant={ok ? 'emerald' : 'amber'}>
                          {ok ? 'Safe to sell' : 'Pool dependent'}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </Card>
      </main>
      <Footer />
    </div>
  );
}
