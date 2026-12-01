// Central app state. Provider ChangeNotifier; every mutation persists the
// whole (small) library document, mirroring the web app's localStorage repo.

import 'dart:async';
import 'dart:math';

import 'package:flutter/foundation.dart';

import 'csv_export.dart';
import 'jikan.dart';
import 'library_logic.dart';
import 'models.dart';
import 'storage.dart';
import 'transfer.dart';

class LibraryModel extends ChangeNotifier {
  LibraryModel({JikanClient? jikan}) : _jikan = jikan ?? JikanClient();

  final JikanClient _jikan;
  final LibraryStore _store = LibraryStore();

  List<LibraryItem> _items = const [];
  ThemePreference _theme = ThemePreference.system;
  LibraryView _libraryView = LibraryView.grid;
  bool _loaded = false;
  bool _persistenceFailed = false;

  List<LibraryItem> get items => _items;
  ThemePreference get theme => _theme;
  LibraryView get libraryView => _libraryView;
  bool get loaded => _loaded;

  final StreamController<String> _messages = StreamController<String>.broadcast();
  Stream<String> get messages => _messages.stream;

  void notifyMessage(String message) => _messages.add(message);

  Future<void> init() async {
    final persisted = await _store.load();
    _items = persisted.items;
    _theme = persisted.theme;
    _libraryView = persisted.libraryView;
    _loaded = true;
    notifyListeners();
    if (persisted.recovered) {
      _messages.add(
        persisted.recoveredSuffix == 'future'
            ? 'Saved data used a newer schema — it was set aside, not deleted.'
            : 'Saved data was unreadable — it was set aside, and the library starts empty.',
      );
    }
  }

  /* ---------------- catalog passthroughs ---------------- */

  Future<List<AnimeMeta>> searchCatalog(String query) => _jikan.search(query);
  Future<AnimeMeta> fetchDetail(int malId, {bool forceRefresh = false}) =>
      _jikan.detail(malId, forceRefresh: forceRefresh);
  Future<List<AnimeMeta>> fetchRecommendations(int malId) => _jikan.recommendations(malId);

  /* ---------------- helpers ---------------- */

  LibraryItem? itemById(String id) {
    for (final item in _items) {
      if (item.meta.id == id) return item;
    }
    return null;
  }

  // Saves are chained so a write always serializes the newest in-memory state
  // (items lists are replaced, never mutated in place). Without this, an
  // older in-flight write could land after a newer one and clobber it.
  Future<void> _persistChain = Future<void>.value();

  Future<void> _persist() {
    final next = _persistChain.then((_) => _doPersist());
    _persistChain = next;
    return next;
  }

  Future<void> _doPersist() async {
    try {
      await _store.save(_items, _theme, _libraryView);
      _persistenceFailed = false;
    } catch (_) {
      if (!_persistenceFailed) {
        _persistenceFailed = true;
        _messages.add('Could not save changes — device storage may be full or unavailable.');
      }
    }
    notifyListeners();
  }

  String _newLocalId() {
    final random = Random.secure();
    final bytes = List<int>.generate(16, (_) => random.nextInt(256));
    final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
    return 'local:$hex';
  }

  /* ---------------- mutations (all preserve user data unless noted) ---------------- */

  /// Add (or refresh metadata for) a catalog/manual anime. User data is untouched.
  Future<bool> addAnime(AnimeMeta meta, TrackingStatus status) async {
    final index = _items.indexWhere((i) => i.meta.id == meta.id);
    if (index >= 0) {
      // Refresh provider metadata only — user tracking data stays untouched.
      _items = [
        for (final item in _items)
          if (item.meta.id == meta.id) item.copyWith(meta: meta) else item,
      ];
      await _persist();
      _messages.add('“${meta.title}” is already in your library.');
      return false;
    }
    final item = LibraryItem(meta: meta, entry: createEntry(status));
    _items = [item, ..._items];
    await _persist();
    _messages.add('Added “${meta.title}” as ${statusLabel(status)}.');
    return true;
  }

  /// Manual add: builds a local-only anime and adds it. Returns the new id.
  Future<String> addManual(String title, TrackingStatus status) async {
    final meta = AnimeMeta(id: _newLocalId(), source: 'manual', malId: null, title: title.trim());
    await addAnime(meta, status);
    return meta.id;
  }

  Future<void> refreshMeta(AnimeMeta meta) async {
    _items = [
      for (final item in _items)
        if (item.meta.id == meta.id) item.copyWith(meta: meta) else item,
    ];
    await _persist();
  }

  Future<LibraryEntry?> _mutateEntry(String id, LibraryEntry Function(LibraryEntry) transform) async {
    LibraryEntry? updated;
    _items = [
      for (final item in _items)
        if (item.meta.id == id)
          item.copyWith(entry: updated = transform(item.entry).copyWith(updatedAt: nowIso()))
        else
          item,
    ];
    if (updated == null) return null;
    await _persist();
    return updated;
  }

  Future<void> setStatus(String id, TrackingStatus status) async {
    final current = itemById(id);
    if (current == null) return;
    var next = applyStatus(current.entry, status);
    String? message;
    if (status == TrackingStatus.completed) {
      final (raised, raisedTo) = applyCompletionProgress(next, current.meta.totalEpisodes);
      next = raised;
      if (raisedTo != null) {
        message = 'Completed — progress set to $raisedTo (full series).';
      }
    }
    if (message == null && status != current.entry.status) {
      message = 'Status set to ${statusLabel(status)}.';
    }
    _items = [
      for (final item in _items)
        if (item.meta.id == id) item.copyWith(entry: next) else item,
    ];
    await _persist();
    if (message != null) _messages.add(message);
  }

  Future<void> setProgress(String id, int episodes) async =>
      _mutateEntry(id, (e) => e.copyWith(episodesWatched: normalizeProgress(episodes)));

  Future<void> stepProgress(String id, int delta) async {
    final current = itemById(id);
    if (current == null) return;
    await setProgress(id, current.entry.episodesWatched + delta);
  }

  Future<void> toggleFavorite(String id) async =>
      _mutateEntry(id, (e) => e.copyWith(isFavorite: !e.isFavorite));

  Future<void> setRating(String id, int? rating) async =>
      _mutateEntry(
        id,
        (e) => rating == null
            ? e.copyWith(clearRating: true)
            : e.copyWith(userRating: normalizeRating(rating)),
      );

  Future<void> setNotes(String id, String notes) async =>
      _mutateEntry(id, (e) => e.copyWith(notes: normalizeNotes(notes)));

  Future<void> setTags(String id, String raw) {
    final tags = normalizeTags(raw.split(','));
    return _mutateEntry(id, (e) => e.copyWith(tags: tags));
  }

  Future<void> setStartedOn(String id, String? date) async =>
      _mutateEntry(
        id,
        (e) => date == null || date.isEmpty
            ? e.copyWith(clearStartedOn: true)
            : e.copyWith(startedOn: normalizeDateString(date)),
      );

  Future<void> setCompletedOn(String id, String? date) async =>
      _mutateEntry(
        id,
        (e) => date == null || date.isEmpty
            ? e.copyWith(clearCompletedOn: true)
            : e.copyWith(completedOn: normalizeDateString(date)),
      );

  Future<void> setRewatchCount(String id, int count) async =>
      _mutateEntry(
        id,
        (e) => e.copyWith(rewatchCount: normalizeProgress(count).clamp(0, 9999)),
      );

  Future<void> remove(String id) async {
    _items = _items.where((item) => item.meta.id != id).toList(growable: false);
    await _persist();
    _messages.add('Removed from your library.');
  }

  Future<void> clearAll() async {
    _items = const [];
    _theme = ThemePreference.system;
    _libraryView = LibraryView.grid;
    await _persist();
    _messages.add('Library cleared.');
  }

  void setTheme(ThemePreference theme) {
    _theme = theme;
    _persist();
  }

  void setLibraryView(LibraryView view) {
    _libraryView = view;
    _persist();
  }

  /* ---------------- import / export ---------------- */

  String buildExportJson() => buildExport(_items, _theme, _libraryView);

  String buildExportCsv() => libraryToCsv(_items);

  Set<String> currentIds() => _items.map((i) => i.meta.id).toSet();

  /// Merge a validated import. New ids are added; duplicates are skipped or
  /// replaced per [strategy]. Returns a human-readable summary line.
  Future<String> applyImport(ImportData data, DuplicateStrategy strategy) async {
    final byId = {for (final item in _items) item.meta.id: item};
    var added = 0;
    var replaced = 0;
    var skipped = 0;
    final next = <String, LibraryItem>{...byId};
    for (final item in data.items) {
      if (byId.containsKey(item.meta.id)) {
        if (strategy == DuplicateStrategy.replace) {
          next[item.meta.id] = item;
          replaced += 1;
        } else {
          skipped += 1;
        }
      } else {
        next[item.meta.id] = item;
        added += 1;
      }
    }
    _items = next.values.toList(growable: false);
    if (data.theme != null) _theme = data.theme!;
    if (data.libraryView != null) _libraryView = data.libraryView!;
    await _persist();
    return 'Import complete: $added added, $replaced replaced, $skipped skipped.';
  }

  @override
  void dispose() {
    _messages.close();
    _jikan.dispose();
    super.dispose();
  }
}
