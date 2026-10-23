import { useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Plus, Check, Star, Clock, Globe, Users, ArrowLeft, Tv } from 'lucide-react';
import MOVIES, { getSimilar } from '../data/movies';
import MovieRow from '../components/MovieRow';
import { useMovies } from '../context/MovieContext';

export default function MovieDetail() {
  const { id }   = useParams();
  const navigate = useNavigate();
  const { track, addToWatchlist, removeFromWatchlist, isInWatchlist, addToast, recommend } = useMovies();
  const scrollRef = useRef(null);

  const movie = MOVIES.find(m => m.id === Number(id));

  useEffect(() => {
    if (!movie) return;
    // Track movie open
    track('movie_open', movie.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Scroll depth tracking
    const onScroll = () => {
      const el = document.documentElement;
      const depth = parseFloat((el.scrollTop / (el.scrollHeight - el.clientHeight)).toFixed(2));
      if (depth > 0.1) track('scroll_depth', depth);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [movie?.id]);

  if (!movie) {
    return (
      <div className="page-content" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '80vh', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: '3rem' }}>🎬</div>
        <div style={{ fontSize: '1.2rem', fontWeight: 700 }}>Movie not found</div>
        <button className="btn btn-ghost" onClick={() => navigate(-1)}>Go back</button>
      </div>
    );
  }

  const similar = getSimilar(movie.id, 8);
  const inWL    = isInWatchlist(movie.id);

  const handleWatchlist = () => {
    if (inWL) { removeFromWatchlist(movie.id); addToast('Removed from watchlist', 'info'); }
    else       { addToWatchlist(movie); }
  };

  const handlePlay = () => {
    track('trailer_watch', movie.id);
    addToast(`Now playing: ${movie.title}`, 'success');
    // In Phase 2, this would open a video player
  };

  const handleGenreClick = (genre) => {
    track('genre_click', genre);
    recommend(); // Trigger recommendation update immediately on genre click
    addToast(`Genre filter: ${genre}`, 'info');
  };

  // Star rating display
  const stars = Math.round(movie.rating / 2);

  return (
    <div className="page-content">
      {/* ── Backdrop ── */}
      <div className="detail-backdrop">
        <div className="detail-backdrop-bg" style={{ background: movie.backdrop }} />
        <div className="detail-backdrop-fade" />
        <div className="detail-content">
          {/* Poster */}
          <div className="detail-poster" style={{ background: movie.poster }} />

          {/* Info */}
          <div className="detail-info anim-fade-in-up">
            {/* Back button */}
            <button
              className="btn btn-ghost btn-sm"
              style={{ marginBottom: 12, display: 'inline-flex', alignItems: 'center', gap: 6 }}
              onClick={() => navigate(-1)}
              id="back-btn"
            >
              <ArrowLeft size={14} /> Back
            </button>

            {/* Genres */}
            <div className="detail-genres">
              {movie.genres.map(g => (
                <span
                  key={g}
                  className="genre-tag"
                  onClick={() => handleGenreClick(g)}
                  id={`genre-tag-${g}`}
                >
                  {g}
                </span>
              ))}
            </div>

            <h1 className="detail-title">{movie.title}</h1>

            {/* Meta row */}
            <div className="detail-meta-row">
              <span className="rating">
                <Star size={16} fill="var(--gold)" stroke="none" />
                {movie.rating.toFixed(1)}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400, fontSize: '0.8rem' }}>
                  &nbsp;/ 10 ({(movie.votes / 1000).toFixed(0)}K votes)
                </span>
              </span>
              <span>·</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Clock size={13} /> {movie.duration} min
              </span>
              <span>·</span>
              <span>{movie.year}</span>
              <span>·</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <Globe size={13} /> {movie.language}
              </span>
            </div>

            <p className="detail-desc">{movie.description}</p>

            {/* Crew */}
            <div className="detail-crew">
              <div className="detail-crew-item">
                <label>Director</label>
                <span>{movie.director}</span>
              </div>
              <div className="detail-crew-item">
                <label>Stars</label>
                <span>{movie.cast.slice(0, 2).join(', ')}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="detail-actions">
              <button
                className="btn btn-primary btn-lg"
                onClick={handlePlay}
                id={`play-${movie.id}`}
              >
                <Play size={18} fill="#0f0f0f" /> Play
              </button>
              <button
                className={`btn btn-lg ${inWL ? 'btn-accent' : 'btn-secondary'}`}
                onClick={handleWatchlist}
                id={`wl-${movie.id}`}
              >
                {inWL ? <><Check size={16} /> In Watchlist</> : <><Plus size={16} /> Watchlist</>}
              </button>
              <button
                className="btn btn-secondary btn-lg"
                onClick={() => { track('genre_click', movie.genres[0]); recommend(); }}
                id={`similar-btn-${movie.id}`}
              >
                <Tv size={16} /> Similar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Similar movies ── */}
      {similar.length > 0 && (
        <div style={{ marginTop: 8 }}>
          <MovieRow title={`More like "${movie.title}"`} movies={similar} />
        </div>
      )}

      {/* Bottom padding */}
      <div style={{ height: 60 }} />
    </div>
  );
}
