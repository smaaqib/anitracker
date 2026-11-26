/**
 * Pure domain operations for the user's library.
 * No storage or network access here — everything is a pure function of state.
 */
import {
  type AnimeMetadata,
  type AppState,
  type LibraryEntry,
  type TrackingStatus,
  SCHEMA_VERSION,
} from '../types';

export const STATUS_ORDER: TrackingStatus[] = [
  'watching',
  'planned',
  'completed',
  'on_hold',
  'dropped',
];

export const STATUS_LABELS: Record<TrackingStatus, string> = {
  planned: 'Plan to Watch',
  watching: 'Watching',
  completed: 'Completed',
  on_hold: 'On Hold',
  dropped: 'Dropped',
};

export function isTrackingStatus(value: unknown): value is TrackingStatus {
  return (
    value === 'planned' ||
    value === 'watching' ||
    value === 'completed' ||
    value === 'on_hold' ||
    value === 'dropped'
  );
}

/** Local calendar date (YYYY-MM-DD) in the browser's timezone. */
export function todayLocal(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Coerce any input into a non-negative integer episode count. */
export function normalizeProgress(value: unknown): number {
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
}

/** Coerce into an integer rating 1-10, or null when absent/invalid. */
export function normalizeRating(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  if (!Number.isFinite(n)) return null;
  const r = Math.round(n);
  if (r < 1 || r > 10) return null;
  return r;
}

export function normalizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (typeof raw !== 'string') continue;
    const tag = raw.trim().toLowerCase();
    if (tag) seen.add(tag);
    if (seen.size >= 24) break;
  }
  return [...seen];
}

export function normalizeNotes(value: unknown): string {
  return typeof value === 'string' ? value.slice(0, 5000) : '';
}

export function normalizeDateString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const d = new Date(`${trimmed}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  return trimmed;
}

function normalizeRewatchCount(value: unknown): number {
  const n = normalizeProgress(value);
  return Math.min(n, 9999);
}

/** Create a fresh entry for an anime, applying status side-effects (dates). */
export function createEntry(
  animeId: string,
  status: TrackingStatus = 'planned',
  now: Date = new Date(),
): LibraryEntry {
  const iso = now.toISOString();
  const today = todayLocal(now);
  const entry: LibraryEntry = {
    animeId,
    status,
    episodesWatched: 0,
    userRating: null,
    isFavorite: false,
    tags: [],
    notes: '',
    startedOn: status === 'watching' ? today : null,
    completedOn: status === 'completed' ? today : null,
    rewatchCount: 0,
    createdAt: iso,
    updatedAt: iso,
  };
  return entry;
}

/**
 * Apply a status change, preserving all user data. Sets startedOn the first
 * time an entry becomes Watching, and completedOn the first time it becomes
 * Completed. Never erases dates, notes, tags, ratings or progress.
 */
export function applyStatus(
  entry: LibraryEntry,
  status: TrackingStatus,
  now: Date = new Date(),
): LibraryEntry {
  if (entry.status === status) return { ...entry };
  const today = todayLocal(now);
  const next: LibraryEntry = {
    ...entry,
    status,
    updatedAt: now.toISOString(),
  };
  if (status === 'watching' && !next.startedOn) {
    next.startedOn = today;
  }
  if (status === 'completed' && !next.completedOn) {
    next.completedOn = today;
  }
  return next;
}

/**
 * Setting an entry to Completed fills in the known catalog total when the
 * user's saved progress is behind it. Never reduces saved progress.
 */
export function applyCompletionProgress(
  entry: LibraryEntry,
  anime: AnimeMetadata | undefined,
): { entry: LibraryEntry; raisedTo: number | null } {
  const total = anime?.totalEpisodes;
  if (typeof total === 'number' && Number.isFinite(total) && total > 0) {
    if (entry.episodesWatched < total) {
      return {
        entry: { ...entry, episodesWatched: Math.floor(total) },
        raisedTo: Math.floor(total),
      };
    }
  }
  return { entry, raisedTo: null };
}

export function applyProgress(
  entry: LibraryEntry,
  value: unknown,
  now: Date = new Date(),
): LibraryEntry {
  return {
    ...entry,
    episodesWatched: normalizeProgress(value),
    updatedAt: now.toISOString(),
  };
}

export interface AddResult {
  state: AppState;
  entry: LibraryEntry;
  created: boolean;
}

/** Add an anime to the library. One entry per stable anime id — existing entries are returned untouched. */
export function addAnimeToLibrary(
  state: AppState,
  anime: AnimeMetadata,
  status: TrackingStatus = 'planned',
  now: Date = new Date(),
): AddResult {
  const existing = state.entriesByAnimeId[anime.id];
  if (existing) {
    // Refresh provider metadata cache but never touch user tracking data.
    return {
      state: { ...state, animeById: { ...state.animeById, [anime.id]: anime } },
      entry: existing,
      created: false,
    };
  }
  const entry = createEntry(anime.id, status, now);
  return {
    state: {
      ...state,
      animeById: { ...state.animeById, [anime.id]: anime },
      entriesByAnimeId: { ...state.entriesByAnimeId, [anime.id]: entry },
    },
    entry,
    created: true,
  };
}

export function updateEntry(
  state: AppState,
  animeId: string,
  updater: (entry: LibraryEntry) => LibraryEntry,
): AppState {
  const current = state.entriesByAnimeId[animeId];
  if (!current) return state;
  const next = updater(current);
  return {
    ...state,
    entriesByAnimeId: { ...state.entriesByAnimeId, [animeId]: next },
  };
}

/** Remove an entry. The cached catalog metadata is kept so re-adding later is cheap. */
export function removeEntry(state: AppState, animeId: string): AppState {
  if (!state.entriesByAnimeId[animeId]) return state;
  const entriesByAnimeId = { ...state.entriesByAnimeId };
  delete entriesByAnimeId[animeId];
  return { ...state, entriesByAnimeId };
}

export function sanitizeEntryPatch(patch: Partial<LibraryEntry>): Partial<LibraryEntry> {
  const out: Partial<LibraryEntry> = {};
  if (patch.status !== undefined && isTrackingStatus(patch.status)) out.status = patch.status;
  if (patch.episodesWatched !== undefined) out.episodesWatched = normalizeProgress(patch.episodesWatched);
  if (patch.userRating !== undefined) out.userRating = normalizeRating(patch.userRating);
  if (patch.isFavorite !== undefined) out.isFavorite = Boolean(patch.isFavorite);
  if (patch.tags !== undefined) out.tags = normalizeTags(patch.tags);
  if (patch.notes !== undefined) out.notes = normalizeNotes(patch.notes);
  if (patch.startedOn !== undefined) out.startedOn = normalizeDateString(patch.startedOn);
  if (patch.completedOn !== undefined) out.completedOn = normalizeDateString(patch.completedOn);
  if (patch.rewatchCount !== undefined) out.rewatchCount = normalizeRewatchCount(patch.rewatchCount);
  return out;
}

/** True when saved progress exceeds the known catalog total (kept, with a UI warning). */
export function exceedsKnownTotal(entry: LibraryEntry, anime: AnimeMetadata | undefined): boolean {
  const total = anime?.totalEpisodes;
  return typeof total === 'number' && Number.isFinite(total) && total > 0 && entry.episodesWatched > total;
}

/** Deterministic hue for placeholder posters, derived from id. */
export function placeholderHue(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 360;
}

export function normalizeTimestamps(entry: LibraryEntry, fallbackIso: string): LibraryEntry {
  const createdAt = typeof entry.createdAt === 'string' && entry.createdAt ? entry.createdAt : fallbackIso;
  const updatedAt = typeof entry.updatedAt === 'string' && entry.updatedAt ? entry.updatedAt : createdAt;
  return { ...entry, createdAt, updatedAt };
}

export { SCHEMA_VERSION };
