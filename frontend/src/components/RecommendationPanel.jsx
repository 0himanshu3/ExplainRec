import { X, Sparkles, TrendingUp, ArrowRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useMovies } from '../context/MovieContext';

export default function RecommendationPanel() {
  const { recommendations, showRecPanel, setShowRecPanel, tracker, recSource } = useMovies();
  const navigate = useNavigate();

  if (!showRecPanel || recommendations.length === 0) return null;

  const topGenres = tracker.preferred_genres_session.slice(0, 3);
  const signalCount = [
    tracker.genre_clicks.length > 0,
    tracker.search_count > 0,
    tracker.avg_hover_time_ms > 0,
    tracker.watchlist_adds > 0,
  ].filter(Boolean).length;

  return (
    <div className="rec-panel" id="rec-panel">
      {/* Header */}
      <div className="rec-panel-header">
        <div className="rec-panel-title">
          <Sparkles size={16} style={{ color: 'var(--accent)' }} />
          <span>For You</span>
          <span style={{
            fontSize: '0.65rem', fontWeight: 700, background: 'var(--accent)',
            color: 'white', padding: '1px 8px', borderRadius: 999
          }}>
            {recommendations.length}
          </span>
          <span style={{
            fontSize: '0.62rem', fontWeight: 600,
            background: recSource === 'colab' ? 'rgba(70,211,105,0.15)' : 'rgba(255,255,255,0.08)',
            color: recSource === 'colab' ? 'var(--green)' : 'var(--text-muted)',
            padding: '2px 7px', borderRadius: 999,
            border: `1px solid ${recSource === 'colab' ? 'rgba(70,211,105,0.3)' : 'var(--border)'}`,
            marginLeft: 4
          }}>
            {recSource === 'colab' ? 'Colab AI' : 'Local'}
          </span>
        </div>
        <button
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => setShowRecPanel(false)}
          id="close-rec-panel"
        >
          <X size={16} />
        </button>
      </div>

      {/* Signal context */}
      <div style={{
        padding: '10px 14px',
        borderBottom: '1px solid var(--border)',
        display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center'
      }}>
        <TrendingUp size={13} style={{ color: 'var(--text-muted)' }} />
        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginRight: 4 }}>
          Based on:
        </span>
        {topGenres.map(g => (
          <span key={g} className="rec-signal-badge">{g}</span>
        ))}
        {tracker.search_count > 0 && (
          <span className="rec-signal-badge">{tracker.search_count} search{tracker.search_count > 1 ? 'es' : ''}</span>
        )}
        {tracker.avg_hover_time_ms > 0 && (
          <span className="rec-signal-badge">hover signals</span>
        )}
        {signalCount === 0 && (
          <span className="rec-signal-badge">top rated</span>
        )}
      </div>

      {/* Recommendations list */}
      <div className="rec-panel-body">
        {recommendations.map(({ movie, score, reason, aspectScores, evidenceQuote, citations }, i) => (
          <div
            key={movie.id}
            className="rec-item"
            onClick={() => { navigate(`/movie/${movie.id}`); setShowRecPanel(false); }}
            id={`rec-item-${movie.id}`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            {/* Mini poster */}
            <div
              className="rec-item-poster"
              style={{ background: movie.poster }}
            />
            <div className="rec-item-info">
              <div className="rec-item-title">{movie.title}</div>
              <div className="rec-item-reason">{reason}</div>

              {/* Review Evidence Quote & Citation */}
              {evidenceQuote && (() => {
                const cleanQuote = evidenceQuote
                  .replace(/^Recommended for its praised [a-z]+:\s*"?/i, '')
                  .replace(/"?\s*\[[a-zA-Z0-9_\-\.]+\.parquet:\d+\]\.?$/, '')
                  .replace(/^["']|["']$/g, '')
                  .trim();
                return (
                  <div style={{
                    fontSize: '0.68rem',
                    fontStyle: 'italic',
                    color: 'var(--text-secondary)',
                    background: 'rgba(255,255,255,0.04)',
                    padding: '4px 7px',
                    borderRadius: 4,
                    marginTop: 4,
                    lineHeight: 1.35
                  }}>
                    "{cleanQuote.length > 90 ? cleanQuote.slice(0, 90) + '...' : cleanQuote}"
                    {citations && citations.length > 0 && (
                      <span style={{ color: 'var(--accent)', marginLeft: 5, fontStyle: 'normal', fontSize: '0.62rem', fontWeight: 600 }}>
                        [{citations[0]}]
                      </span>
                    )}
                  </div>
                );
              })()}

              {/* Aspect Badges */}
              {aspectScores && Object.keys(aspectScores).length > 0 && (
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 4 }}>
                  {Object.entries(aspectScores).slice(0, 3).map(([asp, val]) => (
                    <span key={asp} style={{
                      fontSize: '0.6rem',
                      padding: '1px 5px',
                      borderRadius: 999,
                      background: 'rgba(99,102,241,0.12)',
                      color: 'var(--accent)',
                      border: '1px solid rgba(99,102,241,0.25)',
                      textTransform: 'capitalize'
                    }}>
                      {asp} {Math.round(val * 100)}%
                    </span>
                  ))}
                </div>
              )}

              <div className="rec-item-score">
                <TrendingUp size={11} />
                {Math.round(score * 100)}% match
                <span style={{ marginLeft: 4, color: 'var(--gold)', fontSize: '0.68rem' }}>
                  ★ {movie.rating}
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div style={{
        padding: '12px 14px',
        borderTop: '1px solid var(--border)',
        display: 'flex', justifyContent: 'flex-end'
      }}>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => { navigate('/browse'); setShowRecPanel(false); }}
          id="browse-more-btn"
        >
          Browse all <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}
