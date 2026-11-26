/**
 * Statistics computed purely from the user's saved library.
 * No watch-time estimates, no fabricated numbers — if data is missing we say so.
 */
import { STATUS_ORDER } from './library';
import type { AppState, TrackingStatus } from '../types';

export interface GenreStat {
  genre: string;
  count: number;
}

export interface MonthStat {
  /** YYYY-MM */
  key: string;
  /** e.g. "Nov 2026" */
  label: string;
  count: number;
}

export interface RatingBucket {
  rating: number; // 1..10
  count: number;
}

export interface LibraryStats {
  tracked: number;
  favorites: number;
  byStatus: Record<TrackingStatus, number>;
  episodesWatched: number;
  ratingCount: number;
  averageRating: number | null;
  ratingDistribution: RatingBucket[];
  genreBreakdown: GenreStat[];
  /** Completions per calendar month, chronological. Only months with ≥1 completion. */
  completionTrend: MonthStat[];
  rewatches: number;
}

const MONTH_FORMAT = new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric' });

export function computeStats(state: AppState): LibraryStats {
  const entries = Object.values(state.entriesByAnimeId);
  const byStatus: Record<TrackingStatus, number> = {
    planned: 0,
    watching: 0,
    completed: 0,
    on_hold: 0,
    dropped: 0,
  };

  let episodesWatched = 0;
  let favorites = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let rewatches = 0;
  const ratingDistribution: RatingBucket[] = Array.from({ length: 10 }, (_, i) => ({
    rating: i + 1,
    count: 0,
  }));
  const genreCounts = new Map<string, number>();
  const monthCounts = new Map<string, number>();

  for (const entry of entries) {
    if (byStatus[entry.status] !== undefined) byStatus[entry.status] += 1;
    episodesWatched += entry.episodesWatched;
    if (entry.isFavorite) favorites += 1;
    rewatches += entry.rewatchCount;

    if (entry.userRating !== null) {
      ratingCount += 1;
      ratingSum += entry.userRating;
      if (entry.userRating >= 1 && entry.userRating <= 10) {
        ratingDistribution[entry.userRating - 1].count += 1;
      }
    }

    const genres = state.animeById[entry.animeId]?.genres ?? [];
    for (const genre of new Set(genres)) {
      genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + 1);
    }

    if (entry.completedOn && /^\d{4}-\d{2}$/.test(entry.completedOn.slice(0, 7))) {
      const key = entry.completedOn.slice(0, 7);
      monthCounts.set(key, (monthCounts.get(key) ?? 0) + 1);
    }
  }

  const genreBreakdown = [...genreCounts.entries()]
    .map(([genre, count]) => ({ genre, count }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));

  const completionTrend = [...monthCounts.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, count]) => {
      const [y, m] = key.split('-').map(Number);
      const label = MONTH_FORMAT.format(new Date(y, m - 1, 1));
      return { key, label, count };
    });

  return {
    tracked: entries.length,
    favorites,
    byStatus,
    episodesWatched,
    ratingCount,
    averageRating: ratingCount > 0 ? ratingSum / ratingCount : null,
    ratingDistribution,
    genreBreakdown,
    completionTrend,
    rewatches,
  };
}

export function completionRate(stats: LibraryStats): number | null {
  if (stats.tracked === 0) return null;
  return stats.byStatus.completed / stats.tracked;
}

export { STATUS_ORDER };
