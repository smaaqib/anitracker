// Unit tests for the pure domain layer (no Flutter bindings needed).
// Run with: flutter test

import 'package:flutter_test/flutter_test.dart';

import 'package:anime_tracker/src/csv_export.dart';
import 'package:anime_tracker/src/library_logic.dart';
import 'package:anime_tracker/src/models.dart';
import 'package:anime_tracker/src/transfer.dart';

LibraryEntry _entry({
  TrackingStatus status = TrackingStatus.planned,
  int episodes = 0,
  int? rating,
  bool favorite = false,
  List<String> tags = const [],
  String notes = '',
  String? startedOn,
  String? completedOn,
  int rewatches = 0,
}) =>
    LibraryEntry(
      status: status,
      episodesWatched: episodes,
      userRating: rating,
      isFavorite: favorite,
      tags: tags,
      notes: notes,
      startedOn: startedOn,
      completedOn: completedOn,
      rewatchCount: rewatches,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    );

AnimeMeta _meta({String id = 'jikan:1', String title = 'Show', int? total}) =>
    AnimeMeta(id: id, source: 'jikan', malId: 1, title: title, totalEpisodes: total);

LibraryItem _item({
  String id = 'jikan:1',
  String title = 'Show',
  TrackingStatus status = TrackingStatus.planned,
  int episodes = 0,
  int? rating,
  bool favorite = false,
  List<String> genres = const [],
  int? total,
  String? completedOn,
}) =>
    LibraryItem(
      meta: AnimeMeta(
        id: id,
        source: 'jikan',
        malId: 1,
        title: title,
        genres: genres,
        totalEpisodes: total,
      ),
      entry: _entry(
        status: status,
        episodes: episodes,
        rating: rating,
        favorite: favorite,
        completedOn: completedOn,
      ),
    );

void main() {
  group('createEntry', () {
    test('starts at zero progress with defaults', () {
      final e = createEntry(TrackingStatus.planned, now: DateTime.utc(2026, 1, 5));
      expect(e.episodesWatched, 0);
      expect(e.isFavorite, isFalse);
      expect(e.rewatchCount, 0);
      expect(e.userRating, isNull);
    });

    test('WATCHING stamps startedOn', () {
      final e = createEntry(TrackingStatus.watching, now: DateTime.utc(2026, 1, 5));
      expect(e.startedOn, isNotNull);
      expect(e.completedOn, isNull);
    });

    test('COMPLETED stamps completedOn', () {
      final e = createEntry(TrackingStatus.completed, now: DateTime.utc(2026, 1, 5));
      expect(e.completedOn, isNotNull);
      expect(e.startedOn, isNull);
    });
  });

  group('applyStatus', () {
    test('first transition to WATCHING sets startedOn once', () {
      var e = _entry();
      e = applyStatus(e, TrackingStatus.watching, today: '2026-02-01', now: '2026-02-01T00:00:00Z');
      expect(e.startedOn, '2026-02-01');
      e = applyStatus(e, TrackingStatus.onHold, today: '2026-02-05', now: '2026-02-05T00:00:00Z');
      e = applyStatus(e, TrackingStatus.watching, today: '2026-03-01', now: '2026-03-01T00:00:00Z');
      expect(e.startedOn, '2026-02-01');
    });

    test('transition to COMPLETED sets completedOn once', () {
      var e = _entry(status: TrackingStatus.watching);
      e = applyStatus(e, TrackingStatus.completed, today: '2026-02-10', now: '2026-02-10T00:00:00Z');
      expect(e.completedOn, '2026-02-10');
      e = applyStatus(e, TrackingStatus.watching, today: '2026-02-11', now: '2026-02-11T00:00:00Z');
      e = applyStatus(e, TrackingStatus.completed, today: '2026-04-01', now: '2026-04-01T00:00:00Z');
      expect(e.completedOn, '2026-02-10');
    });

    test('status changes never erase user data', () {
      var e = _entry(
        status: TrackingStatus.watching,
        episodes: 7,
        rating: 9,
        favorite: true,
        notes: 'love it',
        tags: const ['fight', 'classic'],
        rewatches: 1,
      );
      e = applyStatus(e, TrackingStatus.dropped, today: '2026-02-01', now: '2026-02-01T00:00:00Z');
      expect(e.episodesWatched, 7);
      expect(e.userRating, 9);
      expect(e.isFavorite, isTrue);
      expect(e.notes, 'love it');
      expect(e.tags, ['fight', 'classic']);
      expect(e.rewatchCount, 1);
    });
  });

  group('applyCompletionProgress', () {
    test('raises progress to known catalog total', () {
      final (raised, raisedTo) = applyCompletionProgress(_entry(episodes: 3), 12);
      expect(raised.episodesWatched, 12);
      expect(raisedTo, 12);
    });

    test('never lowers progress', () {
      final (kept, raisedTo) = applyCompletionProgress(_entry(episodes: 13), 12);
      expect(kept.episodesWatched, 13);
      expect(raisedTo, isNull);
    });

    test('unknown total leaves progress untouched', () {
      final (unchanged, raisedTo) = applyCompletionProgress(_entry(episodes: 3), null);
      expect(unchanged.episodesWatched, 3);
      expect(raisedTo, isNull);
    });
  });

  group('normalizers', () {
    test('normalizeProgress clamps garbage', () {
      expect(normalizeProgress(null), 0);
      expect(normalizeProgress(-5), 0);
      expect(normalizeProgress(double.nan), 0);
      expect(normalizeProgress(double.infinity), 0);
      expect(normalizeProgress(7.9), 7);
    });

    test('normalizeRating enforces 1..10', () {
      expect(normalizeRating(null), isNull);
      expect(normalizeRating(0), isNull);
      expect(normalizeRating(11), isNull);
      expect(normalizeRating(1), 1);
      expect(normalizeRating(10), 10);
      expect(normalizeRating(7.6), 8);
    });

    test('normalizeTags lowercases, trims, dedupes, caps at 24', () {
      expect(normalizeTags(['  One ', 'TWO', 'one', '']), ['one', 'two']);
      expect(normalizeTags(null), isEmpty);
      expect(normalizeTags(List.generate(40, (i) => 'tag$i')).length, 24);
    });

    test('normalizeDateString keeps only real ISO calendar dates', () {
      expect(normalizeDateString('2026-02-28'), '2026-02-28');
      expect(normalizeDateString('2026-13-99'), isNull);
      expect(normalizeDateString('not a date'), isNull);
      expect(normalizeDateString(''), isNull);
    });
  });

  group('computeStats', () {
    test('counts statuses, episodes, favorites, ratings, genres, completions', () {
      final items = [
        _item(id: 'a', status: TrackingStatus.watching, episodes: 4, rating: 8, favorite: true, genres: ['Action']),
        _item(id: 'b', status: TrackingStatus.watching, episodes: 2, rating: 9, genres: ['Action', 'Drama']),
        _item(id: 'c', status: TrackingStatus.completed, episodes: 12, completedOn: '2026-01-20'),
      ];
      final stats = computeStats(items);
      expect(stats.tracked, 3);
      expect(stats.byStatus[TrackingStatus.watching], 2);
      expect(stats.byStatus[TrackingStatus.completed], 1);
      expect(stats.episodesWatched, 18);
      expect(stats.favorites, 1);
      expect(stats.ratingCount, 2);
      expect(stats.averageRating, closeTo(8.5, 1e-9));
      expect(stats.genreBreakdown.firstWhere((g) => g.genre == 'Action').count, 2);
      expect(stats.completionTrend.firstWhere((m) => m.key == '2026-01').count, 1);
    });
  });

  group('transfer round trip', () {
    test('export → parse preserves entries and preferences', () {
      final items = [
        LibraryItem(
          meta: _meta(id: 'jikan:42', title: 'Frieren', total: 28),
          entry: _entry(
            status: TrackingStatus.watching,
            episodes: 10,
            rating: 9,
            favorite: true,
            tags: const ['fantasy'],
            notes: 'Great pacing',
          ),
        ),
      ];
      final json = buildExport(items, ThemePreference.dark, LibraryView.list);
      final parsed = parseImportText(json);
      expect(parsed, isA<ImportOk>());
      final data = (parsed as ImportOk).data;
      expect(data.items, hasLength(1));
      expect(data.items.single.id, 'jikan:42');
      expect(data.items.single.entry.episodesWatched, 10);
      expect(data.items.single.entry.userRating, 9);
      expect(data.theme, ThemePreference.dark);
      expect(data.libraryView, LibraryView.list);
    });

    test('parse rejects non-JSON and foreign apps', () {
      expect(parseImportText('not json'), isA<ImportErr>());
      expect(parseImportText('{"app":"other","entriesByAnimeId":{}}'), isA<ImportErr>());
    });

    test('entries without catalog records are dropped and counted', () {
      const text = '''
{
  "app": "anitracker",
  "schemaVersion": 1,
  "entriesByAnimeId": {
    "jikan:1": {"animeId": "jikan:1", "status": "watching", "episodesWatched": 3}
  }
}
''';
      final parsed = parseImportText(text);
      expect(parsed, isA<ImportErr>()); // every entry invalid → hard error, nothing imported
    });
  });

  group('CSV export', () {
    test('escapes commas, quotes and newlines; has BOM', () {
      final items = [
        LibraryItem(
          meta: const AnimeMeta(id: 'jikan:1', source: 'jikan', malId: 1, title: 'A, B "The"'),
          entry: _entry(status: TrackingStatus.watching, notes: 'line1\nline2'),
        ),
      ];
      final csv = libraryToCsv(items);
      expect(csv.codeUnitAt(0), 0xFEFF); // BOM
      expect(csv, contains('"A, B ""The"""'));
      expect(csv, contains('line1 line2'));
    });
  });
}
