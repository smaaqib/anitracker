import { beforeEach, describe, expect, it } from 'vitest';
import { clearPersistedState, loadState, saveState } from '../persistence/storage';
import { addAnimeToLibrary, applyProgress, applyStatus } from '../domain/library';
import { createDefaultState, SCHEMA_VERSION, type AnimeMetadata } from '../types';

const KEY = 'anitracker.data.v1';

const sampleAnime: AnimeMetadata = {
  id: 'jikan:42',
  source: 'jikan',
  sourceId: '42',
  title: 'Reload Test Anime',
  totalEpisodes: 24,
  genres: ['Action'],
};

beforeEach(() => {
  window.localStorage.clear();
});

describe('save/load roundtrip', () => {
  it('persists progress and status across a simulated reload', () => {
    let state = createDefaultState();
    const added = addAnimeToLibrary(state, sampleAnime, 'watching');
    state = added.state;
    state = {
      ...state,
      entriesByAnimeId: {
        'jikan:42': applyProgress(added.entry, 10),
      },
    };
    expect(saveState(state)).toBe(true);

    const reloaded = loadState();
    expect(reloaded.recovered).toBe(false);
    expect(reloaded.state.entriesByAnimeId['jikan:42'].episodesWatched).toBe(10);
    expect(reloaded.state.entriesByAnimeId['jikan:42'].status).toBe('watching');
  });

  it('persists status changes and completion dates', () => {
    let state = createDefaultState();
    const added = addAnimeToLibrary(state, sampleAnime, 'watching');
    const completed = applyStatus(added.entry, 'completed');
    state = { ...added.state, entriesByAnimeId: { 'jikan:42': completed } };
    saveState(state);

    const reloaded = loadState();
    expect(reloaded.state.entriesByAnimeId['jikan:42'].status).toBe('completed');
    expect(reloaded.state.entriesByAnimeId['jikan:42'].completedOn).not.toBeNull();
  });

  it('persists preferences', () => {
    const state = createDefaultState();
    state.preferences.theme = 'dark';
    saveState(state);
    expect(loadState().state.preferences.theme).toBe('dark');
  });
});

describe('recovery from bad data', () => {
  it('returns a fresh library and a backup key when JSON is corrupt', () => {
    window.localStorage.setItem(KEY, '{oops not json');
    const result = loadState();
    expect(result.recovered).toBe(true);
    expect(result.message).toBeTruthy();
    expect(result.state.entriesByAnimeId).toEqual({});
    // Corrupt blob was set aside, not destroyed silently without a trace.
    const keys = Object.keys(window.localStorage);
    expect(keys.some((k) => k.startsWith(`${KEY}.corrupt.`))).toBe(true);
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });

  it('refuses data from a newer schema version and preserves it as backup', () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({ schemaVersion: SCHEMA_VERSION + 1, animeById: {}, entriesByAnimeId: {}, preferences: {} }),
    );
    const result = loadState();
    expect(result.recovered).toBe(true);
    expect(result.state.entriesByAnimeId).toEqual({});
    const keys = Object.keys(window.localStorage);
    expect(keys.some((k) => k.startsWith(`${KEY}.future.`))).toBe(true);
  });

  it('drops invalid records but keeps valid ones instead of crashing', () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        schemaVersion: 1,
        animeById: {
          'jikan:1': { id: 'jikan:1', source: 'jikan', title: 'Good Anime', genres: [] },
          'bad:1': { title: '' }, // invalid: no id, title empty
        },
        entriesByAnimeId: {
          'jikan:1': { animeId: 'jikan:1', status: 'watching', episodesWatched: 3 },
          'bad:1': { animeId: 'bad:1', status: 'bogus' },
          'ghost:1': { animeId: 'ghost:1', status: 'planned' }, // no metadata → recovered manual stub
        },
        preferences: { theme: 'neon' }, // invalid → default
      }),
    );
    const result = loadState();
    expect(result.state.entriesByAnimeId['jikan:1'].episodesWatched).toBe(3);
    expect(result.state.entriesByAnimeId['bad:1']).toBeUndefined();
    expect(result.state.preferences.theme).toBe('system');
    expect(result.state.animeById['jikan:1'].title).toBe('Good Anime');
  });

  it('returns defaults when storage is empty', () => {
    const result = loadState();
    expect(result.recovered).toBe(false);
    expect(result.state.schemaVersion).toBe(SCHEMA_VERSION);
  });
});

describe('clearPersistedState', () => {
  it('removes the stored library', () => {
    saveState(createDefaultState());
    clearPersistedState();
    expect(window.localStorage.getItem(KEY)).toBeNull();
  });
});
