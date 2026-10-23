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
  const { tracker, watchlist, recommendations, buildPayload, userId } = useMovies();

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

        {/* Stats Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
          gap: 12, marginBottom: 28
        }}>
          <StatCard icon={Clock}        label="Session Duration"    value={`${tracker.session_duration_sec}s`} />
          <StatCard icon={Activity}     label="Movies Viewed"       value={tracker.movies_viewed_this_session} accent />
          <StatCard icon={MousePointer} label="Avg Hover Time"      value={`${tracker.avg_hover_time_ms}ms`} />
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
                No genre signals yet. Browse movies and click genre tags.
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
              <Cpu size={16} style={{ color: 'var(--green)' }} />
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                Active Recommendations ({recommendations.length})
              </div>
              <span style={{
                fontSize: '0.68rem', fontWeight: 600, padding: '2px 8px',
                borderRadius: 999, background: 'rgba(70,211,105,0.12)',
                border: '1px solid rgba(70,211,105,0.3)', color: 'var(--green)'
              }}>
                Phase 1: Local Engine
              </span>
            </div>
            {recommendations.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem' }}>
                Interact with movies to generate recommendations. They appear after 3+ events.
              </div>
            ) : (
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
                gap: 10
              }}>
                {recommendations.map(({ movie, score, reason }) => (
                  <div key={movie.id} style={{
                    display: 'flex', gap: 10, alignItems: 'center',
                    background: 'var(--bg-glass)', border: '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)', padding: 10,
                  }}>
                    <div style={{
                      width: 40, height: 56, borderRadius: 6,
                      background: movie.poster, flexShrink: 0
                    }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.8rem', marginBottom: 2,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {movie.title}
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                        {reason}
                      </div>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--green)' }}>
                        {Math.round(score * 100)}% match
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
