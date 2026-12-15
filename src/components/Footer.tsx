import { Link } from 'react-router-dom';

export function Footer() {
  return (
    <footer className="mt-8 border-t border-[#1d2433] bg-[#071120] py-5">
      <div className="mx-auto flex max-w-[1080px] flex-col gap-3 px-4 text-[11px] text-[#6b7587] sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span>
            Exit Window · Data by{' '}
            <a href="https://www.coingecko.com/en/api" target="_blank" rel="noopener noreferrer" className="underline hover:text-[#e6ebf2]">
              CoinGecko
            </a>{' '}
            &amp; Jupiter · Read-only · Non-custodial
          </span>
          <span className="hidden text-[#2f3746] sm:inline">·</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#8a93a4]">
            <Link to="/app" className="hover:text-[#e6ebf2]">Markets</Link>
            <Link to="/radar" className="hover:text-[#e6ebf2]">Whale Radar</Link>
            <Link to="/app/wallet" className="hover:text-[#e6ebf2]">Wallet</Link>
            <Link to="/live-proof" className="hover:text-[#e6ebf2]">Live proof</Link>
            <Link to="/bots" className="hover:text-[#e6ebf2]">For bots</Link>
            <a
              href="https://github.com/vonhatcuong/exit-window"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#e6ebf2]"
            >
              GitHub
            </a>
          </div>
        </div>
        <span className="font-mono tracking-[0.04em] text-[#6b7587]">SOLANA MAINNET</span>
      </div>
    </footer>
  );
}
