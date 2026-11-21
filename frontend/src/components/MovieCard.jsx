import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, Plus, Check, Star } from 'lucide-react';
import { useMovies } from '../context/MovieContext';

export default function MovieCard({ movie, compact = false, onClick, rank }) {
  const { addToWatchlist, removeFromWatchlist, isInWatchlist, track, recommend, setShowRecPanel, addToast } = useMovies();
  const hoverTimer = useRef(null);
  const navigate = useNavigate();
  const inWatchlist = isInWatchlist(movie.id);

  const handleMouseEnter = () => {
    track('movie_hover_start', movie.id);
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    // Dwell detection: if user hovers for >= 250ms, capture immediate interest signal
    hoverTimer.current = setTimeout(() => {
      track('movie_hover_dwell', movie.id);
    }, 250);
  };
  const handleMouseLeave = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    track('movie_hover_end', movie.id);
  };

  const handleClick = () => {
    track('movie_open', movie.id);
    if (onClick) { onClick(movie); return; }
    navigate(`/movie/${movie.id}`);
  };

  const handleWatchlist = (e) => {
    e.stopPropagation();
    inWatchlist ? removeFromWatchlist(movie.id) : addToWatchlist(movie);
  };

  return (
    <div
      className="movie-card anim-fade-in"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={handleClick}
      id={`movie-card-${movie.id}`}
      role="button"
      tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && handleClick()}
    >
      {/* Rank badge */}
      {rank && <div className="movie-card-rank">#{rank}</div>}

      {/* Poster */}
      <div className="movie-card-poster">
        <div
          className="movie-card-poster-bg"
          style={{ background: movie.poster, width: '100%', height: '100%' }}
        />
        {/* Hover overlay */}
        <div className="movie-card-overlay">
          <div className="movie-card-play">
            <Play size={18} fill="#0f0f0f" />
          </div>
          <div className="movie-card-actions">
            <button
              className={`movie-card-action${inWatchlist ? ' active' : ''}`}
              onClick={handleWatchlist}
              title={inWatchlist ? 'Remove from watchlist' : 'Add to watchlist'}
              id={`wl-btn-${movie.id}`}
            >
              {inWatchlist ? <Check size={13} /> : <Plus size={13} />}
            </button>
          </div>
        </div>
      </div>

      {/* Info */}
      <div className="movie-card-info">
        <div className="movie-card-title">{movie.title}</div>
        <div className="movie-card-meta">
          <span className="movie-card-rating">
            <Star size={11} fill="var(--gold)" stroke="none" />
            {movie.rating.toFixed(1)}
          </span>
          <span>·</span>
          <span>{movie.year}</span>
          <span>·</span>
          <span>{movie.duration}m</span>
        </div>
        {!compact && (
          <div className="movie-card-genre-tags">
            {movie.genres.slice(0, 2).map(g => (
              <span
                key={g}
                className="genre-tag"
                onClick={(e) => {
                  e.stopPropagation();
                  track('genre_click', g);
                  recommend({ genre: g });
                  setShowRecPanel(true);
                  addToast(`Filtered by ${g} mood`, 'info');
                }}
                style={{ cursor: 'pointer' }}
                title={`Filter recommendations by ${g}`}
              >
                {g}
              </span>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
