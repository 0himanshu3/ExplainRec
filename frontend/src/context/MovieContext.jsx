import React, { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import MOVIES, { searchMovies, getSimilar, getByGenre } from '../data/movies';

const MovieContext = createContext(null);

// ── Constants ─────────────────────────────────────────────────────────────────
const PREDICT_INTERVAL_MS = 15_000;  // poll every 15s (mirrors Grid4ge)
const MIN_EVENTS_TO_RECOMMEND = 3;   // minimum interactions before firing

const DEFAULT_TRACKER = {
  // Viewing signals
  movies_viewed_this_session: 0,
  movie_detail_opens: 0,
  trailer_watches: 0,

  // Genre / preference signals
  genre_clicks: [],              // list of genre strings clicked
  preferred_genres_session: [],  // deduplicated from genre_clicks

  // Search signals
  search_queries: [],
  search_count: 0,

  // Engagement signals
  avg_hover_time_ms: 0,
  hover_times_raw: [],
  watchlist_adds: 0,
  watchlist_removes: 0,

  // Scroll / attention signals
  scroll_depth_avg: 0,
  scroll_depths_raw: [],

  // Session metadata
  session_duration_sec: 0,
  current_genre_filter: null,
  sort_by: 'popularity',
};

// ── Provider ─────────────────────────────────────────────────────────────────
export function MovieProvider({ children }) {
  const [userId, setUserId]               = useState(null);
  const [watchlist, setWatchlist]         = useState(() => {
    try { return JSON.parse(localStorage.getItem('cm_watchlist') || '[]'); }
    catch { return []; }
  });
  const [recommendations, setRecommendations] = useState([]);
  const [showRecPanel, setShowRecPanel]   = useState(false);
  const [tracker, setTracker]             = useState({ ...DEFAULT_TRACKER });
  const [toasts, setToasts]               = useState([]);

  // ── Toast helpers (declared early for use across hooks) ───────────────────
  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  const [debugOpen, setDebugOpen]         = useState(false);
  const [recentlyChanged, setRecentlyChanged] = useState({});

  // ── Colab Cloud Integration State ──────────────────────────────────────────
  const [colabUrl, setColabUrlState]      = useState(() => localStorage.getItem('cm_colab_url') || 'https://tusk-animating-judiciary.ngrok-free.dev');
  const [colabStatus, setColabStatus]     = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'error'
  const [recSource, setRecSource]         = useState('local'); // 'local' | 'colab'
  const [colabWeights, setColabWeights]   = useState({ persona: 0.5, session_mood: 0.5 });
  const [isRecommending, setIsRecommending] = useState(false);

  // Refs that don't need re-renders
  const trackerRef   = useRef({ ...DEFAULT_TRACKER });
  const startRef     = useRef(Date.now());
  const eventCount   = useRef(0);
  const recommendingRef = useRef(false);
  const hoverStartRef = useRef({});   // movieId → timestamp

  // ── Internal tracker update ─────────────────────────────────────────────
  const _update = useCallback((updates) => {
    const merged = { ...trackerRef.current, ...updates };
    trackerRef.current = merged;

    // Highlight changed keys in debug panel
    const changed = Object.keys(updates);
    setRecentlyChanged(prev => {
      const next = { ...prev };
      changed.forEach(k => { next[k] = true; });
      return next;
    });
    setTimeout(() => {
      setRecentlyChanged(prev => {
        const next = { ...prev };
        changed.forEach(k => { delete next[k]; });
        return next;
      });
    }, 800);

    setTracker({ ...merged });
    eventCount.current++;
  }, []);

  // ── Public track() API (mirrors Grid4ge's track()) ──────────────────────
  const track = useCallback((event, value) => {
    const t = trackerRef.current;
    switch (event) {
      case 'movie_hover_start':
        hoverStartRef.current[value] = Date.now();
        break;

      case 'movie_hover_end': {
        const start = hoverStartRef.current[value];
        if (!start) break;
        const ms = Date.now() - start;
        delete hoverStartRef.current[value];
        const raw = [...t.hover_times_raw, ms];
        const avg = Math.round(raw.reduce((a, b) => a + b, 0) / raw.length);
        _update({ hover_times_raw: raw, avg_hover_time_ms: avg });
        break;
      }

      case 'movie_open':
        _update({ movies_viewed_this_session: t.movies_viewed_this_session + 1,
                  movie_detail_opens: t.movie_detail_opens + 1 });
        break;

      case 'genre_click': {
        const clicks = [...t.genre_clicks, value];
        const unique = [...new Set(clicks)];
        _update({ genre_clicks: clicks, preferred_genres_session: unique,
                  current_genre_filter: value });
        break;
      }

      case 'search': {
        if (!value || value.length < 2) break;
        const queries = [...t.search_queries, value].slice(-10);
        _update({ search_queries: queries, search_count: t.search_count + 1 });
        break;
      }

      case 'trailer_watch':
        _update({ trailer_watches: t.trailer_watches + 1 });
        break;

      case 'watchlist_add':
        _update({ watchlist_adds: t.watchlist_adds + 1 });
        break;

      case 'watchlist_remove':
        _update({ watchlist_removes: t.watchlist_removes + 1 });
        break;

      case 'scroll_depth': {
        const depths = [...t.scroll_depths_raw, value];
        const avg = parseFloat((depths.reduce((a, b) => a + b, 0) / depths.length).toFixed(2));
        _update({ scroll_depths_raw: depths, scroll_depth_avg: avg });
        break;
      }

      case 'sort_change':
        _update({ sort_by: value });
        break;

      default:
        break;
    }
  }, [_update]);

  // ── Session duration ticker ──────────────────────────────────────────────
  useEffect(() => {
    const interval = setInterval(() => {
      const sec = Math.round((Date.now() - startRef.current) / 1000);
      trackerRef.current.session_duration_sec = sec;
      setTracker(prev => ({ ...prev, session_duration_sec: sec }));
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  // ── Build recommendation payload (mirrors buildPayload() in StoreContext) ─
  const buildPayload = useCallback(() => {
    const t = trackerRef.current;
    const hour = new Date().getHours();
    const device = /Mobi|Android|iPhone/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
    return {
      session_id: `sess_${userId || 'anon'}_${startRef.current}`,
      user_id: userId,
      behavior: {
        movies_viewed_this_session: t.movies_viewed_this_session,
        genre_clicks: t.genre_clicks.slice(-20),
        preferred_genres_session: t.preferred_genres_session,
        search_queries: t.search_queries,
        search_count: t.search_count,
        trailer_watches: t.trailer_watches,
        watchlist_adds: t.watchlist_adds,
        avg_hover_time_ms: t.avg_hover_time_ms,
        scroll_depth_avg: t.scroll_depth_avg,
        session_duration_sec: t.session_duration_sec,
        watchlist_size: watchlist.length,
        watchlist_movie_ids: watchlist.map(m => m.id),
      },
      context: {
        device,
        hour,
        weekend: [0, 6].includes(new Date().getDay()) ? 1 : 0,
        current_genre_filter: t.current_genre_filter,
        sort_by: t.sort_by,
      },
      user_history: {
        watchlist_movie_ids: watchlist.map(m => m.id),
        top_genres: t.preferred_genres_session.slice(0, 5),
      },
    };
  }, [userId, watchlist]);

  // ── Smart local recommendations (Phase 1 — no backend yet) ──────────────
  const computeLocalRecs = useCallback(() => {
    const t = trackerRef.current;
    if (!t.preferred_genres_session.length && !t.search_queries.length && watchlist.length === 0) {
      // Cold start: return top-rated excluding watchlist
      const wIds = new Set(watchlist.map(m => m.id));
      return MOVIES
        .filter(m => !wIds.has(m.id))
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 6)
        .map(m => ({ movie: m, score: m.rating / 10, reason: 'Top rated · Popular pick' }));
    }

    const wIds = new Set(watchlist.map(m => m.id));
    const genreSet = t.preferred_genres_session;

    return MOVIES
      .filter(m => !wIds.has(m.id))
      .map(m => {
        const genreMatch = m.genres.filter(g => genreSet.includes(g)).length;
        const searchMatch = t.search_queries.some(q =>
          m.title.toLowerCase().includes(q.toLowerCase()) ||
          m.director.toLowerCase().includes(q.toLowerCase())
        ) ? 1 : 0;
        const score = (genreMatch * 0.6 + searchMatch * 0.3 + (m.rating / 10) * 0.1);
        const reasons = [];
        if (genreMatch > 0) reasons.push(`Matches ${m.genres.filter(g => genreSet.includes(g)).join(', ')}`);
        if (searchMatch) reasons.push('Matches your search');
        return {
          movie: m,
          score: Math.min(score / 2.5, 1),
          reason: reasons.length ? reasons.join(' · ') : 'Based on your session',
        };
      })
      .filter(x => x.score > 0.05)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
  }, [watchlist]);

  // ── Colab Connection Tester & URL Manager ────────────────────────────────
  const testColabConnection = useCallback(async (urlToTest) => {
    const target = (urlToTest !== undefined ? urlToTest : colabUrl).trim().replace(/\/+$/, '');
    if (!target) {
      setColabStatus('disconnected');
      return false;
    }
    setColabStatus('connecting');
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4000);
      const res = await fetch(`${target}/health`, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          'ngrok-skip-browser-warning': 'true'
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        setColabStatus('connected');
        return true;
      } else {
        setColabStatus('error');
        return false;
      }
    } catch {
      setColabStatus('error');
      return false;
    }
  }, [colabUrl]);

  const saveColabUrl = useCallback((newUrl) => {
    const clean = (newUrl || '').trim().replace(/\/+$/, '');
    setColabUrlState(clean);
    if (clean) {
      localStorage.setItem('cm_colab_url', clean);
      testColabConnection(clean).then(success => {
        if (success) addToast('Connected to Google Colab Model API!', 'success');
        else addToast('Colab URL saved, but endpoint is unreachable yet.', 'warning');
      });
    } else {
      localStorage.removeItem('cm_colab_url');
      setColabStatus('disconnected');
      addToast('Colab URL cleared. Using dynamic local engine.', 'info');
    }
  }, [testColabConnection, addToast]);

  // Initial connection check on mount if URL was previously saved or default
  useEffect(() => {
    const saved = localStorage.getItem('cm_colab_url') || 'https://tusk-animating-judiciary.ngrok-free.dev';
    if (saved) {
      testColabConnection(saved);
    }
  }, [testColabConnection]);

  // ── Recommend trigger (Colab Cloud Hybrid with local fallback) ─────────────
  const recommend = useCallback(async () => {
    if (recommendingRef.current) return;
    recommendingRef.current = true;
    setIsRecommending(true);

    try {
      const targetUrl = colabUrl.trim().replace(/\/+$/, '');

      // 1. If Colab URL is configured, try calling Colab endpoint
      if (targetUrl) {
        try {
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 6000);
          const payload = buildPayload();

          const res = await fetch(`${targetUrl}/recommend`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'ngrok-skip-browser-warning': 'true'
            },
            body: JSON.stringify(payload),
            signal: controller.signal,
          });
          clearTimeout(timeoutId);

          if (res.ok) {
            const data = await res.json();
            if (data.recommendations && data.recommendations.length > 0) {
              // Map returned IDs to full catalog objects
              const mapped = data.recommendations.map(item => {
                const catalogMovie = MOVIES.find(m => m.id === item.id || m.title.toLowerCase() === (item.title || '').toLowerCase());
                const yearMatch = (item.title || '').match(/\((\d{4})\)/);
                const year = yearMatch ? parseInt(yearMatch[1]) : 2023;
                const primaryGenre = (item.genres && item.genres[0]) || 'Drama';

                const GENRE_GRADIENTS = {
                  Horror: 'linear-gradient(160deg, #450a0a, #1c0505)',
                  Thriller: 'linear-gradient(160deg, #1e1b4b, #0f172a)',
                  'Sci-Fi': 'linear-gradient(160deg, #0c4a6e, #022c22)',
                  Action: 'linear-gradient(160deg, #7c2d12, #18181b)',
                  Animation: 'linear-gradient(160deg, #701a75, #1e1b4b)',
                  Comedy: 'linear-gradient(160deg, #854d0e, #1e1b4b)',
                  Crime: 'linear-gradient(160deg, #27272a, #09090b)',
                  Romance: 'linear-gradient(160deg, #831843, #2e1065)',
                };

                const movie = catalogMovie || {
                  id: item.id,
                  title: item.title,
                  rating: typeof item.persona_score === 'number' ? Math.round((item.persona_score * 4 + 6) * 10) / 10 : 8.4,
                  genres: item.genres && item.genres.length ? item.genres : ['Drama'],
                  poster: GENRE_GRADIENTS[primaryGenre] || 'linear-gradient(160deg, #1e293b, #0f172a)',
                  backdrop: 'linear-gradient(135deg, #111827, #030712)',
                  description: `MovieLens title (${primaryGenre}) recommended dynamically by your Colab Surprise SVD model.`,
                  director: 'MovieLens Catalog',
                  duration: 115,
                  year,
                };
                return {
                  movie,
                  score: typeof item.score === 'number' ? item.score : 0.85,
                  reason: item.reason || 'Colab Persona + Mood Match',
                  personaScore: item.persona_score,
                  moodScore: item.mood_score,
                };
              });

              setRecommendations(mapped);
              setRecSource('colab');
              if (data.weights) setColabWeights(data.weights);
              setColabStatus('connected');
              setShowRecPanel(true);
              return;
            }
          }
        } catch (colabErr) {
          console.warn('Colab API error or timeout, falling back to local engine:', colabErr);
          setColabStatus('error');
          addToast('Colab unreachable — using local dynamic engine', 'warning');
        }
      }

      // 2. Fallback to smart local dynamic scoring
      const localRecs = computeLocalRecs();
      if (localRecs.length > 0) {
        setRecommendations(localRecs);
        setRecSource('local');
        setShowRecPanel(true);
      }
    } finally {
      recommendingRef.current = false;
      setIsRecommending(false);
    }
  }, [colabUrl, buildPayload, computeLocalRecs, addToast]);

  // ── Periodic recommendation trigger (every 15s if enough signals) ────────
  useEffect(() => {
    const interval = setInterval(() => {
      if (eventCount.current >= MIN_EVENTS_TO_RECOMMEND) {
        recommend();
      }
    }, PREDICT_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [recommend]);

  // ── Watchlist helpers ─────────────────────────────────────────────────────
  const addToWatchlist = useCallback((movie) => {
    setWatchlist(prev => {
      if (prev.some(m => m.id === movie.id)) return prev;
      const next = [...prev, movie];
      localStorage.setItem('cm_watchlist', JSON.stringify(next));
      track('watchlist_add', movie.id);
      return next;
    });
    addToast(`Added "${movie.title}" to watchlist`, 'success');
  }, [track]);

  const removeFromWatchlist = useCallback((movieId) => {
    setWatchlist(prev => {
      const next = prev.filter(m => m.id !== movieId);
      localStorage.setItem('cm_watchlist', JSON.stringify(next));
      return next;
    });
    track('watchlist_remove', movieId);
  }, [track]);

  const isInWatchlist = useCallback((movieId) =>
    watchlist.some(m => m.id === movieId), [watchlist]);

  const value = useMemo(() => ({
    // User
    userId, setUserId,
    // Watchlist
    watchlist, addToWatchlist, removeFromWatchlist, isInWatchlist,
    // Tracker
    tracker, track, recentlyChanged,
    // Recommendations
    recommendations, showRecPanel, setShowRecPanel, recommend, isRecommending,
    // Colab Integration
    colabUrl, saveColabUrl, colabStatus, testColabConnection, recSource, colabWeights,
    // Payload builder (for AI service / debug)
    buildPayload,
    // UI state
    toasts, addToast,
    debugOpen, setDebugOpen,
    // Movies
    allMovies: MOVIES,
  }), [
    userId, watchlist, tracker, recommendations, showRecPanel, isRecommending,
    toasts, debugOpen, recentlyChanged,
    colabUrl, saveColabUrl, colabStatus, testColabConnection, recSource, colabWeights,
    addToWatchlist, removeFromWatchlist, isInWatchlist,
    track, recommend, buildPayload, addToast,
  ]);

  return <MovieContext.Provider value={value}>{children}</MovieContext.Provider>;
}

export const useMovies = () => {
  const ctx = useContext(MovieContext);
  if (!ctx) throw new Error('useMovies must be used within MovieProvider');
  return ctx;
};
