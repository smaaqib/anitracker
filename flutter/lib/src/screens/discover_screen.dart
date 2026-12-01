// Discover: live catalog search via Tenrai with debounce, honest error
// states, and a manual-add fallback that works fully offline.

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../jikan.dart';
import '../library_model.dart';
import '../models.dart';
import '../widgets.dart';

const _suggestions = [
  'Frieren',
  'One Piece',
  'Chainsaw Man',
  'Spy x Family',
  'The Apothecary Diaries',
  'Dungeon Meshi',
  'Gundam',
  'Jujutsu Kaisen',
];

enum _SearchStatus { idle, loading, error, ready }

class DiscoverScreen extends StatefulWidget {
  const DiscoverScreen({super.key, required this.onOpenDetail});

  final void Function(String animeId) onOpenDetail;

  @override
  State<DiscoverScreen> createState() => _DiscoverScreenState();
}

class _DiscoverScreenState extends State<DiscoverScreen> {
  final TextEditingController _query = TextEditingController();
  Timer? _debounce;
  int _requestId = 0;
  _SearchStatus _status = _SearchStatus.idle;
  CatalogErrorKind? _errorKind;
  String _errorMessage = '';
  List<AnimeMeta> _results = const [];
  String _lastQuery = '';

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  void _onQueryChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () => _runSearch(value));
    setState(() {}); // refresh clear button
  }

  Future<void> _runSearch(String raw) async {
    final q = raw.trim();
    if (q.isEmpty) {
      _requestId += 1; // invalidate any in-flight search
      setState(() {
        _status = _SearchStatus.idle;
        _results = const [];
      });
      return;
    }
    final requestId = ++_requestId;
    setState(() {
      _status = _SearchStatus.loading;
      _lastQuery = q;
    });
    try {
      final model = context.read<LibraryModel>();
      final results = await model.searchCatalog(q);
      if (!mounted || requestId != _requestId) return;
      setState(() {
        _status = _SearchStatus.ready;
        _results = results;
      });
    } on CatalogException catch (e) {
      if (!mounted || requestId != _requestId) return;
      setState(() {
        _status = _SearchStatus.error;
        _errorKind = e.kind;
        _errorMessage = e.message;
      });
    } catch (e) {
      if (!mounted || requestId != _requestId) return;
      setState(() {
        _status = _SearchStatus.error;
        _errorKind = CatalogErrorKind.network;
        _errorMessage = '$e';
      });
    }
  }

  Future<void> _addManual() async {
    final added = await showDialog<MapEntry<String, TrackingStatus>>(
      context: context,
      builder: (_) => const _ManualAddDialog(),
    );
    if (added == null || !mounted) return;
    final model = context.read<LibraryModel>();
    final id = await model.addManual(added.key, added.value);
    if (mounted) widget.onOpenDetail(id);
  }

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final trackedIds = model.items.map((i) => i.meta.id).toSet();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        // Header
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 4),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('CATALOG · MYANIMELIST VIA TENRAI',
                        style: TextStyle(
                            fontSize: 10,
                            letterSpacing: 1.4,
                            color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    const Text('Discover',
                        style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
                  ],
                ),
              ),
              OutlinedButton.icon(
                onPressed: _addManual,
                icon: const Icon(Icons.playlist_add, size: 18),
                label: const Text('Manual add'),
              ),
            ],
          ),
        ),
        // Search field
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
          child: TextField(
            controller: _query,
            onChanged: _onQueryChanged,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: 'Search anime by title…',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _query.text.isEmpty
                  ? null
                  : IconButton(
                      icon: const Icon(Icons.clear),
                      tooltip: 'Clear search',
                      onPressed: () {
                        _query.clear();
                        _onQueryChanged('');
                      },
                    ),
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
              filled: true,
            ),
          ),
        ),
        Expanded(child: _buildBody(context, trackedIds)),
      ],
    );
  }

  Widget _buildBody(BuildContext context, Set<String> trackedIds) {
    switch (_status) {
      case _SearchStatus.idle:
        return ListView(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
          children: [
            const Text('Try searching for',
                style: TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                for (final s in _suggestions)
                  ActionChip(
                    label: Text(s),
                    onPressed: () {
                      _query.text = s;
                      _onQueryChanged(s);
                    },
                  ),
              ],
            ),
            const SizedBox(height: 16),
            Text(
              'Results come live from MyAnimeList via the free Tenrai API — no account or key needed. If the catalog is unavailable, add titles manually.',
              style: TextStyle(
                  fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ],
        );

      case _SearchStatus.loading:
        return Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const CircularProgressIndicator(),
              const SizedBox(height: 12),
              Text('Searching for “$_lastQuery”…',
                  style: TextStyle(
                      fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ],
          ),
        );

      case _SearchStatus.error:
        final (title, hint, icon) = switch (_errorKind) {
          CatalogErrorKind.rateLimited => (
              'Rate limited by the catalog',
              'The catalog service rate-limits requests (public tier: 4 per second). Wait a few seconds and retry — or add the title manually.',
              Icons.timer_outlined,
            ),
          CatalogErrorKind.network => (
              'Catalog unreachable',
              _errorMessage.isEmpty
                  ? 'You may be offline. Your saved library still works — retry, or add the title manually.'
                  : 'You may be offline. Your saved library still works — retry, or add the title manually. Details: $_errorMessage',
              Icons.cloud_off_outlined,
            ),
          CatalogErrorKind.notFound => (
              'Not found',
              'The catalog has no match for that request.',
              Icons.search_off,
            ),
          _ => (
              'Catalog error',
              '$_errorMessage You can retry, or add the title manually.',
              Icons.error_outline,
            ),
        };
        return Center(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 36, vertical: 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icon,
                    size: 40, color: Theme.of(context).colorScheme.onSurfaceVariant),
                const SizedBox(height: 12),
                Text(title,
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                const SizedBox(height: 6),
                Text(hint,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                const SizedBox(height: 16),
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    FilledButton(
                      onPressed: () => _runSearch(_query.text),
                      child: const Text('Retry'),
                    ),
                    const SizedBox(width: 10),
                    OutlinedButton(
                        onPressed: _addManual, child: const Text('Add manually')),
                  ],
                ),
              ],
            ),
          ),
        );

      case _SearchStatus.ready:
        if (_results.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 36),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(Icons.search_off,
                      size: 40, color: Theme.of(context).colorScheme.onSurfaceVariant),
                  const SizedBox(height: 12),
                  Text('No results for “$_lastQuery”',
                      style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  Text(
                    'Check the spelling, try the Japanese or English title — or add it manually.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                        fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 14),
                  FilledButton(onPressed: _addManual, child: const Text('Add manually')),
                ],
              ),
            ),
          );
        }
        return Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 0, 16, 6),
              child: Text(
                '${_results.length} results for “$_lastQuery” · by popularity',
                style: TextStyle(
                    fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
              ),
            ),
            Expanded(
              child: GridView.builder(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                itemCount: _results.length,
                gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: 3,
                  childAspectRatio: 0.53,
                  crossAxisSpacing: 10,
                  mainAxisSpacing: 10,
                ),
                itemBuilder: (context, index) => _ResultCard(
                  anime: _results[index],
                  tracked: trackedIds.contains(_results[index].id),
                  onOpenDetail: () => widget.onOpenDetail(_results[index].id),
                ),
              ),
            ),
          ],
        );
    }
  }
}

class _ResultCard extends StatelessWidget {
  const _ResultCard({
    required this.anime,
    required this.tracked,
    required this.onOpenDetail,
  });

  final AnimeMeta anime;
  final bool tracked;
  final VoidCallback onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final model = context.read<LibraryModel>();
    return Card(
      elevation: 1,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpenDetail,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: PosterImage(
                url: anime.imageUrl,
                title: anime.title,
                width: double.infinity,
                height: double.infinity,
                borderRadius: 0,
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    anime.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontSize: 11, fontWeight: FontWeight.w600, height: 1.2),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    [anime.format, anime.startYear?.toString()]
                        .whereType<String>()
                        .join(' · '),
                    style: TextStyle(
                        fontSize: 9.5, color: Theme.of(context).colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          anime.score != null ? '★ ${anime.score!.toStringAsFixed(2)}' : 'No score',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w600,
                            color: anime.score != null
                                ? Theme.of(context).colorScheme.secondary
                                : Theme.of(context).colorScheme.onSurfaceVariant,
                          ),
                        ),
                      ),
                      if (tracked)
                        Icon(Icons.check_circle,
                            size: 18, color: Theme.of(context).colorScheme.primary)
                      else
                        SizedBox(
                          width: 26,
                          height: 26,
                          child: IconButton(
                            padding: EdgeInsets.zero,
                            iconSize: 18,
                            tooltip: 'Add ${anime.title} to library',
                            onPressed: () => model.addAnime(anime, TrackingStatus.planned),
                            icon: const Icon(Icons.add_box_outlined),
                          ),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ManualAddDialog extends StatefulWidget {
  const _ManualAddDialog();

  @override
  State<_ManualAddDialog> createState() => _ManualAddDialogState();
}

class _ManualAddDialogState extends State<_ManualAddDialog> {
  final _title = TextEditingController();
  TrackingStatus _status = TrackingStatus.planned;

  @override
  void dispose() {
    _title.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Add anime manually'),
      content: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Use this when the catalog can’t find a title or is unavailable.',
              style: TextStyle(
                  fontSize: 12, color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _title,
              autofocus: true,
              decoration: const InputDecoration(
                labelText: 'Title *',
                border: OutlineInputBorder(),
              ),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 12),
            const Text('Add to list',
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: [
                for (final status in statusOrder)
                  ChoiceChip(
                    label: Text(statusLabel(status), style: const TextStyle(fontSize: 11)),
                    selected: _status == status,
                    onSelected: (_) => setState(() => _status = status),
                  ),
              ],
            ),
          ],
        ),
      ),
      actions: [
        TextButton(
            onPressed: () => Navigator.of(context).pop(), child: const Text('Cancel')),
        FilledButton(
          onPressed: _title.text.trim().isEmpty
              ? null
              : () => Navigator.of(context).pop(MapEntry(_title.text.trim(), _status)),
          child: const Text('Add to library'),
        ),
      ],
    );
  }
}
