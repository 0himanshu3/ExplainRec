import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Info, Star, ChevronLeft, ChevronRight } from 'lucide-react';
import MOVIES, { getByGenre, getTopRated } from '../data/movies';
import MovieRow from '../components/MovieRow';
import { useMovies } from '../context/MovieContext';

// Featured movies for the hero carousel
const HERO_MOVIES = [1, 2, 3, 7, 11, 16].map(id => MOVIES.find(m => m.id === id)).filter(Boolean);

const ROWS = [
  { title: '🏆 Top Rated',             movies: getTopRated(12) },
  { title: '🎬 Action & Thriller',     movies: getByGenre('Action').slice(0, 10) },
  { title: '🚀 Sci-Fi Worlds',         movies: getByGenre('Sci-Fi').slice(0, 10) },
  { title: '🎭 Drama',                 movies: getByGenre('Drama').slice(0, 10) },
  { title: '🔍 Crime & Mystery',       movies: getByGenre('Crime').slice(0, 10) },
  { title: '😈 Horror',                movies: getByGenre('Horror').slice(0, 10) },
  { title: '✨ Animation',             movies: getByGenre('Animation').slice(0, 10) },
  { title: '💕 Romance',               movies: getByGenre('Romance').slice(0, 10) },
];

export default function Home() {
  const [heroIdx, setHeroIdx]   = useState(0);
  const [heroAnim, setHeroAnim] = useState(true);
  const { track, userId, setUserId, addToast } = useMovies();
  const [showWelcome, setShowWelcome] = useState(!userId);
  const [userInput, setUserInput] = useState('');
  const navigate = useNavigate();
  const heroTimer = useRef(null);

  // Hero auto-rotate every 6s
  useEffect(() => {
    heroTimer.current = setInterval(() => {
      setHeroAnim(false);
      setTimeout(() => {
        setHeroIdx(i => (i + 1) % HERO_MOVIES.length);
        setHeroAnim(true);
      }, 100);
    }, 6000);
    return () => clearInterval(heroTimer.current);
  }, []);

  const goHero = (i) => {
    setHeroAnim(false);
    clearInterval(heroTimer.current);
    setTimeout(() => { setHeroIdx(i); setHeroAnim(true); }, 100);
  };

  const hero = HERO_MOVIES[heroIdx];

  const handleHeroInfo = () => {
    track('movie_open', hero.id);
    navigate(`/movie/${hero.id}`);
  };

  const handleWelcomeSubmit = () => {
    const id = userInput.trim() || `user_${Math.floor(Math.random() * 999) + 1}`;
    setUserId(id);
    setShowWelcome(false);
    addToast(`Welcome, User ${id}! 🎬`, 'success');
  };

  return (
    <div className="page-content">

      {/* ── Welcome Modal ── */}
      {showWelcome && (
        <div className="modal-overlay">
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-logo">CINE<span>MATCH</span></div>
            <div style={{ textAlign: 'center', marginBottom: 24 }}>
              <div style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                Your AI-powered movie companion.<br />
                We learn your taste as you browse.
              </div>
            </div>
            <label className="modal-label">Enter a User ID</label>
            <input
              className="modal-input"
              placeholder="e.g. 1, 42, alice..."
              value={userInput}
              onChange={e => setUserInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleWelcomeSubmit()}
              autoFocus
              id="welcome-user-input"
            />
            <button
              className="btn btn-accent"
              style={{ width: '100%', padding: '13px', fontSize: '1rem' }}
              onClick={handleWelcomeSubmit}
              id="welcome-start-btn"
            >
              Start Exploring →
            </button>
            <div className="modal-hint">
              Your interactions help power smart recommendations.{' '}
              <span onClick={() => { setUserId('guest'); setShowWelcome(false); }}>
                Skip for now
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ── Hero Banner ── */}
      <div className="hero">
        <div
          className="hero-backdrop"
          style={{ background: hero.backdrop, transition: 'background 0.8s ease' }}
        />
        <div className="hero-fade" />

        <div
          className="hero-content"
          style={{ animation: heroAnim ? 'fadeInUp 0.5s ease forwards' : 'none' }}
        >
          <div className="hero-badge">✦ Featured Film</div>
          <h1 className="hero-title">{hero.title}</h1>
          <div className="hero-meta">
            <span className="hero-rating">
              <Star size={14} fill="var(--gold)" stroke="none" />
              {hero.rating.toFixed(1)}
            </span>
            <span className="stat-chip">{hero.year}</span>
            <span className="stat-chip">{hero.duration} min</span>
            <span className="stat-chip">{hero.language}</span>
            <span className="stat-chip">{hero.genres[0]}</span>
          </div>
          <p className="hero-desc">{hero.description}</p>
          <div className="hero-actions">
            <button className="btn btn-primary btn-lg" id={`hero-play-${hero.id}`}
              onClick={handleHeroInfo}>
              <Play size={18} fill="#0f0f0f" /> Play
            </button>
            <button className="btn btn-secondary btn-lg" id={`hero-info-${hero.id}`}
              onClick={handleHeroInfo}>
              <Info size={18} /> More Info
            </button>
          </div>
        </div>

        {/* Hero dots */}
        <div className="hero-indicators">
          {HERO_MOVIES.map((_, i) => (
            <div
              key={i}
              className={`hero-dot ${i === heroIdx ? 'active' : ''}`}
              onClick={() => goHero(i)}
              id={`hero-dot-${i}`}
            />
          ))}
        </div>
      </div>

      {/* ── Movie Rows ── */}
      {ROWS.map(row => (
        <MovieRow key={row.title} title={row.title} movies={row.movies} />
      ))}

      {/* Bottom padding */}
      <div style={{ height: 60 }} />
    </div>
  );
}
