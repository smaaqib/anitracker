// Pure domain models — no Flutter imports, deliberately, so the domain layer
// is testable on the Dart VM. Mirrors the web app's TypeScript types and the
// (removed) Kotlin port.
//
// User-owned tracking data (LibraryEntry) is kept strictly separate from
// provider-owned catalog metadata (AnimeMeta).

enum TrackingStatus { planned, watching, completed, onHold, dropped }

extension TrackingStatusWire on TrackingStatus {
  String get wire => switch (this) {
        TrackingStatus.planned => 'planned',
        TrackingStatus.watching => 'watching',
        TrackingStatus.completed => 'completed',
        TrackingStatus.onHold => 'on_hold',
        TrackingStatus.dropped => 'dropped',
      };

  static TrackingStatus? fromWire(String? value) => switch (value) {
        'planned' => TrackingStatus.planned,
        'watching' => TrackingStatus.watching,
        'completed' => TrackingStatus.completed,
        'on_hold' => TrackingStatus.onHold,
        'dropped' => TrackingStatus.dropped,
        _ => null,
      };
}

String statusLabel(TrackingStatus status) => switch (status) {
      TrackingStatus.planned => 'Plan to Watch',
      TrackingStatus.watching => 'Watching',
      TrackingStatus.completed => 'Completed',
      TrackingStatus.onHold => 'On Hold',
      TrackingStatus.dropped => 'Dropped',
    };

/// Display/filter order — mirrors the web app.
const List<TrackingStatus> statusOrder = [
  TrackingStatus.watching,
  TrackingStatus.planned,
  TrackingStatus.completed,
  TrackingStatus.onHold,
  TrackingStatus.dropped,
];

enum ThemePreference { system, light, dark }

extension ThemePreferenceWire on ThemePreference {
  String get wire => switch (this) {
        ThemePreference.system => 'system',
        ThemePreference.light => 'light',
        ThemePreference.dark => 'dark',
      };

  static ThemePreference fromWire(String? value) => switch (value) {
        'light' => ThemePreference.light,
        'dark' => ThemePreference.dark,
        _ => ThemePreference.system,
      };
}

enum LibraryView { grid, list }

extension LibraryViewWire on LibraryView {
  String get wire => switch (this) {
        LibraryView.grid => 'grid',
        LibraryView.list => 'list',
      };

  static LibraryView fromWire(String? value) =>
      value == 'list' ? LibraryView.list : LibraryView.grid;
}

const int kSchemaVersion = 1;
const String kExportApp = 'anitracker';

/// Stable id: `jikan:<mal_id>` for catalog entries, `local:<uuid>` for manual.
class AnimeMeta {
  const AnimeMeta({
    required this.id,
    required this.source, // 'jikan' | 'manual'
    required this.malId,
    required this.title,
    this.englishTitle,
    this.nativeTitle,
    this.synonyms = const [],
    this.imageUrl,
    this.synopsis,
    this.format,
    this.airingStatus, // normalized: 'Currently Airing' | 'Finished Airing' | 'Not Yet Aired' (or raw)
    this.totalEpisodes,
    this.score,
    this.genres = const [],
    this.studios = const [],
    this.startYear,
    this.season,
    // Provider-supplied general weekly slot — NOT a confirmed next-episode date.
    this.broadcastDay,
    this.broadcastTime,
    this.broadcastTimezone,
    this.sourceUrl,
    this.lastFetchedAt,
  });

  final String id;
  final String source;
  final int? malId;
  final String title;
  final String? englishTitle;
  final String? nativeTitle;
  final List<String> synonyms;
  final String? imageUrl;
  final String? synopsis;
  final String? format;
  final String? airingStatus;
  final int? totalEpisodes;
  final double? score;
  final List<String> genres;
  final List<String> studios;
  final int? startYear;
  final String? season;
  final String? broadcastDay;
  final String? broadcastTime;
  final String? broadcastTimezone;
  final String? sourceUrl;
  final String? lastFetchedAt;

  AnimeMeta copyWith({List<String>? synonyms, List<String>? genres, List<String>? studios}) =>
      AnimeMeta(
        id: id,
        source: source,
        malId: malId,
        title: title,
        englishTitle: englishTitle,
        nativeTitle: nativeTitle,
        synonyms: synonyms ?? this.synonyms,
        imageUrl: imageUrl,
        synopsis: synopsis,
        format: format,
        airingStatus: airingStatus,
        totalEpisodes: totalEpisodes,
        score: score,
        genres: genres ?? this.genres,
        studios: studios ?? this.studios,
        startYear: startYear,
        season: season,
        broadcastDay: broadcastDay,
        broadcastTime: broadcastTime,
        broadcastTimezone: broadcastTimezone,
        sourceUrl: sourceUrl,
        lastFetchedAt: lastFetchedAt,
      );
}

class LibraryEntry {
  const LibraryEntry({
    required this.status,
    required this.episodesWatched,
    required this.userRating,
    required this.isFavorite,
    required this.tags,
    required this.notes,
    required this.startedOn,
    required this.completedOn,
    required this.rewatchCount,
    required this.createdAt,
    required this.updatedAt,
  });

  final TrackingStatus status;
  final int episodesWatched;
  final int? userRating; // 1..10 or null
  final bool isFavorite;
  final List<String> tags;
  final String notes;
  final String? startedOn; // YYYY-MM-DD, local calendar
  final String? completedOn; // YYYY-MM-DD, local calendar
  final int rewatchCount;
  final String createdAt; // ISO-8601
  final String updatedAt; // ISO-8601

  LibraryEntry copyWith({
    TrackingStatus? status,
    int? episodesWatched,
    int? userRating,
    bool? isFavorite,
    List<String>? tags,
    String? notes,
    String? startedOn,
    String? completedOn,
    int? rewatchCount,
    String? createdAt,
    String? updatedAt,
    bool clearRating = false,
    bool clearStartedOn = false,
    bool clearCompletedOn = false,
  }) =>
      LibraryEntry(
        status: status ?? this.status,
        episodesWatched: episodesWatched ?? this.episodesWatched,
        userRating: clearRating ? null : (userRating ?? this.userRating),
        isFavorite: isFavorite ?? this.isFavorite,
        tags: tags ?? this.tags,
        notes: notes ?? this.notes,
        startedOn: clearStartedOn ? null : (startedOn ?? this.startedOn),
        completedOn: clearCompletedOn ? null : (completedOn ?? this.completedOn),
        rewatchCount: rewatchCount ?? this.rewatchCount,
        createdAt: createdAt ?? this.createdAt,
        updatedAt: updatedAt ?? this.updatedAt,
      );
}

class LibraryItem {
  const LibraryItem({required this.meta, required this.entry});

  final AnimeMeta meta;
  final LibraryEntry entry;

  String get id => meta.id;

  LibraryItem copyWith({AnimeMeta? meta, LibraryEntry? entry}) =>
      LibraryItem(meta: meta ?? this.meta, entry: entry ?? this.entry);
}
