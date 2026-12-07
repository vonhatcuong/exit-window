import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LandingPage } from '@/pages/LandingPage';
import { LiveProofPage } from '@/pages/LiveProofPage';
import { BotsPage } from '@/pages/BotsPage';
import { LoginPage } from '@/pages/LoginPage';
import KolsPage from '@/pages/KolsPage';
import RadarPage from '@/pages/RadarPage';
import AppPage from '@/pages/AppPage';
import WalletPage from '@/pages/WalletPage';
import SettingsPage from '@/pages/SettingsPage';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/kols" element={<KolsPage />} />
        <Route path="/radar" element={<RadarPage />} />
        <Route path="/live-proof" element={<LiveProofPage />} />
        <Route path="/bots" element={<BotsPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<AppPage />} />
        <Route path="/app/markets/:mint" element={<AppPage />} />
        <Route path="/app/markets/:mint/:feature" element={<AppPage />} />
        <Route path="/app/wallet" element={<WalletPage />} />
        <Route path="/app/settings" element={<SettingsPage />} />
        <Route path="/audit" element={<Navigate to="/live-proof" replace />} />
        <Route path="/settings" element={<Navigate to="/app/settings" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
