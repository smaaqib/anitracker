/**
 * Versioned JSON export/import and CSV export for the user's library.
 */
import {
  SCHEMA_VERSION,
  type AppState,
  type Preferences,
  type TrackingStatus,
} from '../types';
import { STATUS_LABELS } from './library';
import { sanitizeAppState } from './sanitize';

export const EXPORT_APP = 'anitracker';

export interface ExportFile {
  app: typeof EXPORT_APP;
  schemaVersion: number;
  exportedAt: string;
  animeById: AppState['animeById'];
  entriesByAnimeId: AppState['entriesByAnimeId'];
  preferences: Preferences;
}

export interface ParsedImport {
  animeById: AppState['animeById'];
  entriesByAnimeId: AppState['entriesByAnimeId'];
  preferences: Partial<Preferences>;
  /** Counts of records rejected by validation (0 when file is fully valid). */
  invalidEntries: number;
  invalidAnime: number;
  warnings: string[];
}

export type ParseImportResult =
  | { ok: true; data: ParsedImport }
  | { ok: false; error: string };

export function buildExportObject(state: AppState, now: Date = new Date()): ExportFile {
  return {
    app: EXPORT_APP,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    animeById: state.animeById,
    entriesByAnimeId: state.entriesByAnimeId,
    preferences: state.preferences,
  };
}

export function serializeExport(state: AppState): string {
  return JSON.stringify(buildExportObject(state), null, 2);
}

/** Parse and validate an imported backup. Never throws; never mutates anything. */
export function parseImportText(text: string): ParseImportResult {
  if (text.length > 25 * 1024 * 1024) {
    return { ok: false, error: 'That file is larger than 25 MB — it does not look like an Anime Tracker backup.' };
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'The file is not valid JSON. Nothing was imported.' };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'The file does not contain an Anime Tracker backup object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.app !== undefined && obj.app !== EXPORT_APP) {
    return { ok: false, error: `This backup is for "${String(obj.app)}", not Anime Tracker.` };
  }
  const version = obj.schemaVersion;
  if (typeof version === 'number' && version > SCHEMA_VERSION) {
    return {
      ok: false,
      error: `This backup uses schema v${version}, newer than this app supports (v${SCHEMA_VERSION}). Update the app and try again.`,
    };
  }
  if (obj.entriesByAnimeId === undefined && obj.animeById === undefined) {
    return { ok: false, error: 'The file has no library data (missing entriesByAnimeId).' };
  }

  // Reuse the same lenient sanitizer as local persistence, but keep raw preferences too.
  const { state, warnings, droppedEntries, droppedAnime } = sanitizeAppState(obj);
  const rawPrefs = obj.preferences && typeof obj.preferences === 'object' ? (obj.preferences as Record<string, unknown>) : undefined;
  const preferences: Partial<Preferences> = {};
  if (rawPrefs) {
    if (rawPrefs.theme === 'light' || rawPrefs.theme === 'dark' || rawPrefs.theme === 'system') {
      preferences.theme = rawPrefs.theme;
    }
    if (rawPrefs.libraryView === 'grid' || rawPrefs.libraryView === 'list') {
      preferences.libraryView = rawPrefs.libraryView;
    }
  }

  const entryCount = Object.keys(state.entriesByAnimeId).length;
  if (entryCount === 0 && droppedEntries > 0) {
    return { ok: false, error: 'Every library entry in the file was invalid. Nothing was imported.' };
  }
  if (entryCount === 0 && droppedAnime > 0) {
    return { ok: false, error: 'Every catalog record in the file was invalid. Nothing was imported.' };
  }

  return {
    ok: true,
    data: {
      animeById: state.animeById,
      entriesByAnimeId: state.entriesByAnimeId,
      preferences,
      invalidEntries: droppedEntries,
      invalidAnime: droppedAnime,
      warnings,
    },
  };
}

export type DuplicateStrategy = 'skip' | 'replace';

export interface ImportSummary {
  added: number;
  /** Duplicate entries present in both backup and current library. */
  duplicates: number;
  /** Titles that will replace existing entries (strategy = replace). */
  toReplace: number;
  /** Titles that will be skipped (strategy = skip). */
  toSkip: number;
  invalidEntries: number;
  invalidAnime: number;
  warnings: string[];
}

export function summarizeImport(
  current: AppState,
  data: ParsedImport,
  _strategy: DuplicateStrategy,
): ImportSummary {
  let duplicates = 0;
  for (const id of Object.keys(data.entriesByAnimeId)) {
    if (current.entriesByAnimeId[id]) duplicates += 1;
  }
  const added = Object.keys(data.entriesByAnimeId).length - duplicates;
  return {
    added,
    duplicates,
    toReplace: _strategy === 'replace' ? duplicates : 0,
    toSkip: _strategy === 'skip' ? duplicates : 0,
    invalidEntries: data.invalidEntries,
    invalidAnime: data.invalidAnime,
    warnings: data.warnings,
  };
}

/**
 * Merge a validated import into the current state.
 * - New anime ids are added.
 * - Duplicates are skipped or replaced according to strategy.
 * - Current preferences are kept unless the backup carried valid ones.
 */
export function applyImport(
  current: AppState,
  data: ParsedImport,
  strategy: DuplicateStrategy,
): { next: AppState; added: number; replaced: number; skipped: number } {
  const animeById = { ...current.animeById };
  let added = 0;
  let replaced = 0;
  let skipped = 0;

  for (const [id, anime] of Object.entries(data.animeById)) {
    if (!current.animeById[id]) animeById[id] = anime;
  }

  const entriesByAnimeId = { ...current.entriesByAnimeId };
  for (const [id, entry] of Object.entries(data.entriesByAnimeId)) {
    animeById[id] = data.animeById[id] ?? animeById[id];
    if (entriesByAnimeId[id]) {
      if (strategy === 'replace') {
        entriesByAnimeId[id] = entry;
        replaced += 1;
      } else {
        skipped += 1;
        // Keep current entry, but refresh the cached metadata for it.
      }
    } else {
      entriesByAnimeId[id] = entry;
      added += 1;
    }
  }

  const preferences: Preferences = {
    ...current.preferences,
    ...data.preferences,
  };

  return {
    next: { ...current, animeById, entriesByAnimeId, preferences },
    added,
    replaced,
    skipped,
  };
}

const CSV_COLUMNS = [
  'title',
  'status',
  'episodes_watched',
  'total_episodes',
  'rating',
  'favorite',
  'tags',
  'started_on',
  'completed_on',
  'rewatch_count',
  'notes',
] as const;

function csvCell(value: string | number | boolean | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function libraryToCsv(state: AppState): string {
  const rows: string[] = [CSV_COLUMNS.join(',')];
  const entries = Object.values(state.entriesByAnimeId).sort((a, b) => {
    const ta = state.animeById[a.animeId]?.title ?? '';
    const tb = state.animeById[b.animeId]?.title ?? '';
    return ta.localeCompare(tb);
  });
  for (const entry of entries) {
    const anime = state.animeById[entry.animeId];
    const statusLabel = STATUS_LABELS[entry.status as TrackingStatus] ?? entry.status;
    rows.push(
      [
        csvCell(anime?.title ?? ''),
        csvCell(statusLabel),
        csvCell(entry.episodesWatched),
        csvCell(anime?.totalEpisodes ?? ''),
        csvCell(entry.userRating ?? ''),
        csvCell(entry.isFavorite ? 'yes' : 'no'),
        csvCell(entry.tags.join('; ')),
        csvCell(entry.startedOn ?? ''),
        csvCell(entry.completedOn ?? ''),
        csvCell(entry.rewatchCount),
        csvCell(entry.notes.replace(/\r?\n/g, ' ')),
      ].join(','),
    );
  }
  // BOM so spreadsheet tools detect UTF-8.
  return '﻿' + rows.join('\r\n');
}
