import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { MovieProvider } from './context/MovieContext';
import Navbar from './components/Navbar';
import RecommendationPanel from './components/RecommendationPanel';
import BehaviorDebugPanel from './components/BehaviorDebugPanel';
import ToastContainer from './components/ToastContainer';
import Home from './pages/Home';
import Browse from './pages/Browse';
import MovieDetail from './pages/MovieDetail';
import Watchlist from './pages/Watchlist';
import Dashboard from './pages/Dashboard';

function AppShell() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/"           element={<Home />} />
        <Route path="/browse"     element={<Browse />} />
        <Route path="/movie/:id"  element={<MovieDetail />} />
        <Route path="/watchlist"  element={<Watchlist />} />
        <Route path="/dashboard"  element={<Dashboard />} />
        {/* 404 */}
        <Route path="*" element={
          <div style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center',
            justifyContent: 'center', minHeight: '100vh', gap: 16,
            color: 'var(--text-muted)'
          }}>
            <div style={{ fontSize: '4rem' }}>404</div>
            <div style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>Page not found</div>
          </div>
        } />
      </Routes>
      {/* Global overlay components */}
      <RecommendationPanel />
      <BehaviorDebugPanel />
      <ToastContainer />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <MovieProvider>
        <AppShell />
      </MovieProvider>
    </BrowserRouter>
  );
}
