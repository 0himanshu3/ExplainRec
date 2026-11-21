import React, { createContext, useContext, useState, useRef, useCallback, useEffect, useMemo } from 'react';
import MOVIES, { searchMovies, getSimilar, getByGenre } from '../data/movies';

const MovieContext = createContext(null);

// ── Constants ─────────────────────────────────────────────────────────────────
const DEFAULT_COLAB_URL = (import.meta.env.VITE_COLAB_URL || '').trim().replace(/\/+$/, '');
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
  hovered_movie_ids: [],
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
  const [colabUrl, setColabUrlState]      = useState(() => {
    const saved = localStorage.getItem('cm_colab_url');
    if (saved && !saved.includes('tusk-animating-judiciary')) {
      return saved;
    }
    return DEFAULT_COLAB_URL;
  });
  const [colabStatus, setColabStatus]     = useState('disconnected'); // 'disconnected' | 'connecting' | 'connected' | 'error'
  const [recSource, setRecSource]         = useState('local'); // 'local' | 'colab'
  const [colabWeights, setColabWeights]   = useState({ persona: 0.5, session_mood: 0.5 });
  const [isRecommending, setIsRecommending] = useState(false);

  // Refs that don't need re-renders
  const trackerRef   = useRef({ ...DEFAULT_TRACKER });
  const startRef     = useRef(Date.now());
  const eventCount   = useRef(0);
  const activeAbortControllerRef = useRef(null);
  const hoverStartRef = useRef({});   // movieId → timestamp
  const dynamicCatalogRef = useRef({}); // movieId → dynamic movie object
  const recommendRef = useRef(null);
  const debounceRecTimer = useRef(null);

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

    // Responsive Auto-Recommend Debounce:
    // Once user has performed an interaction (hover dwell/click), automatically refresh recommendations
    // 350ms after user pauses cursor to make the recommendation panel adapt smoothly in real-time!
    if (eventCount.current >= 1) {
      if (debounceRecTimer.current) clearTimeout(debounceRecTimer.current);
      debounceRecTimer.current = setTimeout(() => {
        if (recommendRef.current) {
          recommendRef.current();
        }
      }, 350);
    }
  }, []);

  // ── Public track() API (mirrors Grid4ge's track()) ──────────────────────
  const track = useCallback((event, value) => {
    const t = trackerRef.current;
    switch (event) {
      case 'movie_hover_start':
        hoverStartRef.current[value] = Date.now();
        break;

      case 'movie_hover_dwell': {
        const numId = Number(value);
        const hoveredMovie = MOVIES.find(m => m.id === numId);
        const movieGenres = (hoveredMovie && hoveredMovie.genres) ? hoveredMovie.genres : [];
        const hoveredIds = [numId, ...(t.hovered_movie_ids || []).filter(id => id !== numId)].slice(0, 8);
        const remainingGenres = (t.preferred_genres_session || []).filter(g => !movieGenres.includes(g));
        const updatedGenres = [...movieGenres, ...remainingGenres].slice(0, 6);
        _update({
          hovered_movie_ids: hoveredIds,
          preferred_genres_session: updatedGenres,
        });
        break;
      }

      case 'movie_hover_end': {
        const start = hoverStartRef.current[value];
        if (!start) break;
        const ms = Date.now() - start;
        delete hoverStartRef.current[value];
        const raw = [...t.hover_times_raw, ms];
        const avg = Math.round(raw.reduce((a, b) => a + b, 0) / raw.length);
        
        const numId = Number(value);
        const hoveredMovie = MOVIES.find(m => m.id === numId);
        const movieGenres = (hoveredMovie && hoveredMovie.genres) ? hoveredMovie.genres : [];
        const hoveredIds = [numId, ...(t.hovered_movie_ids || []).filter(id => id !== numId)].slice(0, 8);
        const remainingGenres = (t.preferred_genres_session || []).filter(g => !movieGenres.includes(g));
        const updatedGenres = (ms >= 250 && movieGenres.length)
          ? [...movieGenres, ...remainingGenres].slice(0, 6)
          : t.preferred_genres_session;

        _update({
          hover_times_raw: raw,
          avg_hover_time_ms: avg,
          hovered_movie_ids: hoveredIds,
          preferred_genres_session: updatedGenres,
        });
        break;
      }

      case 'movie_open':
        _update({ movies_viewed_this_session: t.movies_viewed_this_session + 1,
                  movie_detail_opens: t.movie_detail_opens + 1 });
        break;

      case 'genre_click': {
        const clicks = [...t.genre_clicks, value];
        // Move clicked genre to index 0 so it immediately takes highest priority
        const unique = [value, ...t.preferred_genres_session.filter(g => g.toLowerCase() !== value.toLowerCase())].slice(0, 6);
        _update({
          genre_clicks: clicks,
          preferred_genres_session: unique,
          current_genre_filter: value
        });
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
        hovered_movie_ids: t.hovered_movie_ids || [],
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

  // ── Smart local recommendations (High quality dynamic scoring) ─────────────
  const computeLocalRecs = useCallback((overrideGenre) => {
    const t = trackerRef.current;
    const activeGenre = overrideGenre || t.current_genre_filter || t.preferred_genres_session[0];
    const genreSet = activeGenre
      ? [activeGenre, ...(t.preferred_genres_session || []).filter(g => g.toLowerCase() !== activeGenre.toLowerCase())].slice(0, 6)
      : (t.preferred_genres_session || []);

    const wIds = new Set(watchlist.map(m => m.id));

    if (!genreSet.length && !t.search_queries.length && watchlist.length === 0) {
      // Cold start: return top-rated excluding watchlist
      return MOVIES
        .filter(m => !wIds.has(m.id))
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 6)
        .map(m => ({
          movie: m,
          score: m.rating / 10,
          reason: 'Top rated · Popular pick',
          personaScore: m.rating / 10,
          moodScore: 0.5,
        }));
    }

    const primaryGenre = genreSet[0] ? genreSet[0].toLowerCase() : null;

    return MOVIES
      .filter(m => !wIds.has(m.id))
      .map(m => {
        const mGenresLower = (m.genres || []).map(g => g.toLowerCase());
        const hasPrimary = primaryGenre && mGenresLower.includes(primaryGenre);
        const secondaryMatches = mGenresLower.filter(g => genreSet.slice(1).map(x => x.toLowerCase()).includes(g)).length;
        const searchMatch = t.search_queries.some(q =>
          m.title.toLowerCase().includes(q.toLowerCase()) ||
          m.director.toLowerCase().includes(q.toLowerCase())
        ) ? 1 : 0;

        let score = 0;
        if (primaryGenre) {
          // Strict focus: matching the active primary genre receives heavy priority
          if (hasPrimary) {
            score = 1.8 + secondaryMatches * 0.3 + searchMatch * 0.5 + (m.rating / 10) * 0.4;
          } else {
            // Non-matching movies are demoted so they don't drown out the active focus
            score = secondaryMatches * 0.15 + searchMatch * 0.4 + (m.rating / 10) * 0.05;
          }
        } else {
          const totalMatches = mGenresLower.filter(g => genreSet.map(x => x.toLowerCase()).includes(g)).length;
          score = totalMatches * 0.6 + searchMatch * 0.4 + (m.rating / 10) * 0.2;
        }

        const reasons = [];
        if (hasPrimary) {
          const capPrimary = primaryGenre.charAt(0).toUpperCase() + primaryGenre.slice(1);
          reasons.push(`Current ${capPrimary} mood`);
        } else if (secondaryMatches > 0) {
          reasons.push(`Matches ${m.genres.filter(g => genreSet.includes(g)).join(', ')}`);
        }
        if (searchMatch) reasons.push('Matches your search');
        if (!reasons.length) reasons.push('Top pick for your session');

        return {
          movie: m,
          score: Math.min(score / 2.5, 0.99),
          reason: reasons.join(' · '),
          personaScore: m.rating / 10,
          moodScore: hasPrimary ? 0.9 : 0.4,
        };
      })
      .filter(x => x.score > 0.1)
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

  // Initial connection check on mount if URL was previously saved or configured
  useEffect(() => {
    const saved = localStorage.getItem('cm_colab_url');
    const urlToUse = (saved && !saved.includes('tusk-animating-judiciary')) ? saved : DEFAULT_COLAB_URL;
    if (urlToUse) {
      testColabConnection(urlToUse);
    }
  }, [testColabConnection]);

  // ── Recommend trigger (Colab Cloud Hybrid with local fallback) ─────────────
  const recommend = useCallback(async (options = {}) => {
    // If a request is already running, abort it so the newest user intent executes immediately
    if (activeAbortControllerRef.current) {
      activeAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    activeAbortControllerRef.current = controller;
    setIsRecommending(true);

    try {
      const targetUrl = colabUrl.trim().replace(/\/+$/, '');
      const basePayload = buildPayload();

      // Incorporate any explicit option overrides (e.g. from an immediate genre click)
      const activeGenreFilter = options.genre || basePayload.context.current_genre_filter;
      const payload = {
        ...basePayload,
        context: {
          ...basePayload.context,
          current_genre_filter: activeGenreFilter,
        },
        behavior: {
          ...basePayload.behavior,
          preferred_genres_session: activeGenreFilter
            ? [activeGenreFilter, ...(basePayload.behavior.preferred_genres_session || []).filter(g => g.toLowerCase() !== activeGenreFilter.toLowerCase())].slice(0, 6)
            : basePayload.behavior.preferred_genres_session,
          genre_clicks: options.genre
            ? [...(basePayload.behavior.genre_clicks || []), options.genre]
            : basePayload.behavior.genre_clicks,
        }
      };

      // 1. If Colab URL is configured, try calling Colab endpoint
      if (targetUrl) {
        try {
          const timeoutId = setTimeout(() => controller.abort(), 5000);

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
              // Map returned IDs to full catalog objects with accurate matching
              const mapped = data.recommendations.map(item => {
                const cleanItemTitle = (item.title || '').replace(/\s*\(\d{4}\)\s*$/, '').trim().toLowerCase();
                
                // 1. Exact ID match (aligned with catalog ID)
                let catalogMovie = MOVIES.find(m => m.id === item.id);
                // 2. Normalized title match
                if (!catalogMovie) {
                  catalogMovie = MOVIES.find(m => m.title.replace(/\s*\(\d{4}\)\s*$/, '').trim().toLowerCase() === cleanItemTitle);
                }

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
                  description: item.evidence_quote || `Title (${primaryGenre}) recommended dynamically by CineMatch Multi-Retriever Ensemble (ALS + EASE + RRF).`,
                  director: 'CineMatch Ensemble Pick',
                  duration: 115,
                  year,
                };

                // Register dynamically so MovieDetail can always render it
                dynamicCatalogRef.current[movie.id] = movie;

                return {
                  movie,
                  score: typeof item.score === 'number' ? item.score : 0.85,
                  reason: item.reason || 'Colab Persona + Mood Match',
                  personaScore: item.persona_score ?? 0.5,
                  moodScore: item.mood_score ?? 0.5,
                  aspectScores: item.aspect_scores || {},
                  evidenceQuote: item.evidence_quote || '',
                  citations: item.citations || [],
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
          if (colabErr.name === 'AbortError') return;
          console.warn('Colab API error or timeout, falling back to local engine:', colabErr);
          setColabStatus('error');
          addToast('Colab unreachable — using local dynamic engine', 'warning');
        }
      }

      // 2. Fallback to smart local dynamic scoring
      const localRecs = computeLocalRecs(options.genre);
      if (localRecs.length > 0) {
        setRecommendations(localRecs);
        setRecSource('local');
        setShowRecPanel(true);
      }
    } finally {
      setIsRecommending(false);
    }
  }, [colabUrl, buildPayload, computeLocalRecs, addToast]);

  useEffect(() => {
    recommendRef.current = recommend;
  }, [recommend]);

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

  // ── Unified Movie Resolver (static + dynamic catalog) ─────────────────────
  const getMovie = useCallback((movieId) => {
    const numId = Number(movieId);
    if (!numId) return null;
    const staticMatch = MOVIES.find(m => m.id === numId);
    if (staticMatch) return staticMatch;
    if (dynamicCatalogRef.current && dynamicCatalogRef.current[numId]) return dynamicCatalogRef.current[numId];
    const recMatch = recommendations.find(r => r.movie && r.movie.id === numId);
    if (recMatch) return recMatch.movie;
    const wlMatch = watchlist.find(m => m.id === numId);
    if (wlMatch) return wlMatch;
    return null;
  }, [recommendations, watchlist]);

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
    getMovie,
  }), [
    userId, watchlist, tracker, recommendations, showRecPanel, isRecommending,
    toasts, debugOpen, recentlyChanged,
    colabUrl, saveColabUrl, colabStatus, testColabConnection, recSource, colabWeights,
    addToWatchlist, removeFromWatchlist, isInWatchlist,
    track, recommend, buildPayload, addToast, getMovie,
  ]);

  return <MovieContext.Provider value={value}>{children}</MovieContext.Provider>;
}

export const useMovies = () => {
  const ctx = useContext(MovieContext);
  if (!ctx) throw new Error('useMovies must be used within MovieProvider');
  return ctx;
};
