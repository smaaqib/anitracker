// My Anime: grid/list toggle, status filter chips, text filter, six sorts.

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../format.dart';
import '../library_logic.dart';
import '../library_model.dart';
import '../models.dart';
import '../widgets.dart';

enum _LibrarySort { recent, title, progress, rating, status, year }

const _sortLabels = {
  _LibrarySort.recent: 'Recently updated',
  _LibrarySort.title: 'Title A–Z',
  _LibrarySort.progress: 'Progress',
  _LibrarySort.rating: 'My rating',
  _LibrarySort.status: 'Status',
  _LibrarySort.year: 'Newest first',
};

const _allStatuses = 'All';

class LibraryScreen extends StatefulWidget {
  const LibraryScreen({super.key, required this.onOpenDetail, required this.onGoDiscover});

  final void Function(String animeId) onOpenDetail;
  final VoidCallback onGoDiscover;

  @override
  State<LibraryScreen> createState() => _LibraryScreenState();
}

class _LibraryScreenState extends State<LibraryScreen> {
  String _statusFilter = _allStatuses;
  String _query = '';
  _LibrarySort _sort = _LibrarySort.recent;
  final TextEditingController _queryController = TextEditingController();

  @override
  void dispose() {
    _queryController.dispose();
    super.dispose();
  }

  List<LibraryItem> _filtered(List<LibraryItem> items) {
    var out = [...items];
    if (_statusFilter != _allStatuses) {
      final target = statusOrder.firstWhere((s) => statusLabel(s) == _statusFilter,
          orElse: () => statusOrder.first);
      out = out.where((i) => i.entry.status == target).toList();
    }
    final q = _query.trim().toLowerCase();
    if (q.isNotEmpty) {
      out = out.where((item) {
        final titles = [item.meta.title, item.meta.englishTitle, item.meta.nativeTitle]
            .whereType<String>()
            .map((t) => t.toLowerCase());
        return titles.any((t) => t.contains(q)) ||
            item.entry.tags.any((t) => t.contains(q)) ||
            item.entry.notes.toLowerCase().contains(q);
      }).toList();
    }
    switch (_sort) {
      case _LibrarySort.recent:
        out.sort((a, b) => b.entry.updatedAt.compareTo(a.entry.updatedAt));
      case _LibrarySort.title:
        out.sort((a, b) => a.meta.title.toLowerCase().compareTo(b.meta.title.toLowerCase()));
      case _LibrarySort.progress:
        double fraction(LibraryItem i) {
          final t = i.meta.totalEpisodes;
          return (t != null && t > 0) ? i.entry.episodesWatched / t : i.entry.episodesWatched / 10000;
        }

        out.sort((a, b) => fraction(b).compareTo(fraction(a)));
      case _LibrarySort.rating:
        out.sort((a, b) {
          final byRating = (b.entry.userRating ?? 0).compareTo(a.entry.userRating ?? 0);
          return byRating != 0 ? byRating : b.entry.updatedAt.compareTo(a.entry.updatedAt);
        });
      case _LibrarySort.status:
        out.sort((a, b) {
          final byStatus = statusOrder.indexOf(a.entry.status).compareTo(statusOrder.indexOf(b.entry.status));
          return byStatus != 0 ? byStatus : b.entry.updatedAt.compareTo(a.entry.updatedAt);
        });
      case _LibrarySort.year:
        out.sort((a, b) {
          final byYear = (b.meta.startYear ?? -1).compareTo(a.meta.startYear ?? -1);
          return byYear != 0 ? byYear : a.meta.title.toLowerCase().compareTo(b.meta.title.toLowerCase());
        });
    }
    return out;
  }

  @override
  Widget build(BuildContext context) {
    final model = context.watch<LibraryModel>();
    final items = model.items;
    final view = model.libraryView;
    final filtered = _filtered(items);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('SAVED ON THIS DEVICE',
                        style: TextStyle(
                            fontSize: 10,
                            letterSpacing: 1.4,
                            color: Theme.of(context).colorScheme.onSurfaceVariant)),
                    const Text('My Anime',
                        style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
                  ],
                ),
              ),
              Text('${items.length} total',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: Theme.of(context).colorScheme.onSurfaceVariant)),
            ],
          ),
        ),
        // Search + sort + view toggle
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: Row(
            children: [
              Expanded(
                child: TextField(
                  controller: _queryController,
                  onChanged: (v) => setState(() => _query = v),
                  decoration: InputDecoration(
                    hintText: 'Filter your library…',
                    prefixIcon: const Icon(Icons.filter_list),
                    isDense: true,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              PopupMenuButton<_LibrarySort>(
                tooltip: 'Sort by (${_sortLabels[_sort]})',
                icon: const Icon(Icons.arrow_drop_down_circle_outlined),
                onSelected: (s) => setState(() => _sort = s),
                itemBuilder: (_) => [
                  for (final entry in _sortLabels.entries)
                    PopupMenuItem(
                      value: entry.key,
                      child: Text(entry.value,
                          style: TextStyle(
                              fontWeight: entry.key == _sort ? FontWeight.w700 : FontWeight.w400)),
                    ),
                ],
              ),
              IconButton(
                tooltip: view == LibraryView.grid ? 'Switch to list view' : 'Switch to grid view',
                onPressed: () =>
                    model.setLibraryView(view == LibraryView.grid ? LibraryView.list : LibraryView.grid),
                icon: Icon(view == LibraryView.grid ? Icons.view_list : Icons.grid_view),
              ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        // Status filter chips
        SizedBox(
          height: 34,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16),
            children: [
              _FilterChip(label: _allStatuses, selected: _statusFilter == _allStatuses,
                  onTap: () => setState(() => _statusFilter = _allStatuses)),
              for (final s in statusOrder)
                _FilterChip(
                  label: statusLabel(s),
                  selected: _statusFilter == statusLabel(s),
                  onTap: () => setState(() => _statusFilter = statusLabel(s)),
                ),
            ],
          ),
        ),
        const SizedBox(height: 6),
        Expanded(child: _buildBody(context, items, filtered, view)),
      ],
    );
  }

  Widget _buildBody(BuildContext context, List<LibraryItem> items, List<LibraryItem> filtered, LibraryView view) {
    if (items.isEmpty) {
      return EmptyBox(
        title: 'Your library is empty',
        body:
            'Everything you add is stored privately on this device. Start with the catalog — or add a title manually.',
        action: FilledButton(onPressed: widget.onGoDiscover, child: const Text('Discover anime')),
      );
    }
    if (filtered.isEmpty) {
      return EmptyBox(
        title: 'Nothing matches',
        body:
            'No titles match “${_query.trim()}” with status “$_statusFilter”. Clear the search or change the filter.',
        action: TextButton(
          onPressed: () => setState(() {
            _query = '';
            _queryController.clear();
            _statusFilter = _allStatuses;
          }),
          child: const Text('Clear search & filters'),
        ),
      );
    }
    if (view == LibraryView.grid) {
      return GridView.builder(
        padding: const EdgeInsets.all(16),
        itemCount: filtered.length,
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 3,
          childAspectRatio: 0.52,
          crossAxisSpacing: 10,
          mainAxisSpacing: 10,
        ),
        itemBuilder: (context, index) =>
            _GridCard(item: filtered[index], onOpenDetail: widget.onOpenDetail),
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 4, 16, 16),
      itemCount: filtered.length,
      separatorBuilder: (_, __) => const Divider(height: 1),
      itemBuilder: (context, index) =>
          _ListRow(item: filtered[index], onOpenDetail: widget.onOpenDetail),
    );
  }
}

class _FilterChip extends StatelessWidget {
  const _FilterChip({required this.label, required this.selected, required this.onTap});

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: ChoiceChip(
        label: Text(label, style: const TextStyle(fontSize: 10.5)),
        selected: selected,
        onSelected: (_) => onTap(),
        visualDensity: VisualDensity.compact,
      ),
    );
  }
}

class _GridCard extends StatelessWidget {
  const _GridCard({required this.item, required this.onOpenDetail});

  final LibraryItem item;
  final void Function(String) onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final total = item.meta.totalEpisodes;
    return Card(
      elevation: 1,
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => onOpenDetail(item.meta.id),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: PosterImage(
                url: item.meta.imageUrl,
                title: item.meta.title,
                width: double.infinity,
                height: double.infinity,
                borderRadius: 0,
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(6),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.meta.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                          fontSize: 11, fontWeight: FontWeight.w600, height: 1.2)),
                  const SizedBox(height: 2),
                  Text(
                    '${item.entry.episodesWatched}${total != null ? ' / $total' : ''} ep',
                    style: TextStyle(
                        fontSize: 10.5,
                        color: Theme.of(context).colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 3),
                  StatusChip(status: item.entry.status),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _ListRow extends StatelessWidget {
  const _ListRow({required this.item, required this.onOpenDetail});

  final LibraryItem item;
  final void Function(String) onOpenDetail;

  @override
  Widget build(BuildContext context) {
    final total = item.meta.totalEpisodes;
    return InkWell(
      onTap: () => onOpenDetail(item.meta.id),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 7),
        child: Row(
          children: [
            PosterImage(url: item.meta.imageUrl, title: item.meta.title, width: 46, height: 69),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(item.meta.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 2),
                  Text(
                    'ep ${item.entry.episodesWatched}${total != null ? ' / $total' : ''}'
                    '${item.entry.userRating != null ? ' · ★ ${item.entry.userRating}' : ''}'
                    '${item.entry.isFavorite ? ' · ♥' : ''}',
                    style: TextStyle(
                        fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant),
                  ),
                  const SizedBox(height: 4),
                  StatusChip(status: item.entry.status),
                ],
              ),
            ),
            const SizedBox(width: 4),
            Text(timeAgoIso(item.entry.updatedAt),
                style: TextStyle(
                    fontSize: 10, color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }
}
