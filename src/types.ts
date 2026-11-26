/**
 * Shared domain types for Anime Tracker.
 *
 * The app keeps provider-owned catalog metadata (AnimeMetadata) strictly
 * separate from user-owned tracking data (LibraryEntry). Entries reference
 * metadata by a stable anime id.
 */

export type TrackingStatus =
  | 'planned'
  | 'watching'
  | 'completed'
  | 'on_hold'
  | 'dropped';

export type CatalogSource = 'jikan' | 'manual';

export interface AnimeMetadata {
  /** Stable id. `jikan:<mal_id>` for catalog entries, `local:<uuid>` for manual. */
  id: string;
  source: CatalogSource;
  /** Provider id (e.g. MyAnimeList id as a string) when source is jikan. */
  sourceId?: string;
  title: string;
  englishTitle?: string;
  nativeTitle?: string;
  synonyms?: string[];
  imageUrl?: string;
  synopsis?: string;
  /** e.g. "TV", "Movie", "OVA", "ONA", "Special" */
  format?: string;
  /** Normalized label: "Currently Airing" | "Finished Airing" | "Not Yet Aired", or raw provider text. */
  airingStatus?: string;
  /** null/undefined when unknown (or "TBA" for not-yet-aired series). */
  totalEpisodes?: number | null;
  /** Provider score 0-10, null when unrated. */
  score?: number | null;
  genres?: string[];
  studios?: string[];
  startYear?: number | null;
  season?: string | null;
  /** Provider-supplied general broadcast slot (NOT a confirmed next-episode date). */
  broadcastDay?: string | null;
  broadcastTime?: string | null;
  broadcastTimezone?: string | null;
  sourceUrl?: string | null;
  lastFetchedAt?: string | null;
}

export interface LibraryEntry {
  animeId: string;
  status: TrackingStatus;
  /** Non-negative integer. May exceed a known catalog total; UI warns in that case. */
  episodesWatched: number;
  /** Optional personal rating, integer 1-10. */
  userRating: number | null;
  isFavorite: boolean;
  tags: string[];
  notes: string;
  /** Local calendar dates, YYYY-MM-DD. */
  startedOn: string | null;
  completedOn: string | null;
  rewatchCount: number;
  createdAt: string;
  updatedAt: string;
}

export type ThemePreference = 'light' | 'dark' | 'system';
export type LibraryView = 'grid' | 'list';

export interface Preferences {
  theme: ThemePreference;
  libraryView: LibraryView;
}

export const SCHEMA_VERSION = 1;

export interface AppState {
  schemaVersion: number;
  /** Provider-owned catalog metadata, keyed by anime id. */
  animeById: Record<string, AnimeMetadata>;
  /** User-owned tracking entries, keyed by anime id (one entry per anime). */
  entriesByAnimeId: Record<string, LibraryEntry>;
  preferences: Preferences;
}

export function createDefaultState(): AppState {
  return {
    schemaVersion: SCHEMA_VERSION,
    animeById: {},
    entriesByAnimeId: {},
    preferences: { theme: 'system', libraryView: 'grid' },
  };
}
