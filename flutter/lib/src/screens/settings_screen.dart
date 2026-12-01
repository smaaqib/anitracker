// Settings: theme, JSON backup (schema-compatible with the web app), CSV
// export, import with preview + duplicate strategy, danger-zone reset.

import 'dart:convert';
import 'dart:io';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../library_model.dart';
import '../models.dart';
import '../transfer.dart';
import '../widgets.dart';

class SettingsScreen extends StatelessWidget {
  const SettingsScreen({super.key});

  String _stamp() {
    final now = DateTime.now();
    return '${now.year}${now.month.toString().padLeft(2, '0')}${now.day.toString().padLeft(2, '0')}-'
        '${now.hour.toString().padLeft(2, '0')}${now.minute.toString().padLeft(2, '0')}';
  }

  Future<void> _shareFile(BuildContext context, String filename, String content, String mimeType) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      final dir = await getTemporaryDirectory();
      final file = File('${dir.path}/$filename');
      await file.writeAsString(content, flush: true);
      await Share.shareXFiles([XFile(file.path, mimeType: mimeType)], subject: filename);
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Export failed: $e')));
    }
  }

  Future<void> _exportJson(BuildContext context) async {
    final model = context.read<LibraryModel>();
    await _shareFile(context, 'anitracker-backup-${_stamp()}.json', model.buildExportJson(),
        'application/json');
  }

  Future<void> _exportCsv(BuildContext context) async {
    final model = context.read<LibraryModel>();
    await _shareFile(context, 'anitracker-library-${_stamp()}.csv', model.buildExportCsv(),
        'text/csv');
  }

  Future<void> _importBackup(BuildContext context) async {
    final messenger = ScaffoldMessenger.of(context);
    final FilePickerResult? result;
    try {
      result = await FilePicker.platform.pickFiles(
        type: FileType.custom,
        allowedExtensions: ['json'],
        withData: true,
      );
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Couldn’t open the file picker: $e')));
      return;
    }
    if (result == null) return;

    final picked = result.files.single;
    final String text;
    try {
      if (picked.bytes != null) {
        text = utf8.decode(picked.bytes!);
      } else if (picked.path != null) {
        text = await File(picked.path!).readAsString();
      } else {
        messenger.showSnackBar(const SnackBar(content: Text('Couldn’t read the selected file.')));
        return;
      }
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text('Couldn’t read the file: $e')));
      return;
    }

    if (!context.mounted) return;
    final parsed = parseImportText(text);
    switch (parsed) {
      case ImportErr(:final message):
        await showDialog<void>(
          context: context,
          builder: (ctx) => AlertDialog(
            title: const Text('Couldn’t import this backup'),
            content: Text(message),
            actions: [FilledButton(onPressed: () => Navigator.of(ctx).pop(), child: const Text('OK'))],
          ),
        );
      case ImportOk(:final data):
        await _showImportPreview(context, data);
    }
  }

  Future<void> _showImportPreview(BuildContext context, ImportData data) async {
    final model = context.read<LibraryModel>();
    var strategy = DuplicateStrategy.skip;
    await showDialog<void>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) {
          final summary = summarizeImport(currentIds: model.currentIds(), data: data, strategy: strategy);
          final invalid = data.invalidEntries + data.invalidAnime;
          return AlertDialog(
            title: const Text('Import backup?'),
            content: SingleChildScrollView(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text('The file contains ${data.items.length} titles.'),
                  if (invalid > 0) ...[
                    const SizedBox(height: 6),
                    Text(
                      '$invalid record(s) in the file were unreadable and will be skipped.',
                      style: TextStyle(fontSize: 11, color: Theme.of(ctx).colorScheme.secondary),
                    ),
                  ],
                  const SizedBox(height: 8),
                  Text(
                    '${summary.added} new, ${summary.duplicates} already in your library.',
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 8),
                  const Text('Duplicates:', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Wrap(
                    spacing: 6,
                    children: [
                      ChoiceChip(
                        label: const Text('Keep mine (skip)'),
                        selected: strategy == DuplicateStrategy.skip,
                        onSelected: (_) => setDialogState(() => strategy = DuplicateStrategy.skip),
                      ),
                      ChoiceChip(
                        label: const Text('Use backup (replace)'),
                        selected: strategy == DuplicateStrategy.replace,
                        onSelected: (_) => setDialogState(() => strategy = DuplicateStrategy.replace),
                      ),
                    ],
                  ),
                  if (data.warnings.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Text(
                      data.warnings.take(3).map((w) => '• $w').join('\n'),
                      style: TextStyle(
                          fontSize: 10, color: Theme.of(ctx).colorScheme.onSurfaceVariant),
                    ),
                  ],
                ],
              ),
            ),
            actions: [
              TextButton(
                  onPressed: () => Navigator.of(ctx).pop(), child: const Text('Cancel')),
              FilledButton(
                onPressed: () async {
                  Navigator.of(ctx).pop();
                  final message = await model.applyImport(data, strategy);
                  if (context.mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
                  }
                },
                child: const Text('Apply import'),
              ),
            ],
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final theme = model.theme;

    return ListView(
      padding: const EdgeInsets.only(bottom: 32),
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('ON THIS DEVICE',
                  style: TextStyle(
                      fontSize: 10,
                      letterSpacing: 1.4,
                      color: Theme.of(context).colorScheme.onSurfaceVariant)),
              const Text('Settings',
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        // Appearance
        _SectionCard(
          title: 'Appearance',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text('Theme', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
              for (final option in ThemePreference.values)
                RadioListTile<ThemePreference>(
                  value: option,
                  groupValue: theme,
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  title: Text(
                    switch (option) {
                      ThemePreference.system => 'System default',
                      ThemePreference.light => 'Light',
                      ThemePreference.dark => 'Dark',
                    },
                    style: const TextStyle(fontSize: 13),
                  ),
                  onChanged: (v) {
                    if (v != null) model.setTheme(v);
                  },
                ),
            ],
          ),
        ),
        // Backup & restore
        _SectionCard(
          title: 'Backup & restore',
          subtitle:
              'JSON backups are compatible with the Anime Tracker web app. Nothing is uploaded — files only leave this device when you share them.',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  FilledButton.icon(
                    onPressed: () => _exportJson(context),
                    icon: const Icon(Icons.download, size: 18),
                    label: const Text('Export JSON'),
                  ),
                  OutlinedButton.icon(
                    onPressed: () => _exportCsv(context),
                    icon: const Icon(Icons.table_view, size: 18),
                    label: const Text('Export CSV'),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              OutlinedButton.icon(
                onPressed: () => _importBackup(context),
                icon: const Icon(Icons.upload_file, size: 18),
                label: const Text('Import backup (JSON)'),
              ),
              const SizedBox(height: 6),
              Text(
                'Import merges with your library: new titles are added; duplicates are skipped by default or replaced, as chosen before applying. Your ratings, notes and progress are never silently overwritten.',
                style: TextStyle(
                    fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
            ],
          ),
        ),
        // About
        const _SectionCard(
          title: 'About',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _InfoLine(label: 'APP', value: 'Anime Tracker for Android · 1.0.0'),
              _InfoLine(
                  label: 'STORAGE',
                  value: 'SharedPreferences on this device only — no account, no analytics, no sync'),
              _InfoLine(
                  label: 'CATALOG',
                  value: 'MyAnimeList data via the free Tenrai API (Jikan v4 schema, no key required)'),
              _InfoLine(
                  label: 'YOUR DATA',
                  value: 'Stays on this device until you export it. Uninstalling deletes it.'),
              SizedBox(height: 6),
              Text(
                'Anime Tracker is an unofficial client. MyAnimeList is a trademark of MyAnimeList Co., Ltd. Broadcast schedules come from the provider and can change without notice.',
                style: TextStyle(fontSize: 10),
              ),
            ],
          ),
        ),
        // Danger zone
        _SectionCard(
          title: 'Reset',
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Deletes every tracked title, note, rating and tag stored on this device. Export a backup first if you might want it back. This cannot be undone.',
                style: TextStyle(
                    fontSize: 11.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
              const SizedBox(height: 10),
              FilledButton.icon(
                style: FilledButton.styleFrom(
                    backgroundColor: Theme.of(context).colorScheme.error),
                onPressed: () async {
                  final ok = await showConfirmDialog(
                    context,
                    title: 'Clear everything?',
                    body:
                        'This deletes all tracked titles, progress, ratings, notes and tags stored on this device, and resets theme and view preferences. Exported backup files are not affected.',
                    confirmLabel: 'Delete everything',
                    danger: true,
                  );
                  if (ok) await model.clearAll();
                },
                icon: const Icon(Icons.delete_forever, size: 18),
                label: const Text('Clear library & settings'),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _SectionCard extends StatelessWidget {
  const _SectionCard({required this.title, this.subtitle, required this.child});

  final String title;
  final String? subtitle;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    return Card(
      elevation: 1,
      margin: const EdgeInsets.fromLTRB(16, 6, 16, 6),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
            if (subtitle != null) ...[
              const SizedBox(height: 2),
              Text(subtitle!,
                  style: TextStyle(
                      fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ],
            const SizedBox(height: 10),
            child,
          ],
        ),
      ),
    );
  }
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label,
              style: TextStyle(
                  fontSize: 9,
                  letterSpacing: 0.8,
                  fontWeight: FontWeight.w700,
                  color: Theme.of(context).colorScheme.onSurfaceVariant)),
          Text(value, style: const TextStyle(fontSize: 12)),
        ],
      ),
    );
  }
}
