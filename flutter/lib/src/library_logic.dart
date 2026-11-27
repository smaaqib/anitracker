// Pure library rules — mirrors the web app's TypeScript domain logic.
// No Flutter imports; deterministic given explicit inputs.

import 'models.dart';

String todayLocal() {
  final now = DateTime.now();
  final mm = now.month.toString().padLeft(2, '0');
  final dd = now.day.toString().padLeft(2, '0');
  return '${now.year.toString().padLeft(4, '0')}-$mm-$dd';
}

String nowIso() => DateTime.now().toUtc().toIso8601String();

int normalizeProgress(num? value) {
  if (value == null) return 0;
  final n = value.toDouble();
  if (n.isNaN || n.isInfinite || n < 0) return 0;
  return n.floor().clamp(0, 1 << 31 - 1);
}

int? normalizeRating(num? value) {
  if (value == null) return null;
  final n = value.toDouble();
  if (n.isNaN || n.isInfinite) return null;
  final r = n.round();
  return (r >= 1 && r <= 10) ? r : null;
}

List<String> normalizeTags(List<String>? value) {
  if (value == null) return const [];
  final seen = <String>{};
  for (final raw in value) {
    final tag = raw.trim().toLowerCase();
    if (tag.isEmpty) continue;
    seen.add(tag.length > 60 ? tag.substring(0, 60) : tag);
    if (seen.length >= 24) break;
  }
  return seen.toList(growable: false);
}

String normalizeNotes(String? value) {
  if (value == null) return '';
  return value.length > 5000 ? value.substring(0, 5000) : value;
}

/// Keeps only real ISO calendar dates (YYYY-MM-DD), else null.
String? normalizeDateString(String? value) {
  if (value == null) return null;
  final trimmed = value.trim();
  final parsed = DateTime.tryParse(trimmed);
  if (parsed == null) return null;
  // Reject things like "2026-13-99" that DateTime.tryParse accepts or misreads.
  final mm = trimmed.length == 10 ? trimmed.substring(0, 10) : '';
  if (mm.length != 10 || mm[4] != '-' || mm[7] != '-') return null;
  final y = int.tryParse(mm.substring(0, 4));
  final mo = int.tryParse(mm.substring(5, 7));
  final d = int.tryParse(mm.substring(8, 10));
  if (y == null || mo == null || d == null) return null;
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return mm;
}

LibraryEntry createEntry(TrackingStatus status, {DateTime? now}) {
  final at = (now ?? DateTime.now()).toUtc();
  final iso = at.toIso8601String();
  final local = now ?? DateTime.now();
  String localToday() {
    final mm = local.month.toString().padLeft(2, '0');
    final dd = local.day.toString().padLeft(2, '0');
    return '${local.year.toString().padLeft(4, '0')}-$mm-$dd';
  }

  return LibraryEntry(
    status: status,
    episodesWatched: 0,
    userRating: null,
    isFavorite: false,
    tags: const [],
    notes: '',
    startedOn: status == TrackingStatus.watching ? localToday() : null,
    completedOn: status == TrackingStatus.completed ? localToday() : null,
    rewatchCount: 0,
    createdAt: iso,
    updatedAt: iso,
  );
}

/// Apply a status change, preserving all user data. Sets startedOn the first
/// time an entry becomes Watching, and completedOn the first time it becomes
/// Completed. Never erases dates, notes, tags, ratings or progress.
LibraryEntry applyStatus(
  LibraryEntry entry,
  TrackingStatus status, {
  String? today,
  String? now,
}) {
  if (entry.status == status) return entry;
  final t = today ?? todayLocal();
  final n = now ?? nowIso();
  var next = entry.copyWith(status: status, updatedAt: n);
  if (status == TrackingStatus.watching && next.startedOn == null) {
    next = next.copyWith(startedOn: t);
  }
  if (status == TrackingStatus.completed && next.completedOn == null) {
    next = next.copyWith(completedOn: t);
  }
  return next;
}

/// Setting an entry to Completed fills in the known catalog total when the
/// user's saved progress is behind it. Never reduces saved progress.
/// Returns (entry, raisedTo) where raisedTo is null when unchanged.
(LibraryEntry, int?) applyCompletionProgress(LibraryEntry entry, int? totalEpisodes) {
  if (totalEpisodes != null && totalEpisodes > 0 && entry.episodesWatched < totalEpisodes) {
    return (entry.copyWith(episodesWatched: totalEpisodes), totalEpisodes);
  }
  return (entry, null);
}

/// True when saved progress exceeds the known catalog total (kept, with a UI warning).
bool exceedsKnownTotal(LibraryEntry entry, int? totalEpisodes) =>
    totalEpisodes != null && totalEpisodes > 0 && entry.episodesWatched > totalEpisodes;

/* ---------------- Statistics ---------------- */

class GenreStat {
  const GenreStat(this.genre, this.count);
  final String genre;
  final int count;
}

class MonthStat {
  const MonthStat(this.key, this.label, this.count);
  final String key;
  final String label;
  final int count;
}

class RatingBucket {
  const RatingBucket(this.rating, this.count);
  final int rating;
  final int count;
}

class LibraryStats {
  const LibraryStats({
    required this.tracked,
    required this.favorites,
    required this.byStatus,
    required this.episodesWatched,
    required this.ratingCount,
    required this.averageRating,
    required this.ratingDistribution,
    required this.genreBreakdown,
    required this.completionTrend,
    required this.rewatches,
  });

  final int tracked;
  final int favorites;
  final Map<TrackingStatus, int> byStatus;
  final int episodesWatched;
  final int ratingCount;
  final double? averageRating;
  final List<RatingBucket> ratingDistribution;
  final List<GenreStat> genreBreakdown;

  /// Completions per calendar month, chronological. Only months with ≥1 completion.
  final List<MonthStat> completionTrend;
  final int rewatches;
}

const _monthLabels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

LibraryStats computeStats(List<LibraryItem> items) {
  final byStatus = {for (final s in TrackingStatus.values) s: 0};
  var episodesWatched = 0;
  var favorites = 0;
  var rewatches = 0;
  var ratingSum = 0.0;
  var ratingCount = 0;
  final ratingDistribution = [for (var i = 1; i <= 10; i++) RatingBucket(i, 0)];
  final genreCounts = <String, int>{};
  final monthCounts = <String, int>{};

  for (final item in items) {
    final entry = item.entry;
    byStatus[entry.status] = (byStatus[entry.status] ?? 0) + 1;
    episodesWatched += entry.episodesWatched;
    if (entry.isFavorite) favorites += 1;
    rewatches += entry.rewatchCount;

    final rating = entry.userRating;
    if (rating != null && rating >= 1 && rating <= 10) {
      ratingCount += 1;
      ratingSum += rating;
      ratingDistribution[rating - 1] =
          RatingBucket(rating, ratingDistribution[rating - 1].count + 1);
    }

    for (final genre in item.meta.genres.toSet()) {
      genreCounts[genre] = (genreCounts[genre] ?? 0) + 1;
    }

    final completed = entry.completedOn;
    if (completed != null && completed.length >= 7 && completed[4] == '-') {
      final key = completed.substring(0, 7);
      final y = int.tryParse(key.substring(0, 4));
      final m = int.tryParse(key.substring(5, 7));
      if (y != null && m != null && m >= 1 && m <= 12) {
        monthCounts[key] = (monthCounts[key] ?? 0) + 1;
      }
    }
  }

  final genreBreakdown = genreCounts.entries.map((e) => GenreStat(e.key, e.value)).toList()
    ..sort((a, b) {
      final byCount = b.count.compareTo(a.count);
      return byCount != 0 ? byCount : a.genre.compareTo(b.genre);
    });

  final monthKeys = monthCounts.keys.toList()..sort();
  final completionTrend = monthKeys.map((key) {
    final year = int.parse(key.substring(0, 4));
    final month = int.parse(key.substring(5, 7));
    return MonthStat(key, '${_monthLabels[month - 1]} $year', monthCounts[key]!);
  }).toList();

  return LibraryStats(
    tracked: items.length,
    favorites: favorites,
    byStatus: byStatus,
    episodesWatched: episodesWatched,
    ratingCount: ratingCount,
    averageRating: ratingCount > 0 ? ratingSum / ratingCount : null,
    ratingDistribution: ratingDistribution,
    genreBreakdown: genreBreakdown,
    completionTrend: completionTrend,
    rewatches: rewatches,
  );
}
