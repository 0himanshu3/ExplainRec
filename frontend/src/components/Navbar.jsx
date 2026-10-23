import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Search, X, Film, BookMarked, LayoutDashboard, Sparkles } from 'lucide-react';
import { useMovies } from '../context/MovieContext';
import { searchMovies } from '../data/movies';
import MovieCard from './MovieCard';

export default function Navbar() {
  const { userId, setUserId, watchlist, addToast } = useMovies();
  const [scrolled, setScrolled]   = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery]         = useState('');
  const [results, setResults]     = useState([]);
  const [showUserEdit, setShowUserEdit] = useState(false);
  const [tempId, setTempId]       = useState('');
  const searchRef = useRef(null);
  const navigate = useNavigate();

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
      if (e.key === 'Escape') { setSearchOpen(false); setQuery(''); setResults([]); }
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
          <button className="navbar-search-btn" onClick={() => setSearchOpen(true)} id="navbar-search-btn">
            <Search size={18} />
          </button>

          {userId ? (
            <div className="user-badge" onClick={() => { setTempId(userId); setShowUserEdit(true); }} id="user-badge">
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

      {/* User ID edit modal (inline in navbar) */}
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
