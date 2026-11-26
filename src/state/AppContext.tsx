import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createDefaultState,
  type AnimeMetadata,
  type AppState,
  type LibraryEntry,
  type ThemePreference,
  type LibraryView,
  type TrackingStatus,
} from '../types';
import {
  addAnimeToLibrary,
  applyCompletionProgress,
  applyProgress,
  applyStatus,
  isTrackingStatus,
  normalizeRating,
  nowIso,
  removeEntry as domainRemoveEntry,
  sanitizeEntryPatch,
  STATUS_LABELS,
} from '../domain/library';
import { clearPersistedState, loadState, saveState } from '../persistence/storage';

export interface Toast {
  id: number;
  message: string;
}

export interface AppContextValue {
  state: AppState;
  storageWarning: string | null;
  toasts: Toast[];
  toast: (message: string) => void;
  /** Cache (or refresh) provider metadata for an anime without touching user data. */
  cacheAnime: (anime: AnimeMetadata) => void;
  addToLibrary: (anime: AnimeMetadata, status?: TrackingStatus) => { entry: LibraryEntry; created: boolean };
  setStatus: (animeId: string, status: TrackingStatus) => void;
  setProgress: (animeId: string, episodes: number) => void;
  stepProgress: (animeId: string, delta: number) => void;
  toggleFavorite: (animeId: string) => void;
  setRating: (animeId: string, rating: number | null) => void;
  patchEntry: (animeId: string, patch: Partial<LibraryEntry>) => void;
  removeEntry: (animeId: string) => void;
  /** Replace the whole library (import). Persisted by the save effect. */
  replaceState: (next: AppState) => void;
  clearAllData: () => void;
  setTheme: (theme: ThemePreference) => void;
  setLibraryView: (view: LibraryView) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

let toastId = 0;

export function AppProvider({ children }: { children: ReactNode }) {
  const [initial] = useState(() => loadState());
  const [state, setState] = useState<AppState>(initial.state);
  const [storageWarning, setStorageWarning] = useState<string | null>(initial.message);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const lastSavedJson = useRef<string>('');

  // Persist on change, skipping redundant writes.
  useEffect(() => {
    const json = JSON.stringify(state);
    if (json === lastSavedJson.current) return;
    lastSavedJson.current = json;
    const ok = saveState(state);
    if (!ok) {
      setStorageWarning(
        'Could not save to browser storage (quota exceeded or blocked). Export a backup from Settings.',
      );
    }
  }, [state]);

  const toast = useCallback((message: string) => {
    toastId += 1;
    const id = toastId;
    setToasts((prev) => [...prev.slice(-2), { id, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const cacheAnime = useCallback((anime: AnimeMetadata) => {
    setState((s) => ({ ...s, animeById: { ...s.animeById, [anime.id]: anime } }));
  }, []);

  const addToLibrary = useCallback(
    (anime: AnimeMetadata, status: TrackingStatus = 'planned') => {
      const res = addAnimeToLibrary(state, anime, status);
      setState(res.state);
      return { entry: res.entry, created: res.created };
    },
    [state],
  );

  const setStatus = useCallback(
    (animeId: string, status: TrackingStatus) => {
      if (!isTrackingStatus(status)) return;
      const current = state.entriesByAnimeId[animeId];
      if (!current || current.status === status) {
        // Still ensure side-effect fields for e.g. repeated Completed clicks.
        if (current && status === 'completed') {
          const anime = state.animeById[animeId];
          const { entry: withTotal, raisedTo } = applyCompletionProgress(current, anime);
          if (raisedTo !== null) {
            const next = { ...withTotal, updatedAt: nowIso() };
            setState({ ...state, entriesByAnimeId: { ...state.entriesByAnimeId, [animeId]: next } });
            toast(`Progress set to ${raisedTo} (full series).`);
          }
        }
        return;
      }
      const anime = state.animeById[animeId];
      let next = applyStatus(current, status);
      let raisedTo: number | null = null;
      if (status === 'completed') {
        const res = applyCompletionProgress(next, anime);
        next = res.entry;
        raisedTo = res.raisedTo;
      }
      next = { ...next, updatedAt: nowIso() };
      setState({ ...state, entriesByAnimeId: { ...state.entriesByAnimeId, [animeId]: next } });
      const title = anime?.title ?? 'Entry';
      if (status === 'completed') {
        toast(
          raisedTo !== null
            ? `${title}: Completed — progress set to ${raisedTo} (full series).`
            : `${title}: marked Completed.`,
        );
      } else {
        toast(`${title}: status set to ${STATUS_LABELS[status]}.`);
      }
    },
    [state, toast],
  );

  const setProgress = useCallback((animeId: string, episodes: number) => {
    setState((s) => {
      const current = s.entriesByAnimeId[animeId];
      if (!current) return s;
      const next = applyProgress(current, episodes);
      return { ...s, entriesByAnimeId: { ...s.entriesByAnimeId, [animeId]: next } };
    });
  }, []);

  const stepProgress = useCallback((animeId: string, delta: number) => {
    setState((s) => {
      const current = s.entriesByAnimeId[animeId];
      if (!current) return s;
      const next = applyProgress(current, current.episodesWatched + delta);
      return { ...s, entriesByAnimeId: { ...s.entriesByAnimeId, [animeId]: next } };
    });
  }, []);

  const toggleFavorite = useCallback((animeId: string) => {
    setState((s) => {
      const current = s.entriesByAnimeId[animeId];
      if (!current) return s;
      const next: LibraryEntry = { ...current, isFavorite: !current.isFavorite, updatedAt: nowIso() };
      return { ...s, entriesByAnimeId: { ...s.entriesByAnimeId, [animeId]: next } };
    });
  }, []);

  const setRating = useCallback((animeId: string, rating: number | null) => {
    setState((s) => {
      const current = s.entriesByAnimeId[animeId];
      if (!current) return s;
      const next: LibraryEntry = { ...current, userRating: normalizeRating(rating), updatedAt: nowIso() };
      return { ...s, entriesByAnimeId: { ...s.entriesByAnimeId, [animeId]: next } };
    });
  }, []);

  const patchEntry = useCallback((animeId: string, patch: Partial<LibraryEntry>) => {
    const clean = sanitizeEntryPatch(patch);
    setState((s) => {
      const current = s.entriesByAnimeId[animeId];
      if (!current) return s;
      const next: LibraryEntry = { ...current, ...clean, updatedAt: nowIso() };
      return { ...s, entriesByAnimeId: { ...s.entriesByAnimeId, [animeId]: next } };
    });
  }, []);

  const removeEntry = useCallback(
    (animeId: string) => {
      setState((s) => domainRemoveEntry(s, animeId));
      toast('Removed from your library.');
    },
    [toast],
  );

  const replaceState = useCallback((next: AppState) => {
    setState(next);
    setStorageWarning(null);
  }, []);

  const clearAllData = useCallback(() => {
    clearPersistedState();
    lastSavedJson.current = '';
    setState(createDefaultState());
    toast('Library cleared.');
  }, [toast]);

  const setTheme = useCallback((theme: ThemePreference) => {
    setState((s) => ({ ...s, preferences: { ...s.preferences, theme } }));
  }, []);

  const setLibraryView = useCallback((libraryView: LibraryView) => {
    setState((s) => ({ ...s, preferences: { ...s.preferences, libraryView } }));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      storageWarning,
      toasts,
      toast,
      cacheAnime,
      addToLibrary,
      setStatus,
      setProgress,
      stepProgress,
      toggleFavorite,
      setRating,
      patchEntry,
      removeEntry,
      replaceState,
      clearAllData,
      setTheme,
      setLibraryView,
    }),
    [
      state,
      storageWarning,
      toasts,
      toast,
      cacheAnime,
      addToLibrary,
      setStatus,
      setProgress,
      stepProgress,
      toggleFavorite,
      setRating,
      patchEntry,
      removeEntry,
      replaceState,
      clearAllData,
      setTheme,
      setLibraryView,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within <AppProvider>');
  return ctx;
}
