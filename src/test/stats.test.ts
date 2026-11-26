import { describe, expect, it } from 'vitest';
import { computeStats, completionRate } from '../domain/stats';
import { createDefaultState, type AppState } from '../types';

function makeState(): AppState {
  const state = createDefaultState();
  state.animeById = {
    a: { id: 'a', source: 'jikan', title: 'Alpha', totalEpisodes: 12, genres: ['Action', 'Fantasy'] },
    b: { id: 'b', source: 'jikan', title: 'Beta', totalEpisodes: 24, genres: ['Action'] },
    c: { id: 'c', source: 'manual', title: 'Gamma', genres: ['Slice of Life'] },
    d: { id: 'd', source: 'jikan', title: 'Delta', genres: [] },
  };
  state.entriesByAnimeId = {
    a: {
      animeId: 'a', status: 'completed', episodesWatched: 12, userRating: 9,
      isFavorite: true, tags: [], notes: '', startedOn: '2026-01-01', completedOn: '2026-02-10',
      rewatchCount: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-02-10T00:00:00Z',
    },
    b: {
      animeId: 'b', status: 'watching', episodesWatched: 7, userRating: null,
      isFavorite: false, tags: [], notes: '', startedOn: '2026-10-01', completedOn: null,
      rewatchCount: 0, createdAt: '2026-10-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
    },
    c: {
      animeId: 'c', status: 'completed', episodesWatched: 3, userRating: 7,
      isFavorite: true, tags: [], notes: '', startedOn: '2026-02-02', completedOn: '2026-02-20',
      rewatchCount: 0, createdAt: '2026-02-02T00:00:00Z', updatedAt: '2026-02-20T00:00:00Z',
    },
    d: {
      animeId: 'd', status: 'planned', episodesWatched: 0, userRating: null,
      isFavorite: false, tags: [], notes: '', startedOn: null, completedOn: null,
      rewatchCount: 0, createdAt: '2026-11-01T00:00:00Z', updatedAt: '2026-11-01T00:00:00Z',
    },
  };
  return state;
}

describe('computeStats', () => {
  it('counts tracked titles and statuses', () => {
    const stats = computeStats(makeState());
    expect(stats.tracked).toBe(4);
    expect(stats.byStatus.completed).toBe(2);
    expect(stats.byStatus.watching).toBe(1);
    expect(stats.byStatus.planned).toBe(1);
    expect(stats.byStatus.on_hold).toBe(0);
    expect(stats.byStatus.dropped).toBe(0);
  });

  it('sums episodes watched', () => {
    expect(computeStats(makeState()).episodesWatched).toBe(22);
  });

  it('averages personal rating over rated entries only', () => {
    const stats = computeStats(makeState());
    expect(stats.ratingCount).toBe(2);
    expect(stats.averageRating).toBeCloseTo(8);
  });

  it('builds genre breakdown sorted by count then name', () => {
    const stats = computeStats(makeState());
    expect(stats.genreBreakdown).toEqual([
      { genre: 'Action', count: 2 },
      { genre: 'Fantasy', count: 1 },
      { genre: 'Slice of Life', count: 1 },
    ]);
  });

  it('builds a monthly completion trend from completedOn dates', () => {
    const stats = computeStats(makeState());
    expect(stats.completionTrend).toEqual([{ key: '2026-02', label: 'Feb 2026', count: 2 }]);
  });

  it('counts favorites and rewatches', () => {
    const stats = computeStats(makeState());
    expect(stats.favorites).toBe(2);
    expect(stats.rewatches).toBe(1);
  });

  it('computes completion rate', () => {
    expect(completionRate(computeStats(makeState()))).toBeCloseTo(0.5);
  });

  it('handles an empty library honestly', () => {
    const stats = computeStats(createDefaultState());
    expect(stats.tracked).toBe(0);
    expect(stats.episodesWatched).toBe(0);
    expect(stats.averageRating).toBeNull();
    expect(stats.ratingCount).toBe(0);
    expect(stats.genreBreakdown).toEqual([]);
    expect(stats.completionTrend).toEqual([]);
    expect(completionRate(stats)).toBeNull();
  });

  it('rating distribution buckets are correct', () => {
    const stats = computeStats(makeState());
    expect(stats.ratingDistribution[8].count).toBe(1); // rating 9
    expect(stats.ratingDistribution[6].count).toBe(1); // rating 7
    expect(stats.ratingDistribution.reduce((sum, b) => sum + b.count, 0)).toBe(2);
  });
});
