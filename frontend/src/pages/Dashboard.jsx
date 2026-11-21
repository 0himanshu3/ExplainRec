import { LayoutDashboard, Activity, Cpu, Clock, Search, BookMarked,
  MousePointer, TrendingUp, Braces, ChevronRight, Sparkles } from 'lucide-react';
import { useMovies } from '../context/MovieContext';

const StatCard = ({ icon: Icon, label, value, accent = false }) => (
  <div style={{
    background: 'var(--bg-card)', border: '1px solid var(--border)',
    borderRadius: 'var(--radius-lg)', padding: '20px',
    display: 'flex', gap: 14, alignItems: 'center',
    transition: 'border-color 0.2s ease',
  }}>
    <div style={{
      width: 44, height: 44, borderRadius: 'var(--radius-md)',
      background: accent ? 'var(--accent-soft)' : 'var(--bg-glass-hover)',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      flexShrink: 0,
    }}>
      <Icon size={20} style={{ color: accent ? 'var(--accent)' : 'var(--text-secondary)' }} />
    </div>
    <div>
      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 600,
        textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>
        {label}
      </div>
      <div style={{ fontSize: '1.4rem', fontWeight: 800, lineHeight: 1 }}>
        {value}
      </div>
    </div>
  </div>
);

export default function Dashboard() {
  const {
    tracker, watchlist, recommendations, buildPayload, userId,
    colabUrl, colabStatus, recSource, colabWeights, recommend, isRecommending
  } = useMovies();

  const payload = buildPayload();

  return (
    <div className="page-content">
      <div className="page-header" style={{ marginBottom: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6 }}>
          <LayoutDashboard size={28} style={{ color: 'var(--accent)' }} />
          <h1 className="page-title">Session Dashboard</h1>
        </div>
        <p className="page-subtitle">
          Live interaction signals for User <strong>{userId || 'anonymous'}</strong>
          &nbsp;· Data that powers your recommendations
        </p>
      </div>

      <div style={{ padding: '24px 4% 60px' }}>

        {/* ── Colab Cloud Model Integration Banner ── */}
        <div style={{
          background: 'linear-gradient(135deg, rgba(30, 27, 75, 0.45) 0%, rgba(15, 23, 42, 0.6) 100%)',
          border: '1px solid rgba(139, 92, 246, 0.3)',
          borderRadius: 'var(--radius-lg)',
          padding: '18px 24px',
          marginBottom: 24,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 16
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
              <div style={{
                width: 8, height: 8, borderRadius: '50%',
                background: colabStatus === 'connected' ? 'var(--green)' : colabStatus === 'error' ? 'var(--accent)' : 'var(--text-muted)',
                boxShadow: colabStatus === 'connected' ? '0 0 10px var(--green)' : 'none'
              }} />
              <div style={{ fontWeight: 800, fontSize: '0.95rem', letterSpacing: '0.02em' }}>
                Colab Cloud Model: {colabStatus === 'connected' ? 'Connected & Active' : colabStatus === 'error' ? 'Endpoint Error' : 'Local Standalone Mode'}
              </div>
              <span style={{
                fontSize: '0.68rem', fontWeight: 700, padding: '2px 8px', borderRadius: 999,
                background: recSource === 'colab' ? 'rgba(70,211,105,0.15)' : 'rgba(255,255,255,0.08)',
                color: recSource === 'colab' ? 'var(--green)' : 'var(--text-muted)',
                border: `1px solid ${recSource === 'colab' ? 'rgba(70,211,105,0.3)' : 'var(--border)'}`
              }}>
                Source: {recSource === 'colab' ? 'Colab Hybrid API' : 'Client Dynamic Heuristic'}
              </span>
            </div>

            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {colabUrl ? (
                <span>Endpoint: <code style={{ color: 'var(--blue)' }}>{colabUrl}</code></span>
              ) : (
                <span>No Colab URL connected. Using built-in dynamic local scoring engine.</span>
              )}
            </div>

            {/* Dynamic Hybrid Weights Breakdown */}
            <div style={{ display: 'flex', gap: 16, marginTop: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Persona Weight: <strong style={{ color: 'var(--text-primary)' }}>{Math.round((colabWeights?.persona ?? 0.5) * 100)}%</strong>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                Dynamic Mood Weight: <strong style={{ color: 'var(--accent)' }}>{Math.round((colabWeights?.session_mood ?? 0.5) * 100)}%</strong>
              </div>
              <div style={{
                height: 6, width: 140, background: 'rgba(255,255,255,0.1)', borderRadius: 999, overflow: 'hidden', display: 'flex'
              }}>
                <div style={{ width: `${(colabWeights?.persona ?? 0.5) * 100}%`, background: 'var(--blue)' }} title="User Persona Weight" />
                <div style={{ width: `${(colabWeights?.session_mood ?? 0.5) * 100}%`, background: 'var(--accent)' }} title="Dynamic Mood Weight" />
              </div>
            </div>
          </div>

          <button
            className="btn btn-accent btn-sm"
            onClick={recommend}
            disabled={isRecommending}
            id="trigger-rec-btn"
            style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 18px' }}
          >
            <Sparkles size={14} className={isRecommending ? 'spin' : ''} />
            {isRecommending ? 'Running Inference...' : 'Run Recommender Now'}
          </button>
        </div>

        {/* Stats Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 12, marginBottom: 28
        }}>
          <StatCard icon={Clock}        label="Session Duration"    value={`${tracker.session_duration_sec}s`} />
          <StatCard icon={Activity}     label="Movies Viewed"       value={tracker.movies_viewed_this_session} accent />
          <StatCard icon={MousePointer} label="Hovered / Avg Time"  value={`${(tracker.hovered_movie_ids || []).length} (${tracker.avg_hover_time_ms}ms)`} />
          <StatCard icon={Search}       label="Searches"            value={tracker.search_count} />
          <StatCard icon={BookMarked}   label="Watchlist"           value={watchlist.length} accent />
          <StatCard icon={TrendingUp}   label="Recommendations"     value={recommendations.length} accent />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>

          {/* Genre Signals */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: '20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Sparkles size={16} style={{ color: 'var(--accent)' }} />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Genre Signals (This Session)</div>
            </div>
            {tracker.preferred_genres_session.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No genre signals yet. Browse movies, hover over movie cards, or click genre tags to trigger mood adaptation.
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {tracker.preferred_genres_session.map((g, i) => {
                  const count = tracker.genre_clicks.filter(x => x === g).length;
                  return (
                    <div key={g} style={{
                      display: 'flex', alignItems: 'center', gap: 6,
                      background: 'var(--accent-soft)',
                      border: '1px solid rgba(229,9,20,0.25)',
                      borderRadius: 'var(--radius-pill)',
                      padding: '4px 12px',
                      fontSize: '0.78rem', fontWeight: 600,
                      color: 'var(--accent)'
                    }}>
                      {g}
                      {count > 1 && (
                        <span style={{ background: 'var(--accent)', color: 'white',
                          fontSize: '0.6rem', fontWeight: 800, padding: '1px 5px',
                          borderRadius: 999 }}>
                          ×{count}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Search Queries */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: '20px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Search size={16} style={{ color: 'var(--blue)' }} />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>Search History</div>
            </div>
            {tracker.search_queries.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                No searches yet.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {tracker.search_queries.slice(-8).reverse().map((q, i) => (
                  <div key={i} style={{
                    display: 'flex', alignItems: 'center', gap: 8,
                    fontSize: '0.82rem', color: 'var(--text-secondary)',
                    padding: '4px 0',
                    borderBottom: '1px solid var(--border)'
                  }}>
                    <ChevronRight size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    {q}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Current Recommendations */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: '20px',
            gridColumn: '1 / -1'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
              <Cpu size={16} style={{ color: recSource === 'colab' ? 'var(--green)' : 'var(--blue)' }} />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                Active Recommendations ({recommendations.length})
              </div>
              <span style={{
                fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px',
                borderRadius: 999,
                background: recSource === 'colab' ? 'rgba(70,211,105,0.15)' : 'rgba(84,160,255,0.12)',
                border: `1px solid ${recSource === 'colab' ? 'rgba(70,211,105,0.3)' : 'rgba(84,160,255,0.3)'}`,
                color: recSource === 'colab' ? 'var(--green)' : 'var(--blue)'
              }}>
                {recSource === 'colab' ? '🟢 Colab Cloud Model (Persona + Mood)' : '🟡 Phase 1: Local Dynamic Scorer'}
              </span>
            </div>
            {recommendations.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Interact with movies to generate recommendations, or click <strong>Run Recommender Now</strong> above.
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))',
                gap: 12
              }}>
                {recommendations.map(({ movie, score, reason, personaScore, moodScore }) => (
                  <div key={movie.id} style={{
                    display: 'flex', gap: 10, alignItems: 'center',
                    background: 'var(--bg-glass)', border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)', padding: 12,
                  }}>
                    <div style={{
                      width: 44, height: 62, borderRadius: 6,
                      background: movie.poster, flexShrink: 0
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 2,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {movie.title}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 4, lineHeight: 1.3 }}>
                        {reason}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ fontSize: '0.74rem', fontWeight: 800, color: 'var(--green)' }}>
                          {Math.round(score * 100)}% match
                        </div>
                        {personaScore !== undefined && moodScore !== undefined && (
                          <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)', background: 'rgba(255,255,255,0.06)', padding: '1px 6px', borderRadius: 4 }}>
                            P: {Math.round(personaScore * 100)}% · M: {Math.round(moodScore * 100)}%
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* API Payload Preview */}
          <div style={{
            background: 'var(--bg-card)', border: '1px solid var(--border)',
            borderRadius: 'var(--radius-lg)', padding: '20px',
            gridColumn: '1 / -1'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <Braces size={16} style={{ color: 'var(--text-muted)' }} />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                AI Service Payload Preview
              </div>
              <span style={{
                fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px',
                borderRadius: 999, background: 'rgba(84,160,255,0.12)',
                border: '1px solid rgba(84,160,255,0.3)', color: 'var(--blue)'
              }}>
                POST /recommend
              </span>
            </div>
            <pre style={{
              fontSize: '0.68rem',
              color: 'var(--text-muted)',
              background: 'rgba(0,0,0,0.3)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-md)',
              padding: 12,
              overflow: 'auto',
              maxHeight: 300,
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}>
              {JSON.stringify(payload, null, 2)}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
