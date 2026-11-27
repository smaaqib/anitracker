// CSV export (RFC 4180-ish). Export only — JSON is the round-trip format.

import 'library_logic.dart';
import 'models.dart';

const _csvColumns = [
  'title',
  'status',
  'episodes_watched',
  'total_episodes',
  'rating',
  'favorite',
  'tags',
  'started_on',
  'completed_on',
  'rewatch_count',
  'notes',
];

String _csvCell(String? value) {
  final s = value ?? '';
  if (s.contains('"') || s.contains(',') || s.contains('\n') || s.contains('\r')) {
    return '"${s.replaceAll('"', '""')}"';
  }
  return s;
}

String libraryToCsv(List<LibraryItem> items) {
  final rows = <String>[_csvColumns.join(',')];
  final sorted = [...items]..sort((a, b) => a.meta.title.toLowerCase().compareTo(b.meta.title.toLowerCase()));
  for (final item in sorted) {
    final entry = item.entry;
    final meta = item.meta;
    rows.add([
      _csvCell(meta.title),
      _csvCell(statusLabel(entry.status)),
      _csvCell(entry.episodesWatched.toString()),
      _csvCell(meta.totalEpisodes?.toString() ?? ''),
      _csvCell(entry.userRating?.toString() ?? ''),
      _csvCell(entry.isFavorite ? 'yes' : 'no'),
      _csvCell(entry.tags.join('; ')),
      _csvCell(entry.startedOn ?? ''),
      _csvCell(entry.completedOn ?? ''),
      _csvCell(entry.rewatchCount.toString()),
      _csvCell(entry.notes.replaceAll(RegExp(r'\r?\n'), ' ')),
    ].join(','));
  }
  // BOM so spreadsheet apps detect UTF-8.
  return '﻿${rows.join('\r\n')}';
}
