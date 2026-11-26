/**
 * Local persistence behind a small repository API.
 * UI components never touch localStorage directly.
 */
import { createDefaultState, SCHEMA_VERSION, type AppState } from '../types';
import { sanitizeAppState } from '../domain/sanitize';

const KEY = 'anitracker.data.v1';
const CORRUPT_PREFIX = `${KEY}.corrupt.`;
const FUTURE_PREFIX = `${KEY}.future.`;

export interface LoadResult {
  state: AppState;
  /** True when stored data was missing/unusable and we recovered. */
  recovered: boolean;
  message: string | null;
  warnings: string[];
}

function safeStorage(): Storage | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadState(): LoadResult {
  const storage = safeStorage();
  if (!storage) {
    return {
      state: createDefaultState(),
      recovered: true,
      message: 'Browser storage is unavailable; your library will not persist.',
      warnings: [],
    };
  }
  let raw: string | null = null;
  try {
    raw = storage.getItem(KEY);
  } catch {
    return {
      state: createDefaultState(),
      recovered: true,
      message: 'Browser storage is blocked; your library will not persist.',
      warnings: [],
    };
  }
  if (!raw) {
    return { state: createDefaultState(), recovered: false, message: null, warnings: [] };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    const schemaVersion =
      parsed && typeof parsed === 'object' && typeof (parsed as Record<string, unknown>).schemaVersion === 'number'
        ? ((parsed as Record<string, unknown>).schemaVersion as number)
        : null;
    if (schemaVersion !== null && schemaVersion > SCHEMA_VERSION) {
      // Back up rather than destroy data written by a newer app version.
      try {
        storage.setItem(`${FUTURE_PREFIX}${Date.now()}`, raw);
        storage.removeItem(KEY);
      } catch {
        /* best effort */
      }
      return {
        state: createDefaultState(),
        recovered: true,
        message:
          'Your saved data was created by a newer version of Anime Tracker. It was set aside as a backup and a fresh library was started.',
        warnings: [],
      };
    }
    const { state, warnings } = sanitizeAppState(parsed);
    return { state, recovered: false, message: null, warnings };
  } catch {
    // Unreadable JSON: move the corrupt blob aside, never crash, start fresh.
    try {
      storage.setItem(`${CORRUPT_PREFIX}${Date.now()}`, raw);
      storage.removeItem(KEY);
    } catch {
      /* best effort */
    }
    return {
      state: createDefaultState(),
      recovered: true,
      message: 'Saved data was unreadable and has been backed up. A fresh library was started — export a new backup once you re-add titles.',
      warnings: [],
    };
  }
}

/** Persist state. Returns false when storage is full/blocked (UI should warn, not crash). */
export function saveState(state: AppState): boolean {
  const storage = safeStorage();
  if (!storage) return false;
  try {
    storage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearPersistedState(): void {
  const storage = safeStorage();
  if (!storage) return;
  try {
    storage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
