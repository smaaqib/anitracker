// Detail: provider metadata + the user's tracking editor.
// Catalog titles not in the library are fetched live; tracked titles render
// fully offline from the local library.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../jikan.dart';
import '../library_logic.dart';
import '../library_model.dart';
import '../models.dart';
import '../widgets.dart';

final _datePattern = RegExp(r'^\d{4}-\d{2}-\d{2}$');

class DetailScreen extends StatefulWidget {
  const DetailScreen({super.key, required this.animeId});

  final String animeId;

  @override
  State<DetailScreen> createState() => _DetailScreenState();
}

class _DetailScreenState extends State<DetailScreen> {
  Future<AnimeMeta>? _fetchFuture;
  bool _refreshing = false;

  int? get _malId {
    if (!widget.animeId.startsWith('jikan:')) return null;
    return int.tryParse(widget.animeId.substring(6));
  }

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final tracked = model.itemById(widget.animeId);
    final meta = tracked?.meta;

    if (meta != null) {
      return _buildContent(context, meta, tracked!.entry);
    }

    // Not tracked: fetch catalog metadata (or show an honest error).
    final malId = _malId;
    if (malId == null) {
      return _ErrorScaffold(
        message: 'This title is not in your library anymore.',
        onRetry: null,
      );
    }
    _fetchFuture ??= model.fetchDetail(malId);
    return FutureBuilder<AnimeMeta>(
      future: _fetchFuture,
      builder: (context, snapshot) {
        if (snapshot.connectionState != ConnectionState.done) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasError) {
          final message = snapshot.error is CatalogException
              ? (snapshot.error as CatalogException).message
              : 'The catalog is unavailable right now.';
          return _ErrorScaffold(
            message: message,
            onRetry: () => setState(() => _fetchFuture = model.fetchDetail(malId)),
          );
        }
        return _buildContent(context, snapshot.data!, null);
      },
    );
  }

  Widget _buildContent(BuildContext context, AnimeMeta meta, LibraryEntry? entry) {
    final model = context.read<LibraryModel>();
    final total = meta.totalEpisodes;
    final showTotal = total != null && total > 0;
    final isCatalog = meta.source != 'manual' && _malId != null;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Details'),
        actions: [
          if (isCatalog)
            IconButton(
              tooltip: 'Refresh catalog metadata',
              onPressed: _refreshing
                  ? null
                  : () async {
                      setState(() => _refreshing = true);
                      try {
                        final fresh = await model.fetchDetail(_malId!, forceRefresh: true);
                        await model.refreshMeta(fresh);
                        if (mounted) model.notifyMessage('Catalog metadata refreshed.');
                      } on CatalogException catch (e) {
                        if (mounted) model.notifyMessage('Couldn’t refresh: ${e.message}');
                      } catch (_) {
                        if (mounted) model.notifyMessage('Couldn’t refresh — catalog unavailable.');
                      } finally {
                        if (mounted) setState(() => _refreshing = false);
                      }
                    },
              icon: _refreshing
                  ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.refresh),
            ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.only(bottom: 40),
        children: [
          // Poster + headline
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Column(
              children: [
                PosterImage(url: meta.imageUrl, title: meta.title, width: 168, height: 252),
                const SizedBox(height: 12),
                Text(meta.title,
                    textAlign: TextAlign.center,
                    style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w800, height: 1.2)),
                if ((meta.englishTitle ?? '').isNotEmpty && meta.englishTitle != meta.title)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(meta.englishTitle!,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                            fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                  ),
                if ((meta.nativeTitle ?? '').isNotEmpty)
                  Text(meta.nativeTitle!,
                      textAlign: TextAlign.center,
                      style: TextStyle(
                          fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  alignment: WrapAlignment.center,
                  children: [
                    if (meta.format != null) MetaChip(label: meta.format!),
                    if (meta.startYear != null) MetaChip(label: '${meta.startYear}'),
                    if (showTotal) MetaChip(label: '$total eps'),
                    if (meta.airingStatus != null) MetaChip(label: meta.airingStatus!),
                  ],
                ),
              ],
            ),
          ),
          // Genres / score / studios / synopsis
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (meta.genres.isNotEmpty)
                  Wrap(
                    spacing: 6,
                    children: [for (final g in meta.genres.take(6)) Chip(label: Text(g, style: const TextStyle(fontSize: 10)))],
                  ),
                if (meta.score != null) ...[
                  const SizedBox(height: 4),
                  Text('★ ${meta.score!.toStringAsFixed(2)} community score',
                      style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: Theme.of(context).colorScheme.secondary)),
                ],
                if (meta.studios.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text(meta.studios.join(', '),
                      style: TextStyle(
                          fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                ],
                if (meta.synopsis != null) ...[
                  const SizedBox(height: 8),
                  Text(meta.synopsis!, style: const TextStyle(fontSize: 13, height: 1.45)),
                ],
              ],
            ),
          ),
          // Broadcast slot — provider-supplied, honestly labeled
          if (meta.airingStatus == 'Currently Airing' ||
              meta.broadcastDay != null ||
              meta.broadcastTime != null)
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: _BroadcastPanel(meta: meta),
            ),
          const SizedBox(height: 16),
          // Tracking panel or add-to-library
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: entry == null
                ? _AddPanel(meta: meta)
                : _TrackingPanel(meta: meta, entry: entry),
          ),
          const SizedBox(height: 24),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 18),
            child: Text(
              meta.source == 'manual'
                  ? 'This entry was added manually — metadata shown is yours, not from a catalog.'
                  : 'Catalog data belongs to MyAnimeList and may be incomplete. Episode counts and scores are the provider’s, not ours.',
              style: TextStyle(
                  fontSize: 10, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ),
        ],
      ),
    );
  }
}

class _ErrorScaffold extends StatelessWidget {
  const _ErrorScaffold({required this.message, required this.onRetry});

  final String message;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Details')),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(32),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('Couldn’t load this title',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              const SizedBox(height: 8),
              Text(message,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                      fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
              const SizedBox(height: 16),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextButton(
                      onPressed: () => Navigator.of(context).pop(), child: const Text('← Back')),
                  if (onRetry != null)
                    FilledButton(onPressed: onRetry, child: const Text('Retry')),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BroadcastPanel extends StatelessWidget {
  const _BroadcastPanel({required this.meta});

  final AnimeMeta meta;

  @override
  Widget build(BuildContext context) {
    final slot = [meta.broadcastDay, meta.broadcastTime]
        .whereType<String>()
        .where((s) => s.trim().isNotEmpty)
        .join(' · ');
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        border: Border.all(color: Theme.of(context).colorScheme.outline),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Broadcast slot',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          if (slot.isNotEmpty)
            Text(
              '$slot${meta.broadcastTimezone != null ? ' (${meta.broadcastTimezone})' : ''}',
              style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            )
          else
            Text(
              'No schedule information is available for this title from the provider.',
              style: TextStyle(
                  fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          const SizedBox(height: 4),
          Text(
            'General weekly slot as reported by MyAnimeList via Tenrai — not a confirmed next-episode release date. Slots can shift; check the source link.',
            style: TextStyle(
                fontSize: 10, color: Theme.of(context).colorScheme.onSurfaceVariant),
          ),
        ],
      ),
    );
  }
}

/// Add-to-library buttons for catalog titles not yet tracked.
class _AddPanel extends StatelessWidget {
  const _AddPanel({required this.meta});

  final AnimeMeta meta;

  @override
  Widget build(BuildContext context) {
    final model = context.read<LibraryModel>();
    return PanelCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Track this anime',
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
          const SizedBox(height: 4),
          Text('Choose a list — you can change it any time.',
              style: TextStyle(
                  fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant)),
          const SizedBox(height: 10),
          for (final row in [
            [TrackingStatus.watching, TrackingStatus.planned],
            [TrackingStatus.completed, TrackingStatus.onHold],
            [TrackingStatus.dropped],
          ])
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  for (final status in row) ...[
                    Expanded(
                      child: FilledButton(
                        onPressed: () => model.addAnime(meta, status),
                        child: Text(statusLabel(status),
                            maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11)),
                      ),
                    ),
                    if (status != row.last) const SizedBox(width: 8),
                  ],
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _TrackingPanel extends StatefulWidget {
  const _TrackingPanel({required this.meta, required this.entry});

  final AnimeMeta meta;
  final LibraryEntry entry;

  @override
  State<_TrackingPanel> createState() => _TrackingPanelState();
}

class _TrackingPanelState extends State<_TrackingPanel> {
  late final TextEditingController _notes;
  late final TextEditingController _tags;
  late final TextEditingController _started;
  late final TextEditingController _completed;

  @override
  void initState() {
    super.initState();
    final e = widget.entry;
    _notes = TextEditingController(text: e.notes);
    _tags = TextEditingController(text: e.tags.join(', '));
    _started = TextEditingController(text: e.startedOn ?? '');
    _completed = TextEditingController(text: e.completedOn ?? '');
  }

  @override
  void dispose() {
    _notes.dispose();
    _tags.dispose();
    _started.dispose();
    _completed.dispose();
    super.dispose();
  }

  void _commitDate(TextEditingController controller, void Function(String?) apply) {
    final v = controller.text.trim();
    if (v.isEmpty || _datePattern.hasMatch(v)) {
      apply(v.isEmpty ? null : v);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Use the format YYYY-MM-DD (e.g. 2026-02-14).')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final model = context.read<LibraryModel>();
    final meta = widget.meta;
    final entry = widget.entry;
    final total = meta.totalEpisodes;
    final showTotal = total != null && total > 0;

    return PanelCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text('Your tracking',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
              ),
              IconButton(
                tooltip: entry.isFavorite ? 'Remove from favorites' : 'Mark as favorite',
                onPressed: () => model.toggleFavorite(meta.id),
                icon: Icon(
                  entry.isFavorite ? Icons.favorite : Icons.favorite_border,
                  color: entry.isFavorite ? Theme.of(context).colorScheme.primary : null,
                ),
              ),
              IconButton(
                tooltip: 'Remove from library',
                onPressed: () async {
                  final ok = await showConfirmDialog(
                    context,
                    title: 'Remove from library?',
                    body: '“${meta.title}” and your tracking data (progress, rating, notes, tags) will be deleted from this device.',
                    confirmLabel: 'Remove',
                    danger: true,
                  );
                  if (ok) await model.remove(meta.id);
                },
                icon: const Icon(Icons.delete_outline),
              ),
            ],
          ),
          const SizedBox(height: 12),
          const _SectionLabel('Status'),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final status in statusOrder)
                ChoiceChip(
                  label: Text(statusLabel(status), style: const TextStyle(fontSize: 10)),
                  selected: entry.status == status,
                  onSelected: (_) => model.setStatus(meta.id, status),
                ),
            ],
          ),
          const SizedBox(height: 14),
          _TonalSection(
            label: 'Progress',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    const Expanded(
                      child: Text('Episodes', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                    StatusChip(status: entry.status),
                  ],
                ),
                const SizedBox(height: 6),
                Row(
                  children: [
                    EpisodeStepper(
                      value: entry.episodesWatched,
                      onChanged: (v) => model.setProgress(meta.id, v),
                      decreaseLabel: 'Decrease episodes watched',
                      increaseLabel: 'Increase episodes watched',
                    ),
                    if (showTotal) ...[
                      const SizedBox(width: 10),
                      Text('/ $total',
                          style: TextStyle(
                              fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    ],
                  ],
                ),
                if (showTotal) ...[
                  const SizedBox(height: 8),
                  ProgressLine(fraction: entry.episodesWatched / total),
                ],
                if (exceedsKnownTotal(entry, total)) ...[
                  const SizedBox(height: 6),
                  Text(
                    'Saved progress (${entry.episodesWatched}) exceeds the known total of $total episodes. It was kept — adjust it when you’re sure.',
                    style: const TextStyle(fontSize: 10.5, color: Color(0xFFC58A1E)),
                  ),
                ],
                const SizedBox(height: 12),
                Row(
                  children: [
                    const SizedBox(
                      width: 72,
                      child: Text('Rewatches',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
                    ),
                    EpisodeStepper(
                      value: entry.rewatchCount,
                      onChanged: (v) => model.setRewatchCount(meta.id, v),
                      decreaseLabel: 'Decrease rewatch count',
                      increaseLabel: 'Increase rewatch count',
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          _TonalSection(
            child: RatingRow(rating: entry.userRating, onRate: (r) => model.setRating(meta.id, r)),
          ),
          const SizedBox(height: 14),
          _TonalSection(
            label: 'Dates',
            child: Column(
              children: [
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _started,
                        decoration: const InputDecoration(
                            labelText: 'Started', hintText: 'YYYY-MM-DD', isDense: true),
                        keyboardType: TextInputType.datetime,
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: TextField(
                        controller: _completed,
                        decoration: const InputDecoration(
                            labelText: 'Completed', hintText: 'YYYY-MM-DD', isDense: true),
                        keyboardType: TextInputType.datetime,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Row(
                  children: [
                    TextButton(
                      onPressed: () => _commitDate(_started, (v) => model.setStartedOn(meta.id, v)),
                      child: const Text('Set start date'),
                    ),
                    TextButton(
                      onPressed: () => _commitDate(_completed, (v) => model.setCompletedOn(meta.id, v)),
                      child: const Text('Set completion date'),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          _TonalSection(
            label: 'Tags & notes',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: _tags,
                  decoration: const InputDecoration(labelText: 'Tags (comma separated)', isDense: true),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _notes,
                  minLines: 2,
                  maxLines: 6,
                  decoration: const InputDecoration(
                    labelText: 'Notes (saved on this device)',
                    border: OutlineInputBorder(),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: () {
                model.setNotes(meta.id, _notes.text);
                model.setTags(meta.id, _tags.text);
                model.notifyMessage('Notes and tags saved.');
              },
              child: const Text('Save notes & tags'),
            ),
          ),
        ],
      ),
    );
  }
}
/// Small caps-ish section label used inside the tracking panel.
class _SectionLabel extends StatelessWidget {
  const _SectionLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: TextStyle(
        fontSize: 10.5,
        fontWeight: FontWeight.w700,
        letterSpacing: 1.1,
        color: Theme.of(context).colorScheme.onSurfaceVariant,
      ),
    );
  }
}

/// Grouped tracking section: calm tonal background instead of a hairline divider.
class _TonalSection extends StatelessWidget {
  const _TonalSection({this.label, required this.child});

  final String? label;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(14),
      ),
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (label != null) ...[
            _SectionLabel(label!),
            const SizedBox(height: 8),
          ],
          child,
        ],
      ),
    );
  }
}
