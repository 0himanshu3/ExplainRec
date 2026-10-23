import { useMovies } from '../context/MovieContext';

// Ergonomic hook — mirrors Grid4ge's useSessionTracker
export function useWatchTracker() {
  const { track, buildPayload, recommend, tracker } = useMovies();
  return { track, buildPayload, recommend, tracker };
}
