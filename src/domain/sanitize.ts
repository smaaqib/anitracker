/**
 * Lenient sanitizer for untrusted data (localStorage payloads, imported backups).
 * Drops invalid records rather than crashing; reports what was dropped.
 */
import {
  createDefaultState,
  SCHEMA_VERSION,
  type AnimeMetadata,
  type AppState,
  type CatalogSource,
  type LibraryEntry,
  type Preferences,
  type ThemePreference,
} from '../types';
import {
  isTrackingStatus,
  normalizeDateString,
  normalizeNotes,
  normalizeProgress,
  normalizeRating,
  normalizeTags,
} from './library';

export interface SanitizeResult {
  state: AppState;
  /** Human-readable notes about dropped or repaired records. */
  warnings: string[];
  droppedEntries: number;
  droppedAnime: number;
}

function asObject(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asNullableString(value: unknown): string | null {
  const s = asString(value);
  return s ? s : null;
}

function asNumber(value: unknown): number | null {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
}

function asEpisodeTotal(value: unknown): number | null {
  const n = asNumber(value);
  if (n === null || n <= 0) return null;
  return Math.floor(n);
}

function asYear(value: unknown): number | null {
  const n = asNumber(value);
  if (n === null) return null;
  const y = Math.floor(n);
  return y >= 1900 && y <= 2200 ? y : null;
}

function asScore(value: unknown): number | null {
  const n = asNumber(value);
  if (n === null || n < 0 || n > 10) return null;
  return n;
}

function asStringArray(value: unknown, max = 30): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) {
    const s = asString(item);
    if (s) out.push(s.slice(0, 120));
    if (out.length >= max) break;
  }
  return out.length ? out : [];
}

function sanitizeAnime(raw: unknown, fallbackKey: string): AnimeMetadata | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const id = asString(obj.id) ?? (fallbackKey || null);
  const title = asString(obj.title);
  if (!id || !title) return null;
  const source: CatalogSource = obj.source === 'jikan' || obj.source === 'manual' ? obj.source : id.startsWith('local:') ? 'manual' : 'jikan';
  return {
    id,
    source,
    sourceId: asString(obj.sourceId),
    title: title.slice(0, 300),
    englishTitle: asString(obj.englishTitle),
    nativeTitle: asString(obj.nativeTitle),
    synonyms: asStringArray(obj.synonyms),
    imageUrl: asString(obj.imageUrl),
    synopsis: typeof obj.synopsis === 'string' ? obj.synopsis.slice(0, 4000) : undefined,
    format: asString(obj.format),
    airingStatus: asString(obj.airingStatus),
    totalEpisodes: asEpisodeTotal(obj.totalEpisodes),
    score: asScore(obj.score),
    genres: asStringArray(obj.genres),
    studios: asStringArray(obj.studios),
    startYear: asYear(obj.startYear),
    season: asString(obj.season),
    broadcastDay: asNullableString(obj.broadcastDay),
    broadcastTime: asNullableString(obj.broadcastTime),
    broadcastTimezone: asNullableString(obj.broadcastTimezone),
    sourceUrl: asNullableString(obj.sourceUrl),
    lastFetchedAt: asNullableString(obj.lastFetchedAt),
  };
}

function sanitizeEntry(raw: unknown, key: string): LibraryEntry | null {
  const obj = asObject(raw);
  if (!obj) return null;
  const animeId = asString(obj.animeId) ?? (key || null);
  if (!animeId) return null;
  if (!isTrackingStatus(obj.status)) return null;
  const nowIso = new Date().toISOString();
  const createdAt = asString(obj.createdAt) ?? nowIso;
  const updatedAt = asString(obj.updatedAt) ?? createdAt;
  return {
    animeId,
    status: obj.status,
    episodesWatched: normalizeProgress(obj.episodesWatched),
    userRating: normalizeRating(obj.userRating),
    isFavorite: Boolean(obj.isFavorite),
    tags: normalizeTags(obj.tags),
    notes: normalizeNotes(obj.notes),
    startedOn: normalizeDateString(obj.startedOn),
    completedOn: normalizeDateString(obj.completedOn),
    rewatchCount: Math.min(normalizeProgress(obj.rewatchCount), 9999),
    createdAt,
    updatedAt,
  };
}

function sanitizePreferences(raw: unknown): Partial<Preferences> {
  const obj = asObject(raw);
  if (!obj) return {};
  const out: Partial<Preferences> = {};
  const theme = obj.theme;
  if (theme === 'light' || theme === 'dark' || theme === 'system') {
    out.theme = theme as ThemePreference;
  }
  const view = obj.libraryView;
  if (view === 'grid' || view === 'list') out.libraryView = view;
  return out;
}

export function sanitizeAppState(input: unknown): SanitizeResult {
  const warnings: string[] = [];
  const fallback = createDefaultState();
  const root = asObject(input);
  if (!root) {
    return { state: fallback, warnings: ['Stored data was not an object; starting fresh.'], droppedEntries: 0, droppedAnime: 0 };
  }

  const rawAnime = asObject(root.animeById) ?? {};
  const rawEntries = asObject(root.entriesByAnimeId) ?? {};

  const animeById: Record<string, AnimeMetadata> = {};
  let droppedAnime = 0;
  for (const [key, value] of Object.entries(rawAnime)) {
    const anime = sanitizeAnime(value, key);
    if (anime) {
      animeById[anime.id] = anime;
    } else {
      droppedAnime += 1;
    }
  }

  const entriesByAnimeId: Record<string, LibraryEntry> = {};
  let droppedEntries = 0;
  for (const [key, value] of Object.entries(rawEntries)) {
    const entry = sanitizeEntry(value, key);
    if (!entry) {
      droppedEntries += 1;
      continue;
    }
    if (!animeById[entry.animeId]) {
      // An entry without catalog metadata cannot be displayed honestly.
      // Synthesize a clearly-local manual record from what we know.
      animeById[entry.animeId] = {
        id: entry.animeId,
        source: entry.animeId.startsWith('local:') ? 'manual' : 'manual',
        title: 'Untitled (recovered entry)',
        genres: [],
        totalEpisodes: null,
      };
      warnings.push(`Recovered entry "${entry.animeId}" had no catalog metadata; title was reset.`);
    }
    entriesByAnimeId[entry.animeId] = entry;
  }

  if (droppedAnime) warnings.push(`Dropped ${droppedAnime} invalid catalog record(s).`);
  if (droppedEntries) warnings.push(`Dropped ${droppedEntries} invalid library entr${droppedEntries === 1 ? 'y' : 'ies'}.`);

  const prefs = sanitizePreferences(root.preferences);
  const state: AppState = {
    schemaVersion: SCHEMA_VERSION,
    animeById,
    entriesByAnimeId,
    preferences: { ...fallback.preferences, ...prefs },
  };

  return { state, warnings, droppedEntries, droppedAnime };
}

export { SCHEMA_VERSION };
