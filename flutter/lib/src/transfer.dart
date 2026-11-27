// Versioned JSON export/import. The schema is the same `anitracker` schema v1
// the web app reads and writes (identical keys and semantics — not
// byte-identical formatting), so a backup written here imports there and vice
// versa. Parsing is lenient: invalid records are dropped and counted, unknown
// fields are ignored, and duplicate ids collapse last-wins.

import 'dart:convert';

import 'library_logic.dart';
import 'models.dart';

enum DuplicateStrategy { skip, replace }

class ImportData {
  const ImportData({
    required this.items,
    required this.theme,
    required this.libraryView,
    required this.invalidEntries,
    required this.invalidAnime,
    required this.warnings,
  });

  final List<LibraryItem> items;
  final ThemePreference? theme;
  final LibraryView? libraryView;
  final int invalidEntries;
  final int invalidAnime;
  final List<String> warnings;
}

sealed class ImportParseResult {
  const ImportParseResult();
}

class ImportOk extends ImportParseResult {
  const ImportOk(this.data);
  final ImportData data;
}

class ImportErr extends ImportParseResult {
  const ImportErr(this.message);
  final String message;
}

class ImportSummary {
  const ImportSummary({
    required this.added,
    required this.duplicates,
    required this.toSkip,
    required this.toReplace,
    required this.invalidRecords,
  });

  final int added;
  final int duplicates;
  final int toSkip;
  final int toReplace;
  final int invalidRecords;
}

String buildExport(List<LibraryItem> items, ThemePreference theme, LibraryView view) {
  final animeById = <String, dynamic>{};
  final entriesByAnimeId = <String, dynamic>{};
  for (final item in items) {
    animeById[item.meta.id] = _animeToJson(item.meta);
    entriesByAnimeId[item.id] = _entryToJson(item.entry, item.meta.id);
  }
  final root = <String, dynamic>{
    'app': kExportApp,
    'schemaVersion': kSchemaVersion,
    'exportedAt': nowIso(),
    'animeById': animeById,
    'entriesByAnimeId': entriesByAnimeId,
    'preferences': {'theme': theme.wire, 'libraryView': view.wire},
  };
  return const JsonEncoder.withIndent('  ').convert(root);
}

ImportParseResult parseImportText(String text) {
  if (text.length > 25 * 1024 * 1024) {
    return const ImportErr(
        'That file is larger than 25 MB — it does not look like an Anime Tracker backup.');
  }
  final dynamic decoded;
  try {
    decoded = jsonDecode(text);
  } catch (_) {
    return const ImportErr('The file is not valid JSON. Nothing was imported.');
  }
  if (decoded is! Map) {
    return const ImportErr('The file does not contain an Anime Tracker backup object.');
  }
  final root = decoded.cast<String, dynamic>();

  final app = root['app'];
  if (app != null && app != kExportApp) {
    return ImportErr('This backup is for "$app", not Anime Tracker.');
  }
  final version = root['schemaVersion'];
  if (version is num && version > kSchemaVersion) {
    return ImportErr(
        'This backup uses schema v${version.toInt()}, newer than this app supports (v$kSchemaVersion). Update the app and try again.');
  }
  if (!root.containsKey('entriesByAnimeId') && !root.containsKey('animeById')) {
    return const ImportErr('The file has no library data (missing entriesByAnimeId).');
  }

  final warnings = <String>[];

  // ---- catalog metadata ----
  final animeById = <String, AnimeMeta>{};
  var invalidAnime = 0;
  final rawAnime = root['animeById'];
  if (rawAnime is Map) {
    for (final entry in rawAnime.entries) {
      final key = entry.key.toString();
      final meta = _asMap(entry.value) != null ? _parseAnime(_asMap(entry.value)!, key) : null;
      if (meta == null) {
        invalidAnime += 1;
      } else {
        animeById[meta.id] = meta;
      }
    }
  }

  // ---- entries (keyed by anime id; id may also live inside the entry) ----
  final parsedById = <String, LibraryEntry>{};
  var invalidEntries = 0;
  final rawEntries = root['entriesByAnimeId'];
  if (rawEntries is Map) {
    for (final entry in rawEntries.entries) {
      final key = entry.key.toString();
      final obj = _asMap(entry.value);
      final animeId = _optString(obj, 'animeId') ?? (key.isNotEmpty ? key : null);
      final parsed = obj != null ? _parseEntry(obj) : null;
      if (animeId == null || parsed == null) {
        invalidEntries += 1;
        continue;
      }
      if (!animeById.containsKey(animeId)) {
        // An entry with no catalog metadata cannot be displayed honestly.
        invalidEntries += 1;
        continue;
      }
      parsedById[animeId] = parsed; // last key wins — deterministic
    }
  }

  if (parsedById.isEmpty && invalidEntries > 0) {
    return const ImportErr('Every library entry in the file was invalid. Nothing was imported.');
  }
  if (parsedById.isEmpty && invalidAnime > 0) {
    return const ImportErr('Every catalog record in the file was invalid. Nothing was imported.');
  }

  if (invalidAnime > 0) warnings.add('Dropped $invalidAnime invalid catalog record(s).');
  if (invalidEntries > 0) {
    warnings.add('Dropped $invalidEntries invalid entr${invalidEntries == 1 ? 'y' : 'ies'}.');
  }

  // ---- preferences ----
  ThemePreference? theme;
  LibraryView? view;
  final prefs = _asMap(root['preferences']);
  if (prefs != null) {
    switch (_optString(prefs, 'theme')) {
      case 'light':
        theme = ThemePreference.light;
      case 'dark':
        theme = ThemePreference.dark;
      case 'system':
        theme = ThemePreference.system;
    }
    switch (_optString(prefs, 'libraryView')) {
      case 'grid':
        view = LibraryView.grid;
      case 'list':
        view = LibraryView.list;
    }
  }

  final items = parsedById.entries
      .map((e) => LibraryItem(meta: animeById[e.key]!, entry: e.value))
      .toList(growable: false);
  return ImportOk(ImportData(
    items: items,
    theme: theme,
    libraryView: view,
    invalidEntries: invalidEntries,
    invalidAnime: invalidAnime,
    warnings: warnings,
  ));
}

ImportSummary summarizeImport({
  required Set<String> currentIds,
  required ImportData data,
  required DuplicateStrategy strategy,
}) {
  final duplicates = data.items.where((i) => currentIds.contains(i.meta.id)).length;
  final added = data.items.length - duplicates;
  return ImportSummary(
    added: added,
    duplicates: duplicates,
    toSkip: strategy == DuplicateStrategy.skip ? duplicates : 0,
    toReplace: strategy == DuplicateStrategy.replace ? duplicates : 0,
    invalidRecords: data.invalidEntries + data.invalidAnime,
  );
}

/* ---------------- internal helpers ---------------- */

Map<String, dynamic>? _asMap(dynamic value) =>
    value is Map ? value.cast<String, dynamic>() : null;

String? _optString(Map<String, dynamic>? obj, String key) {
  if (obj == null) return null;
  final v = obj[key];
  if (v is! String) return null;
  final t = v.trim();
  return t.isEmpty ? null : t;
}

List<String> _optList(Map<String, dynamic>? obj, String key) {
  if (obj == null) return const [];
  final v = obj[key];
  if (v is! List) return const [];
  final out = <String>[];
  for (final item in v) {
    if (item is String && item.trim().isNotEmpty) {
      out.add(item.trim().length > 120 ? item.trim().substring(0, 120) : item.trim());
    }
    if (out.length >= 30) break;
  }
  return out;
}

int? _optInt(Map<String, dynamic>? obj, String key) {
  if (obj == null) return null;
  final v = obj[key];
  final num? n = switch (v) {
    int x => x,
    double x => x,
    String s => num.tryParse(s),
    _ => null,
  };
  if (n == null || n.isNaN || n.isInfinite) return null;
  return n.truncate();
}

double? _optDoubleIn(Map<String, dynamic>? obj, String key, double min, double max) {
  if (obj == null) return null;
  final v = obj[key];
  final num? n = switch (v) {
    int x => x,
    double x => x,
    String s => num.tryParse(s),
    _ => null,
  };
  if (n == null || n.isNaN || n < min || n > max) return null;
  return n.toDouble();
}

AnimeMeta? _parseAnime(Map<String, dynamic> obj, String key) {
  final id = _optString(obj, 'id') ?? (key.isNotEmpty ? key : null);
  final title = _optString(obj, 'title');
  if (id == null || title == null) return null;
  final source = switch (_optString(obj, 'source')) {
    'jikan' => 'jikan',
    'manual' => 'manual',
    _ => id.startsWith('local:') ? 'manual' : 'jikan',
  };
  final year = _optInt(obj, 'startYear');
  final total = _optInt(obj, 'totalEpisodes');
  return AnimeMeta(
    id: id,
    source: source,
    malId: _optInt(obj, 'malId') ?? int.tryParse(_optString(obj, 'sourceId') ?? ''),
    title: title.length > 300 ? title.substring(0, 300) : title,
    englishTitle: _optString(obj, 'englishTitle'),
    nativeTitle: _optString(obj, 'nativeTitle'),
    synonyms: _optList(obj, 'synonyms'),
    imageUrl: _optString(obj, 'imageUrl'),
    synopsis: () {
      final syn = _optString(obj, 'synopsis');
      if (syn == null) return null;
      return syn.length > 4000 ? syn.substring(0, 4000) : syn;
    }(),
    format: _optString(obj, 'format'),
    airingStatus: _optString(obj, 'airingStatus'),
    totalEpisodes: (total != null && total > 0) ? total : null,
    score: _optDoubleIn(obj, 'score', 0, 10),
    genres: _optList(obj, 'genres'),
    studios: _optList(obj, 'studios'),
    startYear: (year != null && year >= 1900 && year <= 2200) ? year : null,
    season: _optString(obj, 'season'),
    broadcastDay: _optString(obj, 'broadcastDay'),
    broadcastTime: _optString(obj, 'broadcastTime'),
    broadcastTimezone: _optString(obj, 'broadcastTimezone'),
    sourceUrl: _optString(obj, 'sourceUrl'),
    lastFetchedAt: _optString(obj, 'lastFetchedAt'),
  );
}

LibraryEntry? _parseEntry(Map<String, dynamic> obj) {
  final status = TrackingStatusWire.fromWire(_optString(obj, 'status'));
  if (status == null) return null;
  final now = nowIso();
  final createdAt = _optString(obj, 'createdAt') ?? now;
  final updatedAt = _optString(obj, 'updatedAt') ?? createdAt;
  final rating = _optDoubleIn(obj, 'userRating', 1, 10);
  final rewatch = _optInt(obj, 'rewatchCount');
  return LibraryEntry(
    status: status,
    episodesWatched: normalizeProgress(_optInt(obj, 'episodesWatched') ?? 0),
    userRating: normalizeRating(rating),
    isFavorite: obj['isFavorite'] == true,
    tags: normalizeTags(_optList(obj, 'tags')),
    notes: normalizeNotes(_optString(obj, 'notes')),
    startedOn: normalizeDateString(_optString(obj, 'startedOn')),
    completedOn: normalizeDateString(_optString(obj, 'completedOn')),
    rewatchCount: (rewatch ?? 0).clamp(0, 9999),
    createdAt: createdAt,
    updatedAt: updatedAt,
  );
}

Map<String, dynamic> _entryToJson(LibraryEntry entry, String animeId) {
  final obj = <String, dynamic>{
    'animeId': animeId,
    'status': entry.status.wire,
    'episodesWatched': entry.episodesWatched,
    'isFavorite': entry.isFavorite,
    'tags': entry.tags,
    'notes': entry.notes,
    'rewatchCount': entry.rewatchCount,
    'createdAt': entry.createdAt,
    'updatedAt': entry.updatedAt,
  };
  if (entry.userRating != null) obj['userRating'] = entry.userRating;
  if (entry.startedOn != null) obj['startedOn'] = entry.startedOn;
  if (entry.completedOn != null) obj['completedOn'] = entry.completedOn;
  return obj;
}

Map<String, dynamic> _animeToJson(AnimeMeta meta) {
  final obj = <String, dynamic>{
    'id': meta.id,
    'source': meta.source,
    'title': meta.title,
  };
  if (meta.malId != null) {
    obj['malId'] = meta.malId;
    obj['sourceId'] = meta.malId.toString();
  }
  if (meta.englishTitle != null) obj['englishTitle'] = meta.englishTitle;
  if (meta.nativeTitle != null) obj['nativeTitle'] = meta.nativeTitle;
  if (meta.synonyms.isNotEmpty) obj['synonyms'] = meta.synonyms;
  if (meta.imageUrl != null) obj['imageUrl'] = meta.imageUrl;
  if (meta.synopsis != null) obj['synopsis'] = meta.synopsis;
  if (meta.format != null) obj['format'] = meta.format;
  if (meta.airingStatus != null) obj['airingStatus'] = meta.airingStatus;
  if (meta.totalEpisodes != null) obj['totalEpisodes'] = meta.totalEpisodes;
  if (meta.score != null) obj['score'] = meta.score;
  if (meta.genres.isNotEmpty) obj['genres'] = meta.genres;
  if (meta.studios.isNotEmpty) obj['studios'] = meta.studios;
  if (meta.startYear != null) obj['startYear'] = meta.startYear;
  if (meta.season != null) obj['season'] = meta.season;
  if (meta.broadcastDay != null) obj['broadcastDay'] = meta.broadcastDay;
  if (meta.broadcastTime != null) obj['broadcastTime'] = meta.broadcastTime;
  if (meta.broadcastTimezone != null) obj['broadcastTimezone'] = meta.broadcastTimezone;
  if (meta.sourceUrl != null) obj['sourceUrl'] = meta.sourceUrl;
  if (meta.lastFetchedAt != null) obj['lastFetchedAt'] = meta.lastFetchedAt;
  return obj;
}
