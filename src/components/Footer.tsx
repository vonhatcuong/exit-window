import { Link } from 'react-router-dom';
import { PixelBrand } from './Navbar';

export function Footer() {
  return (
    <>
      <footer className="mx-auto max-w-[1260px] px-4 pt-12 pb-8 sm:px-6 lg:px-12">
        <div className="flex flex-col gap-5 border-b border-[#e6e6e1] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <PixelBrand />
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#5c5c5c]">
            <Link to="/app" className="hover:text-[#171717]">Markets</Link>
            <Link to="/app/wallet" className="hover:text-[#171717]">Wallet check</Link>
            <Link to="/live-proof" className="hover:text-[#171717]">Live proof</Link>
            <Link to="/bots" className="hover:text-[#171717]">For bots</Link>
            <a
              href="https://github.com/vonhatcuong/exit-window"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#171717]"
            >
              GitHub
            </a>
          </div>
        </div>
        <div className="flex flex-col gap-2 pt-4 text-xs text-[#737373] sm:flex-row sm:items-center sm:justify-between">
          <span>© Exit Window · Powered by CoinGecko &amp; Jupiter</span>
          <span>Read-only · Non-custodial</span>
        </div>
      </footer>
      <div className="footer-wave" aria-hidden="true" />
    </>
  );
}
