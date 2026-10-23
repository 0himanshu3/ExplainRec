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
  const [debugOpen, setDebugOpen]         = useState(false);
  const [recentlyChanged, setRecentlyChanged] = useState({});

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

  // ── Recommend trigger (mirrors predict() in Grid4ge) ────────────────────
  const recommend = useCallback(() => {
    if (recommendingRef.current) return;
    recommendingRef.current = true;
    try {
      const recs = computeLocalRecs();
      if (recs.length > 0) {
        setRecommendations(recs);
        setShowRecPanel(true);
      }
    } finally {
      recommendingRef.current = false;
    }
  }, [computeLocalRecs]);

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

  // ── Toast helpers ─────────────────────────────────────────────────────────
  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  }, []);

  const value = useMemo(() => ({
    // User
    userId, setUserId,
    // Watchlist
    watchlist, addToWatchlist, removeFromWatchlist, isInWatchlist,
    // Tracker
    tracker, track, recentlyChanged,
    // Recommendations
    recommendations, showRecPanel, setShowRecPanel, recommend,
    // Payload builder (for when AI service is ready)
    buildPayload,
    // UI state
    toasts, addToast,
    debugOpen, setDebugOpen,
    // Movies
    allMovies: MOVIES,
  }), [
    userId, watchlist, tracker, recommendations, showRecPanel,
    toasts, debugOpen, recentlyChanged,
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
