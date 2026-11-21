import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, X, Film, BookMarked, LayoutDashboard, Sparkles, Cpu, Radio, CheckCircle2, AlertCircle, RefreshCw } from 'lucide-react';
import { useMovies } from '../context/MovieContext';
import { searchMovies } from '../data/movies';
import MovieCard from './MovieCard';

export default function Navbar() {
  const {
    userId, setUserId, watchlist, addToast,
    colabUrl, saveColabUrl, colabStatus, testColabConnection,
    recommend, isRecommending,
    recommendations, showRecPanel, setShowRecPanel
  } = useMovies();

  const [scrolled, setScrolled]   = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery]         = useState('');
  const [results, setResults]     = useState([]);
  const [showUserEdit, setShowUserEdit] = useState(false);
  const [tempId, setTempId]       = useState('');

  // Colab modal state
  const [showColabModal, setShowColabModal] = useState(false);
  const [tempColabUrl, setTempColabUrl]   = useState(colabUrl || '');
  const [isTesting, setIsTesting]         = useState(false);

  const searchRef = useRef(null);
  const navigate = useNavigate();

  // Keep tempColabUrl in sync when colabUrl changes
  useEffect(() => {
    setTempColabUrl(colabUrl || '');
  }, [colabUrl]);

  // Scroll listener
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Debounced search
  useEffect(() => {
    if (!query.trim()) { setResults([]); return; }
    const t = setTimeout(() => setResults(searchMovies(query)), 250);
    return () => clearTimeout(t);
  }, [query]);

  // Close on Escape
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setQuery('');
        setResults([]);
        setShowColabModal(false);
        setShowUserEdit(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Focus input when opened
  useEffect(() => {
    if (searchOpen && searchRef.current) searchRef.current.focus();
  }, [searchOpen]);

  const handleSearchResult = (movie) => {
    setSearchOpen(false); setQuery(''); setResults([]);
    navigate(`/movie/${movie.id}`);
  };

  const initials = (id) => (id || 'U').slice(0, 2).toUpperCase();

  const handleTestColab = async () => {
    if (!tempColabUrl.trim()) return;
    setIsTesting(true);
    const ok = await testColabConnection(tempColabUrl.trim());
    setIsTesting(false);
    if (ok) {
      addToast('Ping successful! Colab Model API is online.', 'success');
    } else {
      addToast('Could not reach Colab /health. Ensure cell is running in Colab.', 'error');
    }
  };

  const handleSaveColab = () => {
    saveColabUrl(tempColabUrl);
    setShowColabModal(false);
  };

  return (
    <>
      <nav className={`navbar ${scrolled ? 'scrolled' : ''}`}>
        {/* Logo */}
        <Link to="/" className="navbar-logo">
          CINE<span>MATCH</span>
        </Link>

        {/* Nav links */}
        <div className="navbar-nav">
          <NavLink to="/"          className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}>Home</NavLink>
          <NavLink to="/browse"    className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}>Browse</NavLink>
          <NavLink to="/watchlist" className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}>Watchlist
            {watchlist.length > 0 && (
              <span style={{ marginLeft: 4, background: 'var(--accent)', color: 'white',
                fontSize: '0.6rem', fontWeight: 800, padding: '1px 6px',
                borderRadius: 999, verticalAlign: 'middle' }}>
                {watchlist.length}
              </span>
            )}
          </NavLink>
          <NavLink to="/dashboard" className={({ isActive }) => `navbar-link${isActive ? ' active' : ''}`}>Dashboard</NavLink>
        </div>

        {/* Right side */}
        <div className="navbar-right">
          <button className="navbar-search-btn" onClick={() => setSearchOpen(true)} id="navbar-search-btn" title="Search movies">
            <Search size={18} />
          </button>

          {/* For You Recommendations Toggle */}
          <button
            onClick={() => {
              if (!showRecPanel && recommendations.length === 0) {
                recommend();
              }
              setShowRecPanel(prev => !prev);
            }}
            id="for-you-toggle-btn"
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: showRecPanel ? 'rgba(99,102,241,0.2)' : 'var(--bg-glass-hover)',
              border: `1px solid ${showRecPanel ? 'var(--accent)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-pill)',
              padding: '5px 12px',
              fontSize: '0.74rem',
              fontWeight: 600,
              color: showRecPanel ? 'var(--accent)' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            title="Toggle For You Recommendations"
          >
            <Sparkles size={13} style={{ color: 'var(--accent)' }} />
            <span>For You</span>
            {recommendations.length > 0 && (
              <span style={{
                background: 'var(--accent)', color: 'white',
                fontSize: '0.62rem', fontWeight: 700, padding: '0 5px',
                borderRadius: 999
              }}>
                {recommendations.length}
              </span>
            )}
          </button>

          {/* Colab Status Pill */}
          <button
            onClick={() => setShowColabModal(true)}
            id="colab-status-btn"
            style={{
              display: 'flex', alignItems: 'center', gap: 7,
              background: colabStatus === 'connected' ? 'rgba(70,211,105,0.12)' : 'var(--bg-glass-hover)',
              border: `1px solid ${colabStatus === 'connected' ? 'rgba(70,211,105,0.35)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-pill)',
              padding: '5px 12px',
              fontSize: '0.74rem',
              fontWeight: 600,
              color: colabStatus === 'connected' ? 'var(--green)' : 'var(--text-secondary)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
            title="Configure Google Colab Model Connection"
          >
            <div style={{
              width: 7, height: 7, borderRadius: '50%',
              background: colabStatus === 'connected' ? 'var(--green)' : colabStatus === 'error' ? 'var(--accent)' : 'var(--text-muted)',
              boxShadow: colabStatus === 'connected' ? '0 0 8px var(--green)' : 'none'
            }} />
            <Cpu size={13} />
            <span>
              {colabStatus === 'connected' ? 'Colab AI' : colabStatus === 'connecting' ? 'Connecting...' : colabStatus === 'error' ? 'Colab Offline' : 'Connect Colab'}
            </span>
          </button>

          {/* User ID Pill */}
          {userId ? (
            <div className="user-badge" onClick={() => { setTempId(userId); setShowUserEdit(true); }} id="user-badge" title="Change User ID">
              <div className="user-avatar">{initials(userId)}</div>
              <span>User {userId}</span>
            </div>
          ) : (
            <button className="btn btn-accent btn-sm" onClick={() => setShowUserEdit(true)} id="set-user-btn">
              <Sparkles size={13} /> Set User ID
            </button>
          )}
        </div>
      </nav>

      {/* ── Colab Connection Modal ── */}
      {showColabModal && (
        <div className="modal-overlay" onClick={() => setShowColabModal(false)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <Cpu size={22} style={{ color: 'var(--accent)' }} />
              <div className="modal-logo" style={{ margin: 0 }}>COLAB<span>AI BRIDGE</span></div>
            </div>
            <div className="modal-subtitle" style={{ marginBottom: 18 }}>
              Connect your Google Colab trained model via ngrok to blend <strong>historical user persona</strong> with <strong>real-time mood swings</strong>.
            </div>

            <label className="modal-label">Public Colab Tunnel URL (ngrok)</label>
            <input
              className="modal-input"
              type="url"
              placeholder="https://xxxx-xx-xx.ngrok-free.app"
              value={tempColabUrl}
              onChange={e => setTempColabUrl(e.target.value)}
              id="colab-url-input"
              autoFocus
            />

            {/* Status indicator bar */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              background: 'rgba(0,0,0,0.3)', padding: '10px 14px', borderRadius: 'var(--radius-md)',
              border: '1px solid var(--border)', marginBottom: 16
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem' }}>
                <span style={{
                  width: 8, height: 8, borderRadius: '50%',
                  background: colabStatus === 'connected' ? 'var(--green)' : colabStatus === 'error' ? 'var(--accent)' : 'var(--text-muted)'
                }} />
                <span style={{ color: 'var(--text-secondary)' }}>Status:</span>
                <strong style={{
                  color: colabStatus === 'connected' ? 'var(--green)' : colabStatus === 'error' ? 'var(--accent)' : 'var(--text-muted)'
                }}>
                  {colabStatus === 'connected' ? 'Connected & Healthy' : colabStatus === 'connecting' ? 'Pinging endpoint...' : colabStatus === 'error' ? 'Unreachable' : 'Not Connected'}
                </strong>
              </div>

              <button
                className="btn btn-ghost btn-sm"
                onClick={handleTestColab}
                disabled={isTesting || !tempColabUrl.trim()}
                style={{ fontSize: '0.72rem', padding: '3px 8px' }}
              >
                <RefreshCw size={12} className={isTesting ? 'spin' : ''} />
                {isTesting ? 'Testing...' : 'Ping /health'}
              </button>
            </div>

            {/* Architecture Explainer Pill */}
            <div style={{
              fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.5,
              background: 'var(--bg-glass-hover)', padding: '10px 12px', borderRadius: 'var(--radius-md)',
              marginBottom: 20
            }}>
              💡 <strong>How it works:</strong> If connected, your Colab endpoint takes your User ID model predictions and re-ranks them dynamically based on your current session's genre searches, hover times, and trailer clicks.
            </div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                className="btn btn-accent"
                style={{ flex: 1 }}
                onClick={handleSaveColab}
                id="save-colab-btn"
              >
                Save & Connect
              </button>

              {colabUrl && (
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    saveColabUrl('');
                    setTempColabUrl('');
                    setShowColabModal(false);
                  }}
                  title="Clear Colab URL and use local mode"
                >
                  Disconnect
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* User ID edit modal */}
      {showUserEdit && (
        <div className="modal-overlay" onClick={() => setShowUserEdit(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="modal-logo">CINE<span>MATCH</span></div>
            <div className="modal-subtitle">Enter your User ID for personalised recommendations</div>
            <label className="modal-label">User ID</label>
            <input
              className="modal-input"
              type="text"
              placeholder="e.g. 42 or alice"
              value={tempId}
              onChange={e => setTempId(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && tempId.trim()) {
                  setUserId(tempId.trim());
                  setShowUserEdit(false);
                  addToast(`Welcome back, User ${tempId.trim()}!`, 'success');
                }
              }}
              autoFocus
              id="user-id-input"
            />
            <button
              className="btn btn-accent"
              style={{ width: '100%' }}
              id="confirm-user-btn"
              onClick={() => {
                if (tempId.trim()) {
                  setUserId(tempId.trim());
                  setShowUserEdit(false);
                  addToast(`Welcome back, User ${tempId.trim()}!`, 'success');
                }
              }}
            >
              Confirm
            </button>
            <div className="modal-hint">
              No account needed.{' '}
              <span onClick={() => {
                const anon = `anon_${Math.random().toString(36).slice(2, 7)}`;
                setUserId(anon); setShowUserEdit(false);
                addToast(`Browsing anonymously as ${anon}`, 'info');
              }}>
                Browse anonymously
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Search overlay */}
      {searchOpen && (
        <div className="search-overlay" onClick={() => { setSearchOpen(false); setQuery(''); setResults([]); }}>
          <div className="search-box" onClick={e => e.stopPropagation()}>
            <div className="search-input-wrap">
              <Search size={20} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                ref={searchRef}
                className="search-input"
                placeholder="Search movies, directors, genres..."
                value={query}
                onChange={e => setQuery(e.target.value)}
                id="search-input"
              />
              {query && (
                <button onClick={() => { setQuery(''); setResults([]); }}
                  style={{ color: 'var(--text-muted)' }}>
                  <X size={18} />
                </button>
              )}
            </div>
            {results.length > 0 && (
              <div className="search-results">
                {results.map(movie => (
                  <MovieCard
                    key={movie.id}
                    movie={movie}
                    compact
                    onClick={() => handleSearchResult(movie)}
                  />
                ))}
              </div>
            )}
            {query.length > 1 && results.length === 0 && (
              <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem', marginTop: 8 }}>
                No results for "<strong>{query}</strong>"
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
