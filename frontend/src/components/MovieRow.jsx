import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import MovieCard from './MovieCard';

export default function MovieRow({ title, movies, showRank = false }) {
  const rowRef = useRef(null);

  const scroll = (dir) => {
    if (!rowRef.current) return;
    rowRef.current.scrollBy({ left: dir * 650, behavior: 'smooth' });
  };

  if (!movies || movies.length === 0) return null;

  return (
    <section className="section">
      <div className="section-header">
        <h2 className="section-title">{title}</h2>
      </div>
      <div className="movie-row-wrap">
        <button className="movie-row-arrow left" onClick={() => scroll(-1)} aria-label="scroll left">
          <ChevronLeft size={20} />
        </button>
        <div className="movie-row" ref={rowRef}>
          {movies.map((movie, i) => (
            <MovieCard
              key={movie.id}
              movie={movie}
              rank={showRank ? i + 1 : undefined}
            />
          ))}
        </div>
        <button className="movie-row-arrow right" onClick={() => scroll(1)} aria-label="scroll right">
          <ChevronRight size={20} />
        </button>
      </div>
    </section>
  );
}
