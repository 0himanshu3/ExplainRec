import { BookMarked, Trash2, Play, Star } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMovies } from '../context/MovieContext';

export default function Watchlist() {
  const { watchlist, removeFromWatchlist, addToast } = useMovies();
  const navigate = useNavigate();

  const handleRemove = (movie) => {
    removeFromWatchlist(movie.id);
    addToast(`Removed "${movie.title}"`, 'info');
  };

  return (
    <div className="page-content">
      <div className="page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <BookMarked size={28} style={{ color: 'var(--accent)' }} />
          <h1 className="page-title">My Watchlist</h1>
        </div>
        <p className="page-subtitle">
          {watchlist.length > 0
            ? `${watchlist.length} movie${watchlist.length > 1 ? 's' : ''} saved`
            : 'No movies saved yet'}
        </p>
      </div>

      {watchlist.length === 0 ? (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', padding: '80px 24px', gap: 16,
          color: 'var(--text-muted)'
        }}>
          <div style={{ fontSize: '4rem' }}>🎬</div>
          <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--text-secondary)' }}>
            Your watchlist is empty
          </div>
          <div style={{ fontSize: '0.9rem', textAlign: 'center', maxWidth: 320 }}>
            Browse movies and click + to add them to your watchlist.
          </div>
          <button className="btn btn-accent" onClick={() => navigate('/browse')} id="browse-btn">
            Browse Movies →
          </button>
        </div>
      ) : (
        <div style={{ padding: '0 4% 60px', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {watchlist.map((movie, i) => (
            <div
              key={movie.id}
              style={{
                display: 'flex', gap: 18, alignItems: 'center',
                background: 'var(--bg-card)', border: '1px solid var(--border)',
                borderRadius: 'var(--radius-lg)', padding: '14px 18px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                animationDelay: `${i * 40}ms`,
              }}
              className="anim-fade-in"
              onClick={() => navigate(`/movie/${movie.id}`)}
              id={`wl-item-${movie.id}`}
            >
              {/* Rank */}
              <div style={{
                width: 32, textAlign: 'center',
                fontSize: '1.1rem', fontWeight: 900,
                color: 'var(--text-muted)'
              }}>
                {i + 1}
              </div>

              {/* Mini poster */}
              <div style={{
                width: 56, height: 80,
                borderRadius: 'var(--radius-md)',
                background: movie.poster, flexShrink: 0,
                border: '1px solid var(--border)'
              }} />

              {/* Info */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
                  {movie.title}
                </div>
                <div style={{
                  display: 'flex', gap: 10, alignItems: 'center',
                  color: 'var(--text-secondary)', fontSize: '0.8rem', flexWrap: 'wrap'
                }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 3, color: 'var(--gold)', fontWeight: 700 }}>
                    <Star size={11} fill="var(--gold)" stroke="none" />
                    {movie.rating.toFixed(1)}
                  </span>
                  <span>·</span>
                  <span>{movie.year}</span>
                  <span>·</span>
                  <span>{movie.genres.slice(0, 2).join(', ')}</span>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  className="btn btn-secondary btn-sm btn-icon"
                  onClick={e => { e.stopPropagation(); navigate(`/movie/${movie.id}`); }}
                  title="View details"
                  id={`wl-play-${movie.id}`}
                >
                  <Play size={14} />
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-icon"
                  onClick={e => { e.stopPropagation(); handleRemove(movie); }}
                  title="Remove"
                  id={`wl-remove-${movie.id}`}
                  style={{ color: 'var(--accent)' }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
