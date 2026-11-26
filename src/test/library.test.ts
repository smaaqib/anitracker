import { describe, expect, it } from 'vitest';
import {
  addAnimeToLibrary,
  applyCompletionProgress,
  applyProgress,
  applyStatus,
  createEntry,
  normalizeProgress,
  normalizeRating,
  normalizeTags,
  removeEntry,
  sanitizeEntryPatch,
  STATUS_LABELS,
} from '../domain/library';
import { createDefaultState, type AnimeMetadata } from '../types';

function makeAnime(overrides: Partial<AnimeMetadata> = {}): AnimeMetadata {
  return {
    id: 'jikan:100',
    source: 'jikan',
    sourceId: '100',
    title: 'Test Anime',
    totalEpisodes: 12,
    genres: ['Action'],
    ...overrides,
  };
}

describe('normalizeProgress', () => {
  it('coerces to non-negative integers', () => {
    expect(normalizeProgress(5)).toBe(5);
    expect(normalizeProgress(3.9)).toBe(3);
    expect(normalizeProgress(-2)).toBe(0);
    expect(normalizeProgress(Number.NaN)).toBe(0);
    expect(normalizeProgress('7')).toBe(7);
    expect(normalizeProgress('nope')).toBe(0);
    expect(normalizeProgress(undefined)).toBe(0);
    expect(normalizeProgress(Infinity)).toBe(0);
  });
});

describe('normalizeRating', () => {
  it('keeps only integers 1-10', () => {
    expect(normalizeRating(1)).toBe(1);
    expect(normalizeRating(10)).toBe(10);
    expect(normalizeRating(0)).toBeNull();
    expect(normalizeRating(11)).toBeNull();
    expect(normalizeRating(5.6)).toBe(6);
    expect(normalizeRating(null)).toBeNull();
    expect(normalizeRating('')).toBeNull();
    expect(normalizeRating('8')).toBe(8);
  });
});

describe('normalizeTags', () => {
  it('trims, lowercases, dedupes and limits', () => {
    expect(normalizeTags(['  Shonen ', 'SHONEN', 'classic'])).toEqual(['shonen', 'classic']);
    expect(normalizeTags('not-an-array')).toEqual([]);
    expect(normalizeTags([123, null, 'ok'])).toEqual(['ok']);
  });
});

describe('status transitions', () => {
  const fixedNow = new Date('2026-11-26T12:00:00Z');

  it('sets startedOn the first time an entry becomes Watching', () => {
    const entry = createEntry('jikan:1', 'planned', fixedNow);
    expect(entry.startedOn).toBeNull();
    const watching = applyStatus(entry, 'watching', fixedNow);
    expect(watching.startedOn).toBe('2026-11-26');
  });

  it('keeps an existing startedOn when moving to Watching again', () => {
    const entry = { ...createEntry('jikan:1', 'planned', fixedNow), startedOn: '2020-01-15' };
    const watching = applyStatus(entry, 'watching', fixedNow);
    expect(watching.startedOn).toBe('2020-01-15');
  });

  it('sets completedOn the first time an entry becomes Completed', () => {
    const entry = createEntry('jikan:1', 'watching', fixedNow);
    const completed = applyStatus(entry, 'completed', fixedNow);
    expect(completed.completedOn).toBe('2026-11-26');
  });

  it('never erases progress, rating, notes or tags on status change', () => {
    let entry = createEntry('jikan:1', 'watching', fixedNow);
    entry = { ...entry, episodesWatched: 9, userRating: 8, notes: 'great', tags: ['x'], isFavorite: true };
    const dropped = applyStatus(entry, 'dropped', fixedNow);
    expect(dropped.episodesWatched).toBe(9);
    expect(dropped.userRating).toBe(8);
    expect(dropped.notes).toBe('great');
    expect(dropped.tags).toEqual(['x']);
    expect(dropped.isFavorite).toBe(true);
  });

  it('keeps startedOn when moving to On Hold and back to Watching', () => {
    const entry = createEntry('jikan:1', 'watching', fixedNow);
    const hold = applyStatus(entry, 'on_hold', fixedNow);
    const back = applyStatus(hold, 'watching', fixedNow);
    expect(back.startedOn).toBe('2026-11-26');
  });
});

describe('applyCompletionProgress', () => {
  it('raises progress to the known catalog total when behind', () => {
    const entry = { ...createEntry('jikan:1', 'watching'), episodesWatched: 5 };
    const { entry: next, raisedTo } = applyCompletionProgress(entry, makeAnime({ totalEpisodes: 12 }));
    expect(raisedTo).toBe(12);
    expect(next.episodesWatched).toBe(12);
  });

  it('never reduces user progress that exceeds the catalog total', () => {
    const entry = { ...createEntry('jikan:1', 'watching'), episodesWatched: 15 };
    const { entry: next, raisedTo } = applyCompletionProgress(entry, makeAnime({ totalEpisodes: 12 }));
    expect(raisedTo).toBeNull();
    expect(next.episodesWatched).toBe(15);
  });

  it('does nothing when the total is unknown', () => {
    const entry = { ...createEntry('jikan:1', 'watching'), episodesWatched: 5 };
    const { entry: next, raisedTo } = applyCompletionProgress(entry, makeAnime({ totalEpisodes: null }));
    expect(raisedTo).toBeNull();
    expect(next.episodesWatched).toBe(5);
  });
});

describe('addAnimeToLibrary duplicate prevention', () => {
  it('creates one entry per stable id and leaves existing entries untouched', () => {
    const anime = makeAnime();
    let state = createDefaultState();
    const first = addAnimeToLibrary(state, anime, 'watching');
    expect(first.created).toBe(true);
    state = first.state;

    const edited = applyProgress(first.entry, 7);
    state = { ...state, entriesByAnimeId: { 'jikan:100': edited } };

    const second = addAnimeToLibrary(state, anime, 'planned');
    expect(second.created).toBe(false);
    expect(second.entry.episodesWatched).toBe(7);
    expect(second.entry.status).toBe('watching');
    expect(Object.keys(second.state.entriesByAnimeId)).toHaveLength(1);
  });

  it('refreshes cached metadata without touching user data on re-add', () => {
    const anime = makeAnime({ score: 7.5 });
    const { state, entry } = addAnimeToLibrary(createDefaultState(), anime, 'planned');
    const withProgress = { ...entry, episodesWatched: 4 };
    const state2 = { ...state, entriesByAnimeId: { 'jikan:100': withProgress } };
    const refreshed = addAnimeToLibrary(state2, { ...anime, score: 8.1 }, 'planned');
    expect(refreshed.state.animeById['jikan:100'].score).toBe(8.1);
    expect(refreshed.state.entriesByAnimeId['jikan:100'].episodesWatched).toBe(4);
  });
});

describe('removeEntry', () => {
  it('removes only the entry', () => {
    const { state } = addAnimeToLibrary(createDefaultState(), makeAnime(), 'planned');
    const next = removeEntry(state, 'jikan:100');
    expect(next.entriesByAnimeId['jikan:100']).toBeUndefined();
    expect(next.animeById['jikan:100']).toBeDefined();
  });
});

describe('sanitizeEntryPatch', () => {
  it('drops invalid values and clamps the rest', () => {
    const patch = sanitizeEntryPatch({
      episodesWatched: -5,
      userRating: 99,
      status: 'bogus' as never,
      tags: ['ok'],
      notes: 'hi',
    });
    expect(patch.episodesWatched).toBe(0);
    expect(patch.userRating).toBeNull();
    expect(patch.status).toBeUndefined();
    expect(patch.tags).toEqual(['ok']);
    expect(patch.notes).toBe('hi');
  });
});

describe('status labels', () => {
  it('covers every status', () => {
    expect(STATUS_LABELS.planned).toBe('Plan to Watch');
    expect(STATUS_LABELS.watching).toBe('Watching');
    expect(STATUS_LABELS.completed).toBe('Completed');
    expect(STATUS_LABELS.on_hold).toBe('On Hold');
    expect(STATUS_LABELS.dropped).toBe('Dropped');
  });
});
