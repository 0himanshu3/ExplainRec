import { useState, useMemo } from 'react';
import { Search, SlidersHorizontal, Star, X } from 'lucide-react';
import MOVIES, { GENRES, searchMovies } from '../data/movies';
import MovieCard from '../components/MovieCard';
import { useMovies } from '../context/MovieContext';

const SORT_OPTIONS = [
  { value: 'popularity', label: 'Most Popular' },
  { value: 'rating',     label: 'Highest Rated' },
  { value: 'year_desc',  label: 'Newest First' },
  { value: 'year_asc',   label: 'Oldest First' },
  { value: 'title',      label: 'A → Z' },
];

const sortFn = (movies, sort) => {
  const m = [...movies];
  if (sort === 'rating')    return m.sort((a, b) => b.rating - a.rating);
  if (sort === 'year_desc') return m.sort((a, b) => b.year - a.year);
  if (sort === 'year_asc')  return m.sort((a, b) => a.year - b.year);
  if (sort === 'title')     return m.sort((a, b) => a.title.localeCompare(b.title));
  return m.sort((a, b) => b.votes - a.votes); // popularity
};

export default function Browse() {
  const { track, recommend } = useMovies();
  const [query, setQuery]         = useState('');
  const [activeGenres, setActiveGenres] = useState([]);
  const [sort, setSort]           = useState('popularity');
  const [minRating, setMinRating] = useState(0);

  const toggleGenre = (genre) => {
    track('genre_click', genre);
    setActiveGenres(prev =>
      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
    );
    recommend();
  };

  const handleSearch = (q) => {
    setQuery(q);
    if (q.trim().length >= 2) track('search', q.trim());
  };

  const handleSort = (s) => {
    setSort(s);
    track('sort_change', s);
  };

  const filtered = useMemo(() => {
    let base = query.trim().length >= 2 ? searchMovies(query) : MOVIES;
    if (activeGenres.length > 0) {
      base = base.filter(m => activeGenres.some(g => m.genres.includes(g)));
    }
    if (minRating > 0) {
      base = base.filter(m => m.rating >= minRating);
    }
    return sortFn(base, sort);
  }, [query, activeGenres, sort, minRating]);

  return (
    <div className="page-content">
      {/* Page header */}
      <div className="page-header">
        <h1 className="page-title">Browse Movies</h1>
        <p className="page-subtitle">{filtered.length} movies · Your interactions refine recommendations</p>
      </div>

      {/* Search bar */}
      <div style={{ padding: '0 4% 16px', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="search-input-wrap" style={{
          flex: 1, minWidth: 240, maxWidth: 420,
          background: 'var(--bg-card)', borderRadius: 'var(--radius-md)',
          marginBottom: 0
        }}>
          <Search size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
          <input
            className="search-input"
            style={{ fontSize: '0.9rem' }}
            placeholder="Search movies, directors..."
            value={query}
            onChange={e => handleSearch(e.target.value)}
            id="browse-search"
          />
          {query && (
            <button onClick={() => setQuery('')} style={{ color: 'var(--text-muted)' }}>
              <X size={15} />
            </button>
          )}
        </div>

        {/* Sort */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <SlidersHorizontal size={15} style={{ color: 'var(--text-muted)' }} />
          <select
            value={sort}
            onChange={e => handleSort(e.target.value)}
            id="sort-select"
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
              padding: '7px 12px', fontSize: '0.82rem', fontWeight: 600,
              cursor: 'pointer', outline: 'none'
            }}
          >
            {SORT_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
        </div>

        {/* Min rating */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Star size={14} fill="var(--gold)" stroke="none" />
          <select
            value={minRating}
            onChange={e => setMinRating(Number(e.target.value))}
            id="rating-filter"
            style={{
              background: 'var(--bg-card)', border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)', color: 'var(--text-primary)',
              padding: '7px 12px', fontSize: '0.82rem', fontWeight: 600,
              cursor: 'pointer', outline: 'none'
            }}
          >
            <option value={0}>Any Rating</option>
            <option value={7}>7.0+</option>
            <option value={7.5}>7.5+</option>
            <option value={8}>8.0+</option>
            <option value={8.5}>8.5+</option>
            <option value={9}>9.0+</option>
          </select>
        </div>
      </div>

      {/* Genre filter pills */}
      <div className="genre-filter-bar">
        {activeGenres.length > 0 && (
          <button
            className="genre-pill"
            style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            onClick={() => setActiveGenres([])}
            id="clear-genres-btn"
          >
            <X size={12} /> Clear
          </button>
        )}
        {GENRES.map(g => (
          <button
            key={g}
            className={`genre-pill${activeGenres.includes(g) ? ' active' : ''}`}
            onClick={() => toggleGenre(g)}
            id={`genre-pill-${g}`}
          >
            {g}
          </button>
        ))}
      </div>

      {/* Movie Grid */}
      {filtered.length > 0 ? (
        <div className="movie-grid">
          {filtered.map(movie => (
            <MovieCard key={movie.id} movie={movie} />
          ))}
        </div>
      ) : (
        <div style={{
          textAlign: 'center', padding: '80px 24px',
          color: 'var(--text-muted)', fontSize: '1rem'
        }}>
          <div style={{ fontSize: '3rem', marginBottom: 12 }}>🎬</div>
          <div style={{ fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>No movies found</div>
          <div style={{ fontSize: '0.85rem' }}>Try a different search or genre filter</div>
        </div>
      )}

      <div style={{ height: 60 }} />
    </div>
  );
}
