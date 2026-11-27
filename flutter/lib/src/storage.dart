// Persistence: one SharedPreferences key holding the same document shape as
// the export format (schema v1). Corrupt or future-version payloads are set
// aside — never crash, never silently overwrite.

import 'package:shared_preferences/shared_preferences.dart';

import 'transfer.dart';
import 'models.dart';

const String kStorageKey = 'anitracker.data.v1';

class PersistedState {
  PersistedState({
    required this.items,
    required this.theme,
    required this.libraryView,
    this.recovered = false,
    this.recoveredSuffix,
  });

  final List<LibraryItem> items;
  final ThemePreference theme;
  final LibraryView libraryView;

  /// True when the previous payload was unreadable and was moved aside.
  final bool recovered;
  final String? recoveredSuffix;
}

class LibraryStore {
  Future<PersistedState> load() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(kStorageKey);
    if (raw == null) {
      return PersistedState(items: const [], theme: ThemePreference.system, libraryView: LibraryView.grid);
    }

    final parsed = parseImportText(raw);
    switch (parsed) {
      case ImportOk(:final data):
        return PersistedState(
          items: data.items,
          theme: data.theme ?? ThemePreference.system,
          libraryView: data.libraryView ?? LibraryView.grid,
        );
      case ImportErr(:final message):
        final isFuture = message.contains('newer than this app');
        final suffix = DateTime.now().millisecondsSinceEpoch.toString();
        final asideKey = '$kStorageKey.${isFuture ? 'future' : 'corrupt'}.$suffix';
        await prefs.setString(asideKey, raw);
        await prefs.remove(kStorageKey);
        return PersistedState(
          items: const [],
          theme: ThemePreference.system,
          libraryView: LibraryView.grid,
          recovered: true,
          recoveredSuffix: isFuture ? 'future' : 'corrupt',
        );
    }
  }

  Future<void> save(List<LibraryItem> items, ThemePreference theme, LibraryView view) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(kStorageKey, buildExport(items, theme, view));
  }

}
