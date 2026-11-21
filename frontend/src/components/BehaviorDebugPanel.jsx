import { useState } from 'react';
import { Activity, ChevronDown, ChevronUp } from 'lucide-react';
import { useMovies } from '../context/MovieContext';

// Keys to display (in order)
const DISPLAY_KEYS = [
  ['session_duration_sec',      'Session duration (s)'],
  ['movies_viewed_this_session','Movies viewed'],
  ['movie_detail_opens',        'Detail page opens'],
  ['trailer_watches',           'Trailer watches'],
  ['hovered_movie_ids',         'Hovered movie IDs'],
  ['avg_hover_time_ms',         'Avg hover time (ms)'],
  ['scroll_depth_avg',          'Avg scroll depth'],
  ['genre_clicks',              'Genre clicks'],
  ['search_count',              'Searches made'],
  ['search_queries',            'Search queries'],
  ['watchlist_adds',            'Watchlist adds'],
  ['preferred_genres_session',  'Preferred genres'],
  ['current_genre_filter',      'Active genre filter'],
  ['sort_by',                   'Sort by'],
];

const formatVal = (v) => {
  if (Array.isArray(v)) return v.length > 0 ? v.slice(-5).join(', ') : '—';
  if (v === null || v === undefined || v === '') return '—';
  return String(v);
};

export default function BehaviorDebugPanel() {
  const { tracker, debugOpen, setDebugOpen, recentlyChanged, buildPayload } = useMovies();
  const [showPayload, setShowPayload] = useState(false);

  return (
    <div className="debug-panel" id="behavior-debug-panel">
      {/* Toggle button */}
      <button
        className="debug-toggle"
        onClick={() => setDebugOpen(o => !o)}
        id="debug-toggle-btn"
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div className="dot" />
          <Activity size={13} />
          <span>Behavior Tracker</span>
        </div>
        {debugOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
      </button>

      {/* Panel body */}
      {debugOpen && (
        <div className="debug-body">
          <div className="debug-title">Live Interaction Signals</div>

          {DISPLAY_KEYS.map(([key, label]) => (
            <div className="debug-row" key={key}>
              <span className="debug-key">{label}</span>
              <span className={`debug-val${recentlyChanged[key] ? ' changed' : ''}`}>
                {formatVal(tracker[key])}
              </span>
            </div>
          ))}

          <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              className="btn btn-ghost btn-sm"
              style={{ fontSize: '0.7rem', padding: '4px 10px' }}
              onClick={() => setShowPayload(v => !v)}
              id="show-payload-btn"
            >
              {showPayload ? 'Hide' : 'Show'} Payload JSON
            </button>
          </div>

          {showPayload && (
            <pre style={{
              marginTop: 8,
              fontSize: '0.62rem',
              color: 'var(--text-muted)',
              background: 'rgba(0,0,0,0.3)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--radius-sm)',
              padding: 8,
              overflow: 'auto',
              maxHeight: 200,
              lineHeight: 1.5,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-all',
            }}>
              {JSON.stringify(buildPayload(), null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
